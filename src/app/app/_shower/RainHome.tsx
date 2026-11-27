"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "@/components/Icon";
import { SentenceText } from "@/components/SentenceText";
import type { RainHomeData } from "@/lib/home";
import { getDict } from "@/lib/i18n";
import { langClass, type Lang } from "@/lib/langs";
import styles from "./shower.module.css";

/**
 * 浴びる before the rain falls. What was the same every visit is gone (the sky, 雨が来ています, how a rain works after
 * the first few); what is left is what this rain is to this learner (new or back after some days, a word they could
 * not guess or memoed coming with it), the one button (sound needs a tap), and below it their own growth: the sentence
 * one step away with the way to say that step, what they lately said for the first time, the words they came to
 * understand (on the first days, a line on what will gather here). The other rains sit quietly below.
 */
export function RainHome({
  rain,
  cue,
  home,
  above,
  toggles,
  sources,
  onStart,
  native,
  target,
}: {
  /** The rain about to fall: of a way of saying, of a word (ことばの雨), or other learners' (みんなの雨). */
  rain: {
    kind: "form" | "word" | "minna";
    again: boolean;
    days: number | null;
    count: number;
    stuck: boolean;
    /** ことばの雨 of a word of the learner's own, coming for the first time: fixed in a correction, or memoed. */
    own: "fixed" | "memo" | null;
    memoWords: string[];
  };
  /** The learner's plan for when to bathe (電車に乗ったら). */
  cue: string | null;
  home: RainHomeData;
  /** Said once above everything: a sentence of theirs reached someone, welcome back. */
  above: ReactNode;
  toggles: ReactNode;
  sources: ReactNode;
  onStart: () => void;
  native: Lang;
  target: Lang;
}) {
  const t = getDict(native);
  // A short name for the rain, then what falls: new, or back after some days (in the colour of what comes back).
  const title =
    rain.kind === "minna"
      ? t.shower.sourceMinna
      : rain.kind === "word"
        ? rain.again
          ? t.shower.homeWordAgain(rain.days ?? 0)
          : t.shower.wordFresh
        : rain.again
          ? t.shower.homeAgain(rain.days ?? 0)
          : t.shower.fresh;
  const detail =
    rain.kind === "minna"
      ? t.shower.minnaIntro(rain.count)
      : rain.again
        ? t.shower.homeCountAgain(rain.count)
        : rain.kind === "word"
          ? t.shower.homeWordCount(rain.count)
          : t.shower.homeCount(rain.count);
  const { next, recent, learned } = home;
  const at = next ? next.text.indexOf(next.phrase) : -1;
  return (
    <div className={styles.home}>
      <section className={styles.homeToday}>
        {above}
        <h2 className="label">{t.shower.homeToday}</h2>
        <p className={rain.again ? `${styles.homeMain} ${styles.homeAgain}` : styles.homeMain}>{title}</p>
        <p className={styles.homeDetail}>{detail}</p>
        {rain.stuck ? (
          <p className={styles.memoNote}>{t.shower.homeStuck}</p>
        ) : rain.own === "fixed" ? (
          <p className={styles.memoNote}>{t.shower.homeFixed}</p>
        ) : rain.own === "memo" ? (
          <p className={styles.memoNote}>{t.shower.homeMemoWord}</p>
        ) : null}
        {rain.memoWords.length > 0 ? (
          <p className={styles.memoNote}>{t.shower.introMemo(rain.memoWords.join("・"))}</p>
        ) : null}
        {cue ? <p className={styles.cueLine}>{t.shower.cueLine(cue)}</p> : null}
        {home.early ? <p className={styles.lead}>{t.shower.lead}</p> : null}
        <button type="button" className={`btn ${styles.homeStart}`} onClick={onStart}>
          <Icon name="shower" size={22} />
          {t.shower.start}
        </button>
        {toggles}
      </section>

      <section className={styles.homeGrowth}>
        {next || recent.length > 0 || learned.length > 0 ? null : <p className={styles.note}>{t.shower.homeEmpty}</p>}
        {next ? (
          <div className={styles.nextCard}>
            <h2 className="label">{next.kind === "step" ? t.shower.homeNext : t.shower.homeHeard}</h2>
            <p className={`${styles.nextText} ${langClass(target)}`}>
              <SentenceText
                text={next.text}
                highlights={at === -1 ? [] : [{ start: at, end: at + next.phrase.length, kind: "mark" }]}
              />
            </p>
            <p className={`${styles.gloss} ${langClass(native)}`}>{next.gloss}</p>
            <p className={styles.note}>{next.kind === "step" ? t.shower.homeNextNote : t.shower.homeHeardNote(next.times)}</p>
            <Link href={next.href} className="btn-quiet">
              <span aria-hidden="true">＋</span>
              <span className={langClass(target)}>{t.shower.homeNextTry(next.phrase)}</span>
            </Link>
          </div>
        ) : null}
        {recent.length > 0 ? (
          <div className={styles.homeList}>
            <h2 className="label">{t.shower.homeRecent}</h2>
            <div className={styles.homeChips}>
              {recent.map((r) =>
                r.href ? (
                  <Link key={r.phrase} href={r.href} className={`${styles.homeChip} ${langClass(target)}`}>
                    {r.phrase}
                  </Link>
                ) : (
                  <span key={r.phrase} className={`${styles.homeChip} ${langClass(target)}`}>
                    {r.phrase}
                  </span>
                ),
              )}
            </div>
          </div>
        ) : null}
        {learned.length > 0 ? (
          <div className={styles.homeList}>
            <h2 className="label">{t.shower.homeLearned}</h2>
            <ul className={styles.homeLearned}>
              {learned.map((w) => (
                <li key={w.text}>
                  <span className={langClass(target)}>{w.text}</span>
                  <span className={`${styles.gloss} ${langClass(native)}`}>{w.note}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>

      <div className={styles.homeFoot}>{sources}</div>
    </div>
  );
}
