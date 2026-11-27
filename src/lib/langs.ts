export const LANGS = ["ja", "en", "ko", "zh", "de", "fr", "ru"] as const;
export type Lang = (typeof LANGS)[number];

/**
 * The languages every library sentence set and every way of saying's meaning is written in. German, French and Russian
 * are added to the library language by language (their pl_sentences columns stay empty until then), so anything that
 * needs a sentence's text in every language goes over these.
 */
export const CORE_LANGS = ["ja", "en", "ko", "zh"] as const satisfies readonly Lang[];

/** pl_sentences' text columns, for selects (written out: supabase-js types a select from its literal text). */
export const SENTENCE_TEXT_COLUMNS = "ja, en, ko, zh, de, fr, ru";
/** A library sentence as the app reads it: its id, its text in every language and its checked pinyin. */
export const SENTENCE_COLUMNS = "id, ja, en, ko, zh, de, fr, ru, zh_pinyin";

export function isLang(value: unknown): value is Lang {
  return typeof value === "string" && (LANGS as readonly string[]).includes(value);
}

/** Languages written with spaces between words, compared and counted word by word. */
export function spacedLang(lang: string): boolean {
  return lang === "en" || lang === "de" || lang === "fr" || lang === "ru";
}

/** Each language named in its own script, for pickers. */
export const LANG_NATIVE_NAME: Record<Lang, string> = {
  ja: "日本語",
  en: "English",
  ko: "한국어",
  zh: "中文",
  de: "Deutsch",
  fr: "Français",
  ru: "Русский",
};

/** Language names as used in prompts. */
export const LANG_ENGLISH_NAME: Record<Lang, string> = {
  ja: "Japanese",
  en: "English",
  ko: "Korean",
  zh: "Simplified Chinese (Mandarin)",
  de: "German",
  fr: "French",
  ru: "Russian",
};

export const LANG_CODE_LABEL: Record<Lang, string> = {
  ja: "JA",
  en: "EN",
  ko: "KO",
  zh: "ZH",
  de: "DE",
  fr: "FR",
  ru: "RU",
};

/** BCP-47 locale for speech synthesis. */
export const LANG_LOCALE: Record<Lang, string> = {
  ja: "ja-JP",
  en: "en-US",
  ko: "ko-KR",
  zh: "zh-CN",
  de: "de-DE",
  fr: "fr-FR",
  ru: "ru-RU",
};

/** CSS class that switches to the right typeface for a language. */
export function langClass(lang: Lang): string {
  return `t-${lang}`;
}

/** Accent colours, named after the rain in the app icon. The first is the default. */
export const ACCENTS = ["rain", "ink", "hydrangea", "dusk"] as const;
export type Accent = (typeof ACCENTS)[number];

export function isAccent(value: unknown): value is Accent {
  return typeof value === "string" && (ACCENTS as readonly string[]).includes(value);
}
