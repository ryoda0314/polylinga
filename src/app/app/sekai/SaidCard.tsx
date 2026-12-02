"use client";

import Link from "next/link";
import { CopyButton } from "@/components/CopyButton";
import { SentenceText } from "@/components/SentenceText";
import { SpeakButton } from "@/components/SpeakButton";
import { getDict } from "@/lib/i18n";
import { langClass, type Lang } from "@/lib/langs";
import type { WorldSaid } from "../actions";
import app from "../app.module.css";
import styles from "./sekai.module.css";

/**
 * A correction in the world, as its own page shows it: what the learner wrote with what was taken out, the sentence it
 * became with what was put in, its sound and why. Its page (詳しく解説, もう一度書く) is a tap away.
 */
export function SaidCard({
  said,
  native,
  target,
  rate,
  onAgain,
  onBack,
}: {
  said: WorldSaid;
  native: Lang;
  target: Lang;
  rate: number;
  onAgain: () => void;
  onBack: () => void;
}) {
  const t = getDict(native);
  return (
    <div className={styles.said}>
      <section className={app.stackSm}>
        <h3 className="label">{t.saying.yours}</h3>
        <p className={`${app.yours} ${langClass(target)}`}>
          <SentenceText text={said.input} highlights={said.removed.map((r) => ({ ...r, kind: "del" as const }))} />
        </p>
      </section>
      <section className={`${app.stackSm} ${app.divider}`}>
        <h3 className="label">{said.natural ? t.saying.natural : t.saying.corrected}</h3>
        <div className={app.fixedRow}>
          <p className={`${app.fixed} ${langClass(target)}`}>
            <SentenceText text={said.corrected} highlights={said.added.map((r) => ({ ...r, kind: "ins" as const }))} reading={said.reading} />
          </p>
          <SpeakButton text={said.corrected} lang={target} audio={said.audio} rate={rate} solid label={t.common.play} failedLabel={t.common.playFailed} />
        </div>
        <p className={`${app.gloss} ${langClass(native)}`}>{said.meaning}</p>
        <div className={app.actions}>
          <CopyButton text={said.corrected} labels={{ copy: t.common.copy, copied: t.common.copied, failed: t.common.copyFailed }} />
        </div>
      </section>
      <section className={app.panel}>
        <h3 className="label">{said.natural ? t.saying.good : t.saying.why}</h3>
        <p className={`${app.explain} ${langClass(native)}`}>{said.explanation}</p>
      </section>
      <div className={styles.saidActions}>
        <button type="button" className="btn" onClick={onBack}>
          {t.sekai.back}
        </button>
        <button type="button" className="btn-quiet" onClick={onAgain}>
          {t.sekai.tryAgain}
        </button>
        <Link href={`/app/s/${said.sayingId}`} className={styles.quietLink}>
          {t.sekai.openSaid}
        </Link>
      </div>
    </div>
  );
}
