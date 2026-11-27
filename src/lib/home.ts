import "server-only";
import { getSession } from "@/lib/auth";
import type { Lang } from "@/lib/langs";
import { loadNetwork } from "@/lib/network";
import { latelySaid, lineHref, nearlySaid, oftenHeard } from "@/lib/network-core";

/** Days that count as lately on 浴びる: what is older is in 自分, and the first screen stays about now. */
const LATELY_DAYS = 14;
/** Sentences bathed in (about three rains) after which how a rain works is no longer said. */
const EARLY_SENTENCES = 12;

/**
 * What 浴びる shows of the learner's own growth before a rain. Nothing here is awarded for opening the app or keeping
 * at it: every item is something they said or came to understand, and can be opened.
 */
export type RainHomeData = {
  /** Their first rains: how a rain works is still said. */
  early: boolean;
  /**
   * The one thing within reach, lit in a sentence they bathed in (`phrase`), with the way to say something with it.
   * step (あと一歩で言える文): they have said every step of the sentence but this one. heard, when there is no such
   * sentence: the way of saying two things together they heard in the most sentences (`times`) and have not said yet.
   */
  next: { kind: "step" | "heard"; text: string; gloss: string; phrase: string; times: number; href: string } | null;
  /** さいきん言えるようになった: what their sentences of the last days said for the first time, each leading to its sentence. */
  recent: { phrase: string; href: string | null }[];
  /** 浴びて分かるようになった語: words they could not guess at first and lately could, with their guess. */
  learned: { text: string; note: string }[];
};

export const NO_HOME: RainHomeData = { early: false, next: null, recent: [], learned: [] };

/** Read from ことばの網 (the same web as 自分's) and the memo; no AI call, nothing stored. */
export async function loadHome(userId: string, target: Lang, native: Lang): Promise<RainHomeData> {
  const { supabase } = await getSession();
  const now = Date.now();
  const [net, { data: words }] = await Promise.all([
    loadNetwork(userId, target, native),
    // A word once marked 予想できなかった whose guess came later (guessed_at) and still stands.
    supabase
      .from("pl_words")
      .select("text, note")
      .eq("user_id", userId)
      .eq("lang", target)
      .is("stuck_at", null)
      .not("note", "is", null)
      .gte("guessed_at", new Date(now - LATELY_DAYS * 86_400_000).toISOString())
      .order("guessed_at", { ascending: false })
      .limit(3),
  ]);
  const step = nearlySaid(net);
  const heard = step ? null : oftenHeard(net);
  const pick = step ?? heard;
  const href = pick ? lineHref(net, pick.a, pick.b, pick.phrase) : null;
  return {
    early: net.sentences.length < EARLY_SENTENCES,
    next:
      pick && href
        ? { kind: step ? "step" : "heard", text: pick.sentence.text, gloss: pick.sentence.gloss, phrase: pick.phrase, times: heard?.times ?? 0, href }
        : null,
    recent: latelySaid(net, { now, days: LATELY_DAYS }).map((r) => ({ phrase: r.phrase, href: r.sayingId ? `/app/s/${r.sayingId}` : null })),
    learned: (words ?? []).map((w) => ({ text: String(w.text), note: String(w.note ?? "") })),
  };
}
