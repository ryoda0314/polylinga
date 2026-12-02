import Link from "next/link";
import { Icon } from "@/components/Icon";
import { Logo } from "@/components/Logo";
import { requireUser } from "@/lib/auth";
import { loadHome, NO_HOME } from "@/lib/home";
import { getDict } from "@/lib/i18n";
import { LANG_NATIVE_NAME, langClass } from "@/lib/langs";
import { rainSoFar } from "@/lib/me";
import { pickMinnaCluster, reachedSomeone } from "@/lib/minna";
import { readingFor } from "@/lib/reading";
import { requireSettings } from "@/lib/settings";
import { pickRain } from "@/lib/shower";
import { memoName } from "@/lib/shower-core";
import { ShowerPlayer } from "./_shower/ShowerPlayer";
import { WordRain } from "./_shower/WordRain";
import showerStyles from "./_shower/shower.module.css";
import styles from "./app.module.css";

export const metadata = { title: "浴びる" };

export default async function ShowerPage({ searchParams }: PageProps<"/app">) {
  const [settings, { supabase, user }, params] = await Promise.all([requireSettings(), requireUser(), searchParams]);
  const t = getDict(settings.nativeLang);
  // Three rains: the library's (ことのあめ), other learners' corrected sentences (みんなの雨), and the learner's own memo
  // words with their meanings (単語の雨). A demo account (src/lib/demo.ts) has no みんなの雨: other learners' sentences
  // are not shown to whoever holds its link.
  const minna = params.rain === "minna" && !user.demo;
  const source = minna ? "minna" : params.rain === "words" ? "words" : "library";
  // The rain a correction's 次の雨 leads to (`after` the way of saying just tried, `after_word` the word of ことばの雨):
  // something else, and the question of when to bathe is left to the first rain of a sitting.
  const after = typeof params.after === "string" ? params.after : null;
  const afterWord = typeof params.after_word === "string" ? params.after_word : null;
  // The day so far is read before this visit's rain is recorded: it says whether this is today's first rain. The
  // learner's own growth for the first screen is read beside the rain, and the rain falls without it if that fails.
  const [first, reached, sofar, { data: memo }, home] = await Promise.all([
    source === "words"
      ? null
      : source === "minna"
        ? pickMinnaCluster(user.id, settings.targetLang, settings.nativeLang, after)
        : pickRain(user.id, settings.targetLang, settings.nativeLang, { patternId: after, word: afterWord }),
    reachedSomeone(user.id, settings.reachedSeenAt),
    rainSoFar(user.id, settings.targetLang),
    source === "words"
      ? supabase.from("pl_words").select("id, text, note, base").eq("user_id", user.id).eq("lang", settings.targetLang).limit(1000)
      : { data: null },
    source === "words" ? NO_HOME : loadHome(user.id, settings.targetLang, settings.nativeLang).catch(() => NO_HOME),
  ]);

  // On a wide screen the name and the language pair are in the column on the left.
  const top = (
    <header className={`${styles.topbar} ${styles.mobileOnly}`}>
      <Logo size="sm" href="/" />
      <Link href="/app/me" className={styles.pair}>
        <span className={langClass(settings.nativeLang)}>{LANG_NATIVE_NAME[settings.nativeLang]}</span>
        <Icon name="arrow" size={16} />
        <span className={langClass(settings.targetLang)}>{LANG_NATIVE_NAME[settings.targetLang]}</span>
      </Link>
    </header>
  );
  const head = (
    <>
      <h1 className="sr-only">{t.shower.title}</h1>
      {settings.tutorialSeen ? null : (
        <Link href="/tutorial" className={showerStyles.tour}>
          {t.tutorial.first}
          <Icon name="arrow" size={16} />
        </Link>
      )}
    </>
  );
  // Which rain: under the first screen of ことのあめ and みんなの雨 (gone once the rain falls), above 単語の雨.
  const sources = (
    <nav className={showerStyles.sources} aria-label={t.shower.sourceLabel}>
      <Link href="/app" className={showerStyles.source} aria-current={source === "library" ? "page" : undefined}>
        {t.shower.sourceLibrary}
      </Link>
      {user.demo ? null : (
        <Link href="/app?rain=minna" className={showerStyles.source} aria-current={source === "minna" ? "page" : undefined}>
          {t.shower.sourceMinna}
        </Link>
      )}
      <Link href="/app?rain=words" className={showerStyles.source} aria-current={source === "words" ? "page" : undefined}>
        {t.shower.sourceWords}
      </Link>
    </nav>
  );

  if (source === "words") {
    return (
      <>
        {top}
        <div className={styles.body}>
          {head}
          {sources}
          <WordRain
            words={(memo ?? []).map((w) => {
              // A noun typed bare falls with its article (der Hund).
              const text = memoName(String(w.text), (w.base as string | null) ?? null, settings.targetLang);
              return { id: String(w.id), text, note: (w.note as string | null) ?? null, reading: readingFor(text, settings.targetLang) };
            })}
            native={settings.nativeLang}
            target={settings.targetLang}
            rate={settings.speechRate}
          />
        </div>
      </>
    );
  }
  // The rain draws the page around it (top, head) itself: これで言ってみる turns the whole page into its own.
  return (
    <ShowerPlayer
      key={source}
      top={top}
      head={head}
      sources={sources}
      home={home}
      initial={first}
      source={source}
      reached={reached}
      sharing={settings.shareRain}
      habit={{
        cue: settings.rainCue,
        ask: !after && !afterWord && !settings.rainCueAsked && !settings.rainCue,
        firstToday: !sofar.today,
        back: sofar.back,
      }}
      native={settings.nativeLang}
      target={settings.targetLang}
      rate={settings.speechRate}
    />
  );
}
