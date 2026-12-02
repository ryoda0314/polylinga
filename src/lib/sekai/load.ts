import "server-only";
import { getSession } from "@/lib/auth";
import type { Lang } from "@/lib/langs";

/** What the world needs from the server: the learner's memo words (marked where a world sentence has them). */
export type WorldData = { memo: { text: string; base: string | null }[] };

export async function loadWorld(target: Lang, userId: string | null): Promise<WorldData> {
  if (!userId) return { memo: [] };
  const { supabase } = await getSession();
  const { data } = await supabase.from("pl_words").select("text, base").eq("user_id", userId).eq("lang", target);
  return { memo: (data ?? []).map((w) => ({ text: String(w.text), base: (w.base as string | null) ?? null })) };
}
