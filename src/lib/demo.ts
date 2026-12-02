import "server-only";
import { timingSafeEqual } from "node:crypto";
import type { Lang } from "@/lib/langs";
import { LAUNCH_NATIVE, LAUNCH_TARGETS } from "@/lib/settings";
import { createAdminClient } from "@/lib/supabase/server";

// デモ: shared accounts for trying the app and taking pictures of it without touching anyone's own learning, also by
// an AI agent browsing from outside. One per language learned (demo-ko@…), entered through /demo/<PL_DEMO_KEY>?lang=ko:
// the key keeps their AI corrections (20 a day per account, as for anyone) from being anyone's to spend. What is done
// there stays, so a way of saying or a memo word can come back on another day; scripts/reset-demo.mjs deletes them and
// the next visit starts afresh. Marked `demo` in app metadata (SessionUser.demo), left out of the admin's counts, and
// kept out of みんなの雨 both ways: nothing of theirs goes to other learners, and other learners' sentences are not
// shown to whoever holds the link.

/** Where the demo accounts' addresses are: a domain that cannot receive mail. */
export const DEMO_DOMAIN = "demo.kotonoame.invalid";

/** Whether the key in the link is the one set in PL_DEMO_KEY. Unset or short, the door stays shut. */
export function demoKeyFits(key: string): boolean {
  const expected = process.env.PL_DEMO_KEY ?? "";
  if (expected.length < 16) return false;
  const a = Buffer.from(key);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** The language of the demo account asked for (?lang=), Korean unless it is one learners can choose. */
export function demoLang(value: string | null): Lang {
  return LAUNCH_TARGETS.find((l) => l === value) ?? "ko";
}

/**
 * A one-time sign-in token for the language's demo account (generateLink: made, never mailed, as for つなぐ), the
 * account and its settings made on first use, so its first visit lands in the rain of that language.
 */
export async function demoToken(lang: Lang): Promise<string | null> {
  const admin = createAdminClient();
  const email = `demo-${lang}@${DEMO_DOMAIN}`;
  // Made once; on later visits it is already there, and that error is expected.
  await admin.auth.admin.createUser({ email, email_confirm: true, app_metadata: { demo: true }, user_metadata: { username: "デモ" } });
  const { data, error } = await admin.auth.admin.generateLink({ type: "magiclink", email });
  const token = data?.properties?.hashed_token;
  const user = data?.user;
  if (error || !token || !user) {
    console.error("[demo]", error?.code, error?.message);
    return null;
  }
  // Only an account made here as a demo one is handed out (not one someone signed up with that address).
  if (user.app_metadata?.demo !== true) {
    console.error("[demo] not a demo account", lang);
    return null;
  }
  const now = new Date().toISOString();
  const [settings, excluded] = await Promise.all([
    admin
      .from("pl_settings")
      .upsert({ user_id: user.id, native_lang: LAUNCH_NATIVE, target_lang: lang, updated_at: now }, { onConflict: "user_id", ignoreDuplicates: true }),
    admin.from("pl_admin_excluded").upsert({ user_id: user.id }, { onConflict: "user_id", ignoreDuplicates: true }),
  ]);
  if (settings.error || excluded.error) console.error("[demo] setup", settings.error?.message ?? excluded.error?.message);
  return token;
}
