import "server-only";
import { cache } from "react";
import { audioUrl } from "@/lib/audio";
import { getSession } from "@/lib/auth";
import { SENTENCE_COLUMNS, type Lang } from "@/lib/langs";
import { readingFor } from "@/lib/reading";
import { findMemoHits, type Span } from "@/lib/shower-core";

// The pattern library: approved 4-language sentence sets and the "かたち" marked in each.
// RLS hides drafts, so every read here sees approved content only.

export type Sentence = { id: string; zhPinyin: string | null } & Record<Lang, string>;
export type Mark = { patternId: string; start: number; end: number };
export type Pattern = {
  id: string;
  lang: Lang;
  functionId: string;
  form: string;
  meaning: Partial<Record<Lang, string>>;
  examples: string | null;
};

/** Everything a page needs to show one sentence in the learner's target language. */
export type ShownSentence = {
  id: string;
  text: string;
  gloss: string;
  marks: Mark[];
  /** The same patterns' parts in the learner's own language, so both can be lit together. */
  glossMarks: Mark[];
  reading: string[] | null;
  audio: Audio;
};
export type Audio = { src: string; fallback: string | null } | null;

async function db() {
  return (await getSession()).supabase;
}

function toSentence(row: Record<string, unknown>): Sentence {
  return {
    id: String(row.id),
    ja: String(row.ja),
    en: String(row.en),
    ko: String(row.ko),
    zh: String(row.zh),
    // Written language by language: empty until this set has its text there.
    de: (row.de as string | null) ?? "",
    fr: (row.fr as string | null) ?? "",
    ru: (row.ru as string | null) ?? "",
    zhPinyin: (row.zh_pinyin as string | null) ?? null,
  };
}

export function sentenceAudio(text: string, lang: Lang, sentenceId: string): Audio {
  return { src: audioUrl(text, lang), fallback: `/api/tts?sentence=${sentenceId}&lang=${lang}` };
}

function show(sentence: Sentence, marks: Mark[], glossMarks: Mark[], target: Lang, native: Lang): ShownSentence {
  const text = sentence[target];
  return {
    id: sentence.id,
    text,
    gloss: sentence[native],
    marks,
    glossMarks,
    reading: readingFor(text, target, sentence.zhPinyin),
    audio: sentenceAudio(text, target, sentence.id),
  };
}

/** Sentences by id, in the given order, with their marks in the target language. */
export async function loadSentences(ids: string[], target: Lang, native: Lang): Promise<ShownSentence[]> {
  if (ids.length === 0) return [];
  const supabase = await db();
  const [{ data: rows }, { data: markRows }] = await Promise.all([
    supabase.from("pl_sentences").select(SENTENCE_COLUMNS).in("id", ids),
    supabase
      .from("pl_sentence_patterns")
      .select("sentence_id, pattern_id, lang, start_index, end_index")
      .in("sentence_id", ids)
      .in("lang", [target, native]),
  ]);
  const byId = new Map((rows ?? []).map((r) => [String(r.id), toSentence(r)]));
  const marks = new Map<string, Mark[]>();
  const glossMarks = new Map<string, Mark[]>();
  for (const r of markRows ?? []) {
    const into = r.lang === target ? marks : glossMarks;
    const list = into.get(r.sentence_id) ?? [];
    list.push({ patternId: r.pattern_id, start: r.start_index, end: r.end_index });
    into.set(r.sentence_id, list);
  }
  return ids
    .filter((id) => byId.has(id))
    .map((id) => show(byId.get(id)!, marks.get(id) ?? [], glossMarks.get(id) ?? [], target, native));
}

export const approvedPatterns = cache(async (lang: Lang): Promise<Pattern[]> => {
  const { data } = await (await db())
    .from("pl_patterns")
    .select("id, lang, form, meaning, examples, function_id")
    .eq("lang", lang)
    .order("id");
  return (data ?? []).map((r) => ({
    id: String(r.id),
    lang: r.lang as Lang,
    functionId: String(r.function_id),
    form: String(r.form),
    meaning: (r.meaning ?? {}) as Pattern["meaning"],
    examples: (r.examples as string | null) ?? null,
  }));
});

/** What each function does, in plain words per language (誘う, もし〜なら): shown instead of grammar notation. */
export const functionLabels = cache(async (): Promise<Map<string, Partial<Record<Lang, string>>>> => {
  const { data } = await (await db()).from("pl_functions").select("id, label");
  return new Map((data ?? []).map((f) => [String(f.id), (f.label ?? {}) as Partial<Record<Lang, string>>]));
});

/** Up to `per` approved example sentences for each pattern, skipping the ones in `exclude`. */
export async function patternExamples(
  patternIds: string[],
  target: Lang,
  native: Lang,
  per = 3,
  exclude: string[] = [],
): Promise<Map<string, ShownSentence[]>> {
  const result = new Map<string, ShownSentence[]>();
  if (patternIds.length === 0) return result;
  const { data: markRows } = await (await db())
    .from("pl_sentence_patterns")
    .select("sentence_id, pattern_id")
    .in("pattern_id", patternIds)
    .eq("lang", target)
    .order("sentence_id");

  const chosen = new Map<string, string[]>();
  for (const r of markRows ?? []) {
    if (exclude.includes(r.sentence_id)) continue;
    const list = chosen.get(r.pattern_id) ?? [];
    if (list.length < per) list.push(r.sentence_id);
    chosen.set(r.pattern_id, list);
  }
  const shown = await loadSentences([...new Set([...chosen.values()].flat())], target, native);
  const byId = new Map(shown.map((s) => [s.id, s]));
  for (const id of patternIds) {
    result.set(
      id,
      (chosen.get(id) ?? []).map((sid) => byId.get(sid)).filter((s): s is ShownSentence => !!s),
    );
  }
  return result;
}

/** A library sentence found by 例文から探す, with where the word sits in it or in its translation. */
export type FoundSentence = {
  id: string;
  text: string;
  gloss: string;
  reading: string[] | null;
  audio: Audio;
  hits: Span[];
  glossHits: Span[];
};

const LOOK_LIMIT = 20;

/**
 * 例文から探す: approved sentences containing a word, typed in the language being learned or in the learner's own.
 * No definitions: the learner reads several sentences and their translations and gets the meaning from them.
 */
export async function lookUp(word: string, target: Lang, native: Lang): Promise<FoundSentence[]> {
  const needle = word.replace(/[%_\\]/g, (c) => `\\${c}`);
  const supabase = await db();
  const columns = SENTENCE_COLUMNS;
  const [{ data: inTarget }, { data: inNative }] = await Promise.all([
    supabase.from("pl_sentences").select(columns).ilike(target, `%${needle}%`).limit(LOOK_LIMIT),
    supabase.from("pl_sentences").select(columns).ilike(native, `%${needle}%`).limit(LOOK_LIMIT),
  ]);
  const found = new Map<string, FoundSentence>();
  for (const row of [...(inTarget ?? []), ...(inNative ?? [])]) {
    const s = toSentence(row);
    if (found.has(s.id)) continue;
    const text = s[target];
    const gloss = s[native];
    found.set(s.id, {
      id: s.id,
      text,
      gloss,
      reading: readingFor(text, target, s.zhPinyin),
      audio: sentenceAudio(text, target, s.id),
      hits: findMemoHits(text, [word]),
      glossHits: findMemoHits(gloss, [word]),
    });
  }
  // Short sentences first: a word's meaning shows most plainly in them.
  return [...found.values()].sort((a, b) => a.text.length - b.text.length).slice(0, LOOK_LIMIT);
}
