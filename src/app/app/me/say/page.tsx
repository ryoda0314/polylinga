import Link from "next/link";
import { notFound } from "next/navigation";
import { Icon } from "@/components/Icon";
import { loadSentences } from "@/lib/corpus";
import { getDict } from "@/lib/i18n";
import { requireSettings } from "@/lib/settings";
import { partsOf, type ShowerSentence } from "@/lib/shower";
import { Material } from "../../_shower/Material";
import { TryForm } from "../../_shower/TryForm";
import { tryPattern, tryWord } from "../../actions";
import styles from "../../app.module.css";

export const metadata = { title: "言ってみる" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PATTERN_ID = /^[a-z0-9_-]{1,80}$/i;

/**
 * 言ってみる from ことばの網: a line the learner has heard but not said yet (＋ beside it, where a pressed point is shown
 * with what it can be said with). The sentences the line came from stay in view, lit where the two are said together
 * (`p`, as the web shows it), and what the learner writes is corrected as after a rain: with the line's way of saying
 * (`f`) or, between two words, its word (`w`). Once corrected, the line is solid in the web.
 */
export default async function SayLinePage({ searchParams }: PageProps<"/app/me/say">) {
  const [query, settings] = await Promise.all([searchParams, requireSettings()]);
  const one = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const ids = one(query.s).split(",").filter((id) => UUID.test(id)).slice(0, 4);
  const phrase = one(query.p).slice(0, 40);
  const pattern = PATTERN_ID.test(one(query.f)) ? one(query.f) : null;
  const word = pattern ? null : one(query.w).slice(0, 60) || null;
  if (ids.length === 0 || !phrase || (!pattern && !word)) notFound();

  const target = settings.targetLang;
  const native = settings.nativeLang;
  const t = getDict(native);
  const [sentences, parts] = await Promise.all([loadSentences(ids, target, native), partsOf(ids, target, native)]);
  if (sentences.length === 0) notFound();
  const refs: ShowerSentence[] = sentences.map((s) => {
    const at = s.text.indexOf(phrase);
    return {
      id: s.id,
      text: s.text,
      gloss: s.gloss,
      reading: s.reading,
      audio: s.audio,
      mark: at === -1 ? null : { start: at, end: at + phrase.length },
      glossMark: null,
      seenBefore: true,
      memoHits: [],
      parts: parts.get(s.id) ?? null,
    };
  });
  const material = { source: "library" as const, ids: refs.map((s) => s.id) };

  return (
    <>
      <header className={styles.subbar}>
        <Link href="/app/me" className={styles.iconLink} aria-label={t.common.back}>
          <Icon name="back" size={22} />
        </Link>
        <h1 className={styles.subtitleStrong}>{t.me.net.sayTitle}</h1>
      </header>
      <div className={`${styles.bodyTight} ${styles.split}`}>
        <div className={`${styles.col} ${styles.stick}`}>
          <Material id="try-ref" label={t.me.lookTryRef} sentences={refs} lit way={phrase} native={native} target={target} rate={settings.speechRate} compact />
        </div>
        <div className={styles.col}>
          <TryForm
            action={pattern ? tryPattern.bind(null, pattern, material) : tryWord.bind(null, word!, material)}
            patternId={`line:${phrase}`}
            refId="try-ref"
            native={native}
            target={target}
            label={t.me.net.sayLabel(phrase)}
          />
        </div>
      </div>
    </>
  );
}
