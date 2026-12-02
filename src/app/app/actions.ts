"use server";

import { revalidatePath } from "next/cache";
import { redirect, RedirectType } from "next/navigation";
import { after } from "next/server";
import { correctSentence, explainSentence, type CorrectionResult, type ExplainedPart } from "@/lib/ai";
import { audioUrl } from "@/lib/audio";
import { requireUser, saveUsername } from "@/lib/auth";
import { approvedPatterns } from "@/lib/corpus";
import { diffRanges, type Range } from "@/lib/diff";
import { getDict } from "@/lib/i18n";
import { isAccent, isLang, type Accent, type Lang } from "@/lib/langs";
import { consume, LIMITS, refund } from "@/lib/metering";
import { LAUNCH_NATIVE, requireSettings, targetsFor } from "@/lib/settings";
import { heartShared, recordMinna, reportShared, shareCorrection } from "@/lib/minna";
import { withdrawShared } from "@/lib/me";
import { readingFor } from "@/lib/reading";
import {
  findMemoHits,
  pickWordClusterFor,
  recordCluster,
  recordWordCluster,
  sentencesWith,
  type ShowerCluster,
} from "@/lib/shower";
import { memoName, memoSpans } from "@/lib/shower-core";
import { createAdminClient } from "@/lib/supabase/server";
import { ensureClip } from "@/lib/tts";
import { cleanUsername, USERNAME_MAX } from "@/lib/username";

const MAX_TEXT = 200;

// Zero-width and bidi control characters (U+200B-U+200F, U+2028-U+202F, U+FEFF).
function isInvisible(ch: string): boolean {
  const c = ch.codePointAt(0) ?? 0;
  return (c >= 0x200b && c <= 0x200f) || (c >= 0x2028 && c <= 0x202f) || c === 0xfeff;
}

function cleanText(value: unknown): string {
  return Array.from(String(value ?? ""))
    .filter((ch) => !isInvisible(ch))
    .join("")
    .trim();
}

export type FormState = { error: string | null };

// ---------------------------------------------------------------------------
// Shower
// ---------------------------------------------------------------------------

/**
 * Record a cluster once all of it has fallen. It counts as bathed in then, whatever the learner does next (say
 * something with it, or leave), so the same pattern does not come straight back next time.
 */
export async function recordFinished(
  finished: { patternId: string; word?: string | null; sentenceIds: string[] },
  source: "library" | "minna" = "library",
) {
  const { user } = await requireUser();
  const settings = await requireSettings();
  if (typeof finished?.patternId !== "string" || !Array.isArray(finished.sentenceIds)) return;
  const ids = finished.sentenceIds.map(String).filter((id) => UUID.test(id));
  const word = typeof finished.word === "string" ? cleanText(finished.word).slice(0, 60) : "";
  if (source === "minna") await recordMinna(user.id, finished.patternId, ids);
  else if (word) await recordWordCluster(user.id, settings.targetLang, word, ids);
  else await recordCluster(user.id, settings.targetLang, finished.patternId, ids);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** 「これ言いたかった」 for another learner's sentence in みんなの雨. */
export async function heartMinna(sharedId: string) {
  const { user } = await requireUser();
  if (typeof sharedId === "string" && UUID.test(sharedId)) await heartShared(user.id, sharedId);
}

/** Report a sentence in みんなの雨: it stops raining at once. */
export async function reportMinna(sharedId: string) {
  const { user } = await requireUser();
  if (typeof sharedId === "string" && UUID.test(sharedId)) await reportShared(user.id, sharedId);
}

/** A plan for when to bathe in the rain (電車に乗ったら), or none. Either way they have been asked. */
export async function setRainCue(cue: string | null) {
  const { supabase, user } = await requireUser();
  const text = typeof cue === "string" ? cleanCue(cue) : null;
  await supabase.from("pl_settings").update({ rain_cue: text, rain_cue_asked: true }).eq("user_id", user.id);
}

/** A plan as the learner wrote it, without a trailing comma or full stop (the page adds 「、ひと雨。」). */
function cleanCue(value: unknown): string | null {
  const text = cleanText(value).replace(/[、。,.\s]+$/u, "").slice(0, 30);
  return text || null;
}

/** The learner has seen that their sentences reached someone. */
export async function markReachedSeen() {
  const { supabase, user } = await requireUser();
  await supabase.from("pl_settings").update({ reached_seen_at: new Date().toISOString() }).eq("user_id", user.id);
}

/** The learner's own memo of a word, as the word sheet shows it: their last guess, and whether they could not guess. */
export type MemoOf = { id: string; text: string; note: string | null; stuck: boolean; answered: boolean };

/**
 * Other sentences with the word, for the word sheet (by its dictionary form when it was picked from a split sentence),
 * and the learner's memo of it if they have one, so the sheet can show their last guess.
 */
export async function findSentencesWith(
  word: string,
  currentSentenceId: string | null,
  base: string | null = null,
): Promise<{ others: Awaited<ReturnType<typeof sentencesWith>>; memo: MemoOf | null }> {
  const settings = await requireSettings();
  const { supabase, user } = await requireUser();
  const w = cleanText(word).slice(0, 40);
  const b = typeof base === "string" ? cleanText(base).slice(0, 60) || null : null;
  if (!w) return { others: [], memo: null };
  const mine = (q: ReturnType<typeof supabase.from>) =>
    q.select("id, text, note, stuck_at, answered_at").eq("user_id", user.id).eq("lang", settings.targetLang).limit(1);
  const [others, { data: byText }, { data: byBase }] = await Promise.all([
    sentencesWith(w, settings.targetLang, settings.nativeLang, currentSentenceId, b),
    mine(supabase.from("pl_words")).in("text", b ? [w, b] : [w]),
    b ? mine(supabase.from("pl_words")).eq("base", b) : Promise.resolve({ data: [] }),
  ]);
  const row = (byText ?? [])[0] ?? (byBase ?? [])[0];
  return {
    others,
    memo: row
      ? { id: String(row.id), text: String(row.text), note: row.note ?? null, stuck: Boolean(row.stuck_at), answered: Boolean(row.answered_at) }
      : null,
  };
}

// ---------------------------------------------------------------------------
// Memo: words the learner types in themselves
// ---------------------------------------------------------------------------

export type WordState = { error: string | null; saved: string | null; wordId: string | null; stuck: boolean };

/**
 * メモする: a word the learner typed in themselves, with their guess at its meaning (note), or marked as one they could
 * not guess (予想できなかった: the button sends stuck=1; a guess written as well wins). Picked from a split sentence,
 * it keeps that piece's dictionary form, but only when they typed the piece, its form, or a noun without the article
 * it was picked with (Film for den Film, der Film), so a word typed some other way is not met by a form it does not have.
 */
export async function saveWord(_prev: WordState, formData: FormData): Promise<WordState> {
  const settings = await requireSettings();
  const t = getDict(settings.nativeLang);
  const { supabase, user } = await requireUser();
  const text = cleanText(formData.get("word"));
  const note = cleanText(formData.get("note")) || null;
  const stuck = formData.get("stuck") === "1" && !note;
  const from = cleanText(formData.get("from")).toLowerCase();
  const picked = cleanText(formData.get("base")).slice(0, 60);
  const fits = [from, picked.toLowerCase()].includes(text.toLowerCase()) || memoName(text, picked, settings.targetLang) === picked;
  const base = picked && fits ? picked : null;
  const failed = (error: string) => ({ error, saved: null, wordId: null, stuck: false });
  if (!text) return failed(t.words.needWord);
  if (text.length > 40 || (note && note.length > 120)) return failed(t.words.tooLong);

  const { data: existing } = await supabase
    .from("pl_words")
    .select("id, memo_count, encounters, note, base, stuck_at")
    .eq("user_id", user.id)
    .eq("lang", settings.targetLang)
    .eq("text", text)
    .maybeSingle();

  const now = new Date().toISOString();
  // Typing the same word again is welcome: it is one more meeting.
  const { data: saved, error } = existing
    ? await supabase
        .from("pl_words")
        .update({
          memo_count: existing.memo_count + 1,
          encounters: existing.encounters + 1,
          note: note ?? existing.note,
          base: base ?? existing.base,
          stuck_at: note ? null : stuck ? (existing.stuck_at ?? now) : existing.stuck_at,
          last_seen_at: now,
        })
        .eq("id", existing.id)
        .select("id")
        .single()
    : await supabase
        .from("pl_words")
        .insert({ user_id: user.id, lang: settings.targetLang, text, note, base, stuck_at: stuck ? now : null })
        .select("id")
        .single();
  if (error || !saved) return failed(t.words.failed);
  // A guess for a word they could not guess before (浴びて分かるようになった語 on 浴びる). A write of its own, so the
  // memo itself never depends on it.
  if (existing?.stuck_at && note) await supabase.from("pl_words").update({ guessed_at: now }).eq("id", existing.id).eq("user_id", user.id);

  revalidatePath("/app/memo");
  return {
    error: null,
    saved: stuck ? t.words.savedStuck(text) : existing ? t.words.savedAgain(text, existing.memo_count + 1) : t.words.saved(text),
    wordId: String(saved.id),
    stuck,
  };
}

/** 予想できなかった, marked later on the memo page: the word then rains first in ことばの雨. */
export async function markStuck(wordId: string) {
  const { supabase, user } = await requireUser();
  if (typeof wordId !== "string" || !UUID.test(wordId)) return;
  await supabase.from("pl_words").update({ stuck_at: new Date().toISOString() }).eq("id", wordId).eq("user_id", user.id).is("stuck_at", null);
  revalidatePath("/app/memo");
}

/**
 * 答え合わせ, when the learner chooses it for a word they could not guess. The meaning itself is already on their screen
 * (語のまとまり); this keeps that they looked, and when.
 */
export async function answerWord(wordId: string) {
  const { supabase, user } = await requireUser();
  if (typeof wordId !== "string" || !UUID.test(wordId)) return;
  await supabase.from("pl_words").update({ answered_at: new Date().toISOString() }).eq("id", wordId).eq("user_id", user.id).is("answered_at", null);
  revalidatePath("/app/memo");
}

export async function deleteWord(wordId: string) {
  const { supabase, user } = await requireUser();
  await supabase.from("pl_words").delete().eq("id", wordId).eq("user_id", user.id);
  revalidatePath("/app/memo");
}

/** Change what the learner wrote beside a word (empty clears it). */
export async function updateWordNote(wordId: string, raw: string): Promise<{ error: string | null }> {
  const settings = await requireSettings();
  const t = getDict(settings.nativeLang);
  const { supabase, user } = await requireUser();
  const note = cleanText(raw) || null;
  if (note && note.length > 120) return { error: t.words.tooLong };
  // A guess written now means they could make one after all: kept as that (guessed_at) before stuck_at is cleared.
  if (note) {
    await supabase.from("pl_words").update({ guessed_at: new Date().toISOString() }).eq("id", wordId).eq("user_id", user.id).not("stuck_at", "is", null);
  }
  const { error } = await supabase
    .from("pl_words")
    .update(note ? { note, stuck_at: null } : { note })
    .eq("id", wordId)
    .eq("user_id", user.id);
  if (error) return { error: t.words.failed };
  revalidatePath("/app/memo");
  return { error: null };
}

/**
 * Where a memo word lives: library sentences that contain it (by its dictionary form, when it has one), and the
 * learner's own corrected sentences that used it.
 */
export async function wordPlaces(word: string, base: string | null = null) {
  const settings = await requireSettings();
  const { supabase, user } = await requireUser();
  const w = cleanText(word).slice(0, 40);
  const b = typeof base === "string" ? cleanText(base).slice(0, 60) || null : null;
  if (!w) return { rain: [], mine: [] };
  const needle = w.replace(/[%_\\]/g, (c) => `\\${c}`);
  const [rain, { data: mine }] = await Promise.all([
    sentencesWith(w, settings.targetLang, settings.nativeLang, null, b),
    supabase
      .from("pl_corrections")
      .select("id, saying_id, corrected, created_at")
      .eq("user_id", user.id)
      .eq("target_lang", settings.targetLang)
      .ilike("corrected", `%${needle}%`)
      .order("created_at", { ascending: false })
      .limit(3),
  ]);
  return {
    rain,
    mine: (mine ?? []).map((c) => ({
      id: String(c.id),
      sayingId: c.saying_id ? String(c.saying_id) : null,
      text: String(c.corrected),
      hits: findMemoHits(String(c.corrected), [w]),
    })),
  };
}

// ---------------------------------------------------------------------------
// Writing and corrections
// ---------------------------------------------------------------------------

type SayingRow = {
  id: string;
  intent: string | null;
  nuance: string | null;
  native_lang: Lang;
  target_lang: Lang;
  pattern_id: string | null;
  /** The word of the ことばの雨 it was said after. */
  word: string | null;
};
const SAYING_COLUMNS = "id, intent, nuance, native_lang, target_lang, pattern_id, word";

/** A correction as saved: its row's id and what the AI returned. */
type SavedCorrection = { id: string; result: CorrectionResult };

/** One correction for a saying, with metering, refunds on failure and memo-word "used" counting. */
async function runCorrection(userId: string, saying: SayingRow, text: string): Promise<FormState & { saved?: SavedCorrection }> {
  const native = saying.native_lang;
  const target = saying.target_lang;
  const t = getDict(native);

  const use = await consume(userId, "corrections");
  if (!use.ok) {
    if (use.reason === "user") return { error: t.saying.outOfUses(LIMITS.corrections.user) };
    if (use.reason === "service") return { error: t.saying.serviceFull };
    return { error: t.saying.failed };
  }

  let result: CorrectionResult;
  try {
    const patterns = await approvedPatterns(target);
    const practicing = saying.pattern_id ? (patterns.find((p) => p.id === saying.pattern_id)?.form ?? null) : null;
    result = await correctSentence({
      text,
      intent: saying.intent,
      nuance: saying.nuance,
      practicing,
      word: saying.word,
      nativeLang: native,
      targetLang: target,
      patterns: patterns.map((p) => ({ id: p.id, form: p.form, meaning: p.meaning[native] ?? p.meaning.en ?? "" })),
    });
  } catch (err) {
    console.error("[correction]", err);
    await refund(userId, "corrections");
    return { error: t.saying.failed };
  }

  // Written with the service role: correction text is what /api/tts will agree to read aloud.
  const admin = createAdminClient();
  const { data: saved, error } = await admin.from("pl_corrections").insert({
    user_id: userId,
    saying_id: saying.id,
    native_lang: native,
    target_lang: target,
    intent: saying.intent,
    input: text,
    corrected: result.corrected,
    result,
  }).select("id").single();
  if (error || !saved) {
    console.error("[correction] save", error?.message);
    await refund(userId, "corrections");
    return { error: t.saying.failed };
  }

  // The corrected sentence is the one they will play next (here and in みんなの雨): its audio is made once the page is
  // on its way, so the speaker does not wait for it. Corrections are already limited per day, so this is not counted.
  after(() =>
    ensureClip(result.corrected, target).catch((err) => console.error("[tts] after correction", err instanceof Error ? err.message : err)),
  );

  // Learners who share let the corrected sentence rain on others (みんなの雨); never let that hold the correction up.
  await shareCorrection({ userId, correctionId: String(saved.id), target, native, result }).catch((err) =>
    console.error("[minna]", err),
  );

  // A memo word that made it into the learner's own corrected sentence has been used, whatever form it took there
  // (the correction's own pieces give the dictionary forms).
  const { data: words } = await admin.from("pl_words").select("id, text, base, uses").eq("user_id", userId).eq("lang", target);
  await Promise.all(
    (words ?? [])
      .filter((w) => memoSpans(result.corrected, result.parts ?? null, [{ text: String(w.text), base: w.base ?? null }]).length > 0)
      .map((w) => {
        const now = new Date().toISOString();
        return admin.from("pl_words").update({ uses: w.uses + 1, last_seen_at: now, last_met_at: now }).eq("id", w.id);
      }),
  );
  return { error: null, saved: { id: String(saved.id), result } };
}

/**
 * "自由に添削": a sentence the learner wrote in the language they are learning, corrected at once; then its page opens.
 * Added with ＋ if they like: its Japanese translation (`intent`) and how it should sound (`nuance`), both kept with
 * the saying so a rewrite is corrected the same way.
 */
export async function correctFreely(_prev: FormState, formData: FormData): Promise<FormState> {
  const settings = await requireSettings();
  const t = getDict(settings.nativeLang);
  const text = cleanText(formData.get("text"));
  const intent = cleanText(formData.get("intent")) || null;
  const nuance = cleanText(formData.get("nuance")) || null;
  if (!text) return { error: t.saying.empty };
  if ([text, intent, nuance].some((s) => s && s.length > MAX_TEXT)) return { error: t.write.tooLong };

  const { supabase, user } = await requireUser();
  const { data: saying, error } = await supabase
    .from("pl_sayings")
    .insert({ user_id: user.id, native_lang: settings.nativeLang, target_lang: settings.targetLang, intent, nuance, matches: [] })
    .select(SAYING_COLUMNS)
    .single();
  if (error || !saying) {
    console.error("[saying]", error?.message);
    return { error: t.write.failed };
  }

  const res = await runCorrection(user.id, saying as SayingRow, text);
  if (res.error) {
    await supabase.from("pl_sayings").delete().eq("id", saying.id);
    return res;
  }
  redirect(`/app/s/${saying.id}`);
}

/** The sentences a pattern is tried with: a rain's (the library's, or other learners' in みんなの雨), or those 自分 shows. */
export type TryMaterial = { source: "library" | "minna"; ids: string[] };

/** A rain's worth of sentences. */
const MATERIAL_SIZE = 4;

/** Something said with a rain and corrected: the saying (its page is /app/s/<id>), what was sent, and the correction. */
type Said = { error: null; sayingId: string; text: string; saved: SavedCorrection; target: Lang } | { error: string };

/**
 * Write a sentence with a pattern and get it corrected. The sentences it was written with are kept with the saying
 * (`matches`: library sentences by `sentence_id`, other learners' by `shared_id`), so its page shows them beside every
 * correction.
 */
async function sayWithPattern(start: { patternId: string } | { word: string }, material: TryMaterial, formData: FormData): Promise<Said> {
  const settings = await requireSettings();
  const t = getDict(settings.nativeLang);
  const text = cleanText(formData.get("text"));
  if (!text) return { error: t.saying.empty };
  if (text.length > MAX_TEXT) return { error: t.write.tooLong };

  const { supabase, user } = await requireUser();
  const ids = (Array.isArray(material?.ids) ? material.ids : [])
    .filter((id): id is string => typeof id === "string" && UUID.test(id))
    .slice(0, MATERIAL_SIZE);
  // What the rain shared: a way of saying that exists, or a word its sentences really carry.
  let patternId: string | null = null;
  let word: string | null = null;
  if ("patternId" in start) {
    const { data: pattern } = await supabase.from("pl_patterns").select("id").eq("id", start.patternId).maybeSingle();
    patternId = pattern?.id ?? null;
  } else {
    const base = typeof start.word === "string" ? cleanText(start.word).slice(0, 60) : "";
    const { data: piece } = base
      ? await supabase.from("pl_sentence_parts").select("base").eq("lang", settings.targetLang).eq("base", base).limit(1).maybeSingle()
      : { data: null };
    word = piece ? base : null;
  }
  if (!patternId && !word) return { error: t.saying.failed };

  const { data: saying, error } = await supabase
    .from("pl_sayings")
    .insert({
      user_id: user.id,
      native_lang: settings.nativeLang,
      target_lang: settings.targetLang,
      intent: null,
      pattern_id: patternId,
      word,
      matches: ids.map((id) => (material?.source === "minna" ? { shared_id: id } : { sentence_id: id })),
    })
    .select(SAYING_COLUMNS)
    .single();
  if (error || !saying) return { error: t.saying.failed };

  const res = await runCorrection(user.id, saying as SayingRow, text);
  if (res.error || !res.saved) {
    await supabase.from("pl_sayings").delete().eq("id", saying.id);
    return { error: res.error ?? t.saying.failed };
  }
  return { error: null, sayingId: String(saying.id), text, saved: res.saved, target: settings.targetLang };
}

/** Said with a rain: the page of what was said opens (`history`: in place of the page it was written on, or after it). */
async function sayAndOpen(
  start: { patternId: string } | { word: string },
  material: TryMaterial,
  formData: FormData,
  history: (typeof RedirectType)[keyof typeof RedirectType],
): Promise<FormState> {
  const said = await sayWithPattern(start, material, formData);
  if (said.error !== null) return { error: said.error };
  redirect(`/app/s/${said.sayingId}`, history);
}

/**
 * "これで言ってみる" after a rain. Its page is a step of the rain with no address of its own, so the page of what they
 * said takes its place in the browser's history: back from there returns to the rain.
 */
export async function tryAfterRain(patternId: string, material: TryMaterial, _prev: FormState, formData: FormData): Promise<FormState> {
  return sayAndOpen({ patternId }, material, formData, RedirectType.replace);
}

/** "これで言ってみる" after ことばの雨: something said with the word the sentences shared. */
export async function tryAfterWord(word: string, material: TryMaterial, _prev: FormState, formData: FormData): Promise<FormState> {
  return sayAndOpen({ word }, material, formData, RedirectType.replace);
}

/** ＋ on a line between two words in ことばの網: something said with the word; back returns to where it was written. */
export async function tryWord(word: string, material: TryMaterial, _prev: FormState, formData: FormData): Promise<FormState> {
  return sayAndOpen({ word }, material, formData, RedirectType.push);
}

/** "このかたちで言ってみる" in 自分: back from what they said returns to the pattern's page. */
export async function tryPattern(patternId: string, material: TryMaterial, _prev: FormState, formData: FormData): Promise<FormState> {
  return sayAndOpen({ patternId }, material, formData, RedirectType.push);
}

// ---------------------------------------------------------------------------
// ことのせかい (prototype): the rain and 言ってみる inside the world, without leaving it
// ---------------------------------------------------------------------------

/** ことばの雨 of a word the learner met in the world and chose; null when the library has too few sentences with it. */
export async function worldWordRain(word: string): Promise<ShowerCluster | null> {
  const settings = await requireSettings();
  const { user } = await requireUser();
  const w = cleanText(word).slice(0, 60);
  if (!w) return null;
  return pickWordClusterFor(user.id, settings.targetLang, settings.nativeLang, w);
}

/** A correction shown in the world, as its own page would show it (what changed, its sound, why). */
export type WorldSaid = {
  sayingId: string;
  correctionId: string;
  input: string;
  corrected: string;
  natural: boolean;
  explanation: string;
  meaning: string;
  removed: Range[];
  added: Range[];
  reading: string[] | null;
  audio: { src: string; fallback: string | null };
};
export type WorldTryState = { error: string | null; said: WorldSaid | null };

/**
 * これで言ってみる after ことばの雨 in the world: the same saying and correction as after the rain in the app (kept with
 * the word and its sentences, so its page and 自分 show it), but the correction comes back to the world instead of
 * opening its page.
 */
export async function tryInWorld(word: string, material: TryMaterial, _prev: WorldTryState, formData: FormData): Promise<WorldTryState> {
  const said = await sayWithPattern({ word }, material, formData);
  if (said.error !== null) return { error: said.error, said: null };
  const { result, id } = said.saved;
  const { removed, added } = diffRanges(said.text, result.corrected, said.target);
  return {
    error: null,
    said: {
      sayingId: said.sayingId,
      correctionId: id,
      input: said.text,
      corrected: result.corrected,
      natural: Boolean(result.natural),
      explanation: result.explanation,
      meaning: result.meaning,
      removed,
      added,
      reading: readingFor(result.corrected, said.target),
      audio: { src: audioUrl(result.corrected, said.target), fallback: `/api/tts?correction=${id}` },
    },
  };
}

/**
 * 詳しく解説 for one of the learner's own corrections: made by the AI the first time they ask, then kept with the
 * correction, so each correction costs at most one more call.
 */
export async function explainCorrection(correctionId: string): Promise<{ parts: ExplainedPart[] | null; error: string | null }> {
  const { supabase, user } = await requireUser();
  const t = getDict(LAUNCH_NATIVE);
  if (typeof correctionId !== "string" || !UUID.test(correctionId)) return { parts: null, error: t.saying.explainFailed };
  // RLS: a learner reads only their own corrections.
  const { data: row } = await supabase
    .from("pl_corrections")
    .select("id, corrected, result, native_lang, target_lang")
    .eq("id", correctionId)
    .maybeSingle();
  if (!row || !isLang(row.native_lang) || !isLang(row.target_lang)) return { parts: null, error: t.saying.explainFailed };
  const result = row.result as CorrectionResult;
  if (result.breakdown?.length) return { parts: result.breakdown, error: null };

  let parts: ExplainedPart[];
  try {
    parts = await explainSentence({
      text: String(row.corrected),
      translation: result.meaning ?? "",
      nativeLang: row.native_lang,
      targetLang: row.target_lang,
    });
  } catch (err) {
    console.error("[explain]", err);
    return { parts: null, error: getDict(row.native_lang).saying.explainFailed };
  }
  // Kept with the correction (written with the service role, like the correction itself).
  const { error } = await createAdminClient()
    .from("pl_corrections")
    .update({ result: { ...result, breakdown: parts } })
    .eq("id", row.id)
    .eq("user_id", user.id);
  if (error) console.error("[explain] save", error.message);
  return { parts, error: null };
}

/**
 * Delete one thing the learner wrote, with its corrections (and so anything of it raining in みんなの雨). `leave`
 * goes back to 自由に添削 afterwards, for when they delete it from its own page.
 */
export async function deleteSaying(sayingId: string, leave = false) {
  const { supabase, user } = await requireUser();
  if (typeof sayingId !== "string" || !UUID.test(sayingId)) return;
  await supabase.from("pl_sayings").delete().eq("id", sayingId).eq("user_id", user.id);
  revalidatePath("/app/write");
  revalidatePath("/app/me");
  if (leave === true) redirect("/app/write");
}

/** Delete everything the learner has written in the language they are learning now. */
export async function deleteAllSayings() {
  const { supabase, user } = await requireUser();
  const settings = await requireSettings();
  await supabase.from("pl_sayings").delete().eq("user_id", user.id).eq("target_lang", settings.targetLang);
  revalidatePath("/app/write");
  revalidatePath("/app/me");
}

/** Correct one more attempt for an existing saying. The page re-renders from the stored correction. */
export async function correctSaying(sayingId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const { supabase, user } = await requireUser();
  const { data: saying } = await supabase
    .from("pl_sayings")
    .select(SAYING_COLUMNS)
    .eq("id", sayingId)
    .maybeSingle();
  const native: Lang = isLang(saying?.native_lang) ? saying.native_lang : LAUNCH_NATIVE;
  const t = getDict(native);
  if (!saying || !isLang(saying.target_lang)) return { error: t.saying.failed };

  const text = cleanText(formData.get("text"));
  if (!text) return { error: t.saying.empty };
  if (text.length > MAX_TEXT) return { error: t.write.tooLong };

  const res = await runCorrection(user.id, saying as SayingRow, text);
  if (!res.error) revalidatePath(`/app/s/${saying.id}`);
  return res;
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

export type SettingsState = { message: string | null; error: boolean };

/** Everything on the settings page, sent whole each time one of them changes (SettingsForm saves as they change). */
export type SettingsInput = { targetLang: Lang; accent: Accent; speechRate: number; rainCue: string | null; shareRain: boolean };

export async function saveSettings(input: SettingsInput): Promise<SettingsState> {
  const { supabase, user } = await requireUser();
  const t = getDict(LAUNCH_NATIVE);
  const target = input?.targetLang;
  const accent = input?.accent;
  const rate = Number(input?.speechRate);
  if (!isLang(target) || !targetsFor(user.email).includes(target) || !isAccent(accent)) {
    return { message: t.me.invalid, error: true };
  }

  const { error } = await supabase.from("pl_settings").upsert({
    user_id: user.id,
    native_lang: LAUNCH_NATIVE,
    target_lang: target,
    accent,
    speech_rate: [0.75, 1, 1.25].includes(rate) ? rate : 1,
    share_rain: input.shareRain === true,
    rain_cue: cleanCue(input.rainCue),
    rain_cue_asked: true,
    updated_at: new Date().toISOString(),
  });
  if (error) return { message: t.me.saveFailed, error: true };

  revalidatePath("/app", "layout");
  return { message: t.me.saved, error: false };
}

/** ユーザー名, changed in settings (first chosen on /name); saved as it is typed, like the rest of the page. */
export async function renameAccount(raw: string): Promise<SettingsState> {
  const t = getDict(LAUNCH_NATIVE);
  const name = cleanUsername(raw);
  if (!name) return { message: t.name.invalid(USERNAME_MAX), error: true };
  if (!(await saveUsername(name))) return { message: t.me.saveFailed, error: true };
  return { message: t.me.saved, error: false };
}

export async function signOut() {
  const { supabase } = await requireUser();
  await supabase.auth.signOut();
  redirect("/");
}

/** Stop one of the learner's own sentences raining in みんなの雨. */
export async function withdrawMine(sharedId: string) {
  const { user } = await requireUser();
  if (typeof sharedId !== "string" || !UUID.test(sharedId)) return;
  await withdrawShared(user.id, sharedId);
  revalidatePath("/app/me");
}
