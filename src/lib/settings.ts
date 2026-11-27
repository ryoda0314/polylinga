import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { isAdmin, requireUser } from "@/lib/auth";
import { isAccent, isLang, type Accent, type Lang } from "@/lib/langs";

export type Settings = {
  nativeLang: Lang;
  targetLang: Lang;
  accent: Accent;
  speechRate: number;
  /** Let corrected sentences rain on other learners (みんなの雨). */
  shareRain: boolean;
  /** When the learner last heard that one of their sentences reached someone. */
  reachedSeenAt: string | null;
  /** Their plan for when they bathe in the rain (電車に乗ったら), if they made one. */
  rainCue: string | null;
  /** Whether they have been asked for that plan (asked once, after their first rain). */
  rainCueAsked: boolean;
  /** Whether they have been through the hands-on tutorial (/tutorial), or skipped it. */
  tutorialSeen: boolean;
};

// Launch scope: Japanese speakers learning Korean, English, Chinese or German (German since 2026-11-27, with the
// beginner's range of ways of saying).
export const LAUNCH_NATIVE: Lang = "ja";
export const LAUNCH_TARGETS: readonly Lang[] = ["ko", "en", "zh", "de"];
/**
 * Languages learned whose library is still being written (French, then Russian, one at a time): offered to admins
 * only, so they can try them in the real app. Move one to LAUNCH_TARGETS once its opening and everyday ways of saying
 * have their sentences, audio and 語のまとまり.
 */
export const PREVIEW_TARGETS: readonly Lang[] = [];

/** The languages this account may learn: the launched ones, and those in preview for admins. */
export function targetsFor(email: string | null | undefined): readonly Lang[] {
  return isAdmin(email) ? [...LAUNCH_TARGETS, ...PREVIEW_TARGETS] : LAUNCH_TARGETS;
}

export function isLaunchPair(native: unknown, target: unknown, email?: string | null): boolean {
  return native === LAUNCH_NATIVE && isLang(target) && targetsFor(email).includes(target);
}

/** The learner's settings, or null before they have chosen a language. */
export const getSettings = cache(async (): Promise<Settings | null> => {
  const { supabase, user } = await requireUser();
  const { data } = await supabase
    .from("pl_settings")
    .select("native_lang, target_lang, accent, speech_rate, share_rain, reached_seen_at, rain_cue, rain_cue_asked, tutorial_seen_at")
    .eq("user_id", user.id)
    .maybeSingle();
  if (!data || !isLaunchPair(data.native_lang, data.target_lang, user.email)) return null;
  return {
    nativeLang: data.native_lang as Lang,
    targetLang: data.target_lang as Lang,
    accent: isAccent(data.accent) ? data.accent : "rain",
    speechRate: typeof data.speech_rate === "number" ? data.speech_rate : 1,
    shareRain: data.share_rain === true,
    reachedSeenAt: (data.reached_seen_at as string | null) ?? null,
    rainCue: (data.rain_cue as string | null) ?? null,
    rainCueAsked: data.rain_cue_asked === true,
    tutorialSeen: Boolean(data.tutorial_seen_at),
  };
});

/** Settings for pages inside the app; sends first-time learners to /start. */
export async function requireSettings(): Promise<Settings> {
  const settings = await getSettings();
  if (!settings) redirect("/start");
  return settings;
}
