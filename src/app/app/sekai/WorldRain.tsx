"use client";

import { useActionState, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { playToEnd, prefetchAudio, stopAudio } from "@/components/audio";
import { Icon } from "@/components/Icon";
import { keepSentencesInView } from "@/components/keyboard";
import { useDraft, usePref } from "@/components/local";
import { SentenceText, type Highlight } from "@/components/SentenceText";
import { getDict } from "@/lib/i18n";
import { langClass, type Lang } from "@/lib/langs";
import type { ShowerCluster, ShowerSentence } from "@/lib/shower";
import { Material } from "../_shower/Material";
import shower from "../_shower/shower.module.css";
import { recordFinished, tryInWorld, worldWordRain, type WorldTryState } from "../actions";
import app from "../app.module.css";
import { SaidCard } from "./SaidCard";
import styles from "./sekai.module.css";

const GAP_MS = 700;
const TRY_REF = "world-try-ref";

/**
 * ことのあめ inside the world: ことばの雨 of a word the learner met there, falling as in the app (one sentence at a time
 * with its sound, the word lit once they ask), then これで言ってみる and the correction, all without leaving the world.
 * The rain counts as bathed in like any other, so the word comes back in the app's rain too. Translations stay hidden
 * unless asked for.
 */
export function WorldRain({
  word,
  native,
  target,
  rate,
  sound,
  audio,
  local,
  onSheet,
  onBack,
}: {
  word: string;
  native: Lang;
  target: Lang;
  rate: number;
  sound: boolean;
  /** The world's own audio element: a tap has already let it play on a phone. */
  audio: () => HTMLAudioElement;
  /** Preview (no account): the rain made from the world's own sentences, and nothing saved. */
  local?: ShowerCluster | null;
  onSheet: (s: ShowerSentence) => void;
  onBack: () => void;
}) {
  const t = getDict(native);
  const preview = local !== undefined;
  // undefined while it is gathered; null when the library has too few sentences with the word.
  const [cluster, setCluster] = useState<ShowerCluster | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const [shown, setShown] = useState(0);
  const [playing, setPlaying] = useState<number | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [step, setStep] = useState<"rain" | "try">("rain");
  const [attempt, setAttempt] = useState(0);
  const [gloss, setGloss] = usePref("sekaiGloss", false);
  const runRef = useRef(0);
  const recorded = useRef(false);
  const ids = useMemo(() => cluster?.sentences.map((s) => s.id) ?? [], [cluster]);
  const soundRef = useRef(sound);
  useEffect(() => {
    soundRef.current = sound;
  }, [sound]);

  /** Stops the rain falling (and its sound going on to the next sentence). */
  const stopFlow = useCallback(() => {
    runRef.current++;
  }, []);

  async function flowFrom(c: ShowerCluster, index: number) {
    const run = ++runRef.current;
    for (let i = index; i < c.sentences.length; i++) {
      if (run !== runRef.current) return;
      setShown((n) => Math.max(n, i + 1));
      if (soundRef.current) {
        setPlaying(i);
        await playToEnd(audio(), c.sentences[i].audio, c.sentences[i].text, target, rate);
        if (run !== runRef.current) return;
        setPlaying(null);
      }
      if (i < c.sentences.length - 1) await new Promise((r) => setTimeout(r, soundRef.current ? GAP_MS : 900));
    }
  }

  // The rain is gathered for this word, then falls at once.
  useEffect(() => {
    let live = true;
    const gather = local !== undefined ? Promise.resolve(local) : worldWordRain(word);
    gather
      .then((c) => {
        if (!live) return;
        setCluster(c);
        if (c) {
          prefetchAudio(c.sentences.map((s) => s.audio));
          void flowFrom(c, 0);
        }
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
      stopFlow();
    };
    // Gathered once per word.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [word]);

  // Once all of it has fallen, it counts as bathed in (as in the app), whatever the learner does next.
  useEffect(() => {
    if (preview || !cluster || shown < cluster.sentences.length || recorded.current) return;
    recorded.current = true;
    void recordFinished({ patternId: "", word: cluster.word, sentenceIds: ids }).catch(() => {});
  }, [cluster, shown, preview, ids]);

  async function playOne(i: number) {
    if (!cluster) return;
    const run = ++runRef.current;
    setPlaying(i);
    await playToEnd(audio(), cluster.sentences[i].audio, cluster.sentences[i].text, target, rate);
    if (run !== runRef.current) return;
    setPlaying(null);
    if (shown < cluster.sentences.length) void flowFrom(cluster, shown);
  }

  function back() {
    runRef.current++;
    stopAudio(audio());
    onBack();
  }

  const head = (
    <header className={styles.rainHead}>
      <button type="button" className={app.iconLink} onClick={back} aria-label={t.sekai.back}>
        <Icon name="back" size={22} />
      </button>
      <h2 className={`${styles.rainTitle} ${langClass(target)}`}>{t.sekai.rainTitle(word)}</h2>
    </header>
  );

  if (failed || cluster === null || cluster === undefined) {
    return (
      <section className={styles.rainBox} aria-busy={cluster === undefined && !failed}>
        {head}
        <p className={shower.note}>{failed ? t.sekai.rainFailed : cluster === null ? t.sekai.rainNone : t.sekai.rainLoading}</p>
        {cluster === null || failed ? (
          <button type="button" className="btn-quiet" onClick={back}>
            {t.sekai.back}
          </button>
        ) : null}
      </section>
    );
  }

  const glossToggle = (
    <label className={shower.toggle}>
      <input type="checkbox" checked={gloss} onChange={(e) => setGloss(e.target.checked)} />
      {t.sekai.showGloss}
    </label>
  );

  if (step === "try") {
    return (
      <section className={styles.rainBox}>
        {head}
        <Material
          id={TRY_REF}
          label={t.shower.tryRef}
          sentences={cluster.sentences}
          lit={revealed}
          way={cluster.label}
          onReveal={() => setRevealed(true)}
          native={native}
          target={target}
          rate={rate}
          compact
          glosses={gloss}
        />
        {glossToggle}
        {preview ? (
          <p className={shower.note}>{t.sekai.preview}</p>
        ) : (
          <WorldTry
            key={attempt}
            word={cluster.word ?? word}
            ids={ids}
            native={native}
            target={target}
            rate={rate}
            onAgain={() => setAttempt((n) => n + 1)}
            onBack={back}
          />
        )}
      </section>
    );
  }

  const visible = cluster.sentences.slice(0, shown);
  const allShown = shown >= cluster.sentences.length;
  return (
    <section className={styles.rainBox}>
      {head}
      <ol className={shower.list} aria-live="polite">
        {visible.map((s, i) => {
          const highlights: Highlight[] = [
            ...s.memoHits.map((h) => ({ ...h, kind: "memo" as const })),
            ...(revealed && s.mark ? [{ ...s.mark, kind: "mark" as const }] : []),
          ];
          return (
            <li key={s.id} className={i === playing ? `${shower.item} ${shower.playing}` : shower.item}>
              <span className={shower.drop} aria-hidden="true" />
              <div className={shower.itemMain}>
                <button type="button" className={`${shower.sentence} ${langClass(target)}`} onClick={() => onSheet(s)}>
                  <SentenceText text={s.text} highlights={highlights} reading={s.reading} />
                </button>
                {gloss ? (
                  <span className={`${shower.gloss} ${langClass(native)}`}>
                    <SentenceText text={s.gloss} highlights={revealed && s.glossMark ? [{ ...s.glossMark, kind: "mark" }] : []} />
                  </span>
                ) : null}
              </div>
              <button
                type="button"
                className={i === playing ? `${shower.play} ${shower.playOn}` : shower.play}
                onClick={() => playOne(i)}
                aria-label={t.common.play}
              >
                <Icon name="speaker" size={20} />
              </button>
            </li>
          );
        })}
      </ol>
      {glossToggle}
      {allShown ? (
        <div className={shower.after}>
          {revealed ? null : (
            <button type="button" className="btn-quiet" onClick={() => setRevealed(true)}>
              {t.sekai.reveal}
            </button>
          )}
          <button
            type="button"
            className="btn"
            onClick={() => {
              runRef.current++;
              stopAudio(audio());
              setPlaying(null);
              setStep("try");
            }}
          >
            {t.sekai.tryIt}
          </button>
        </div>
      ) : null}
    </section>
  );
}

/** 言ってみる with the word: the field, then the correction in its place. */
function WorldTry({
  word,
  ids,
  native,
  target,
  rate,
  onAgain,
  onBack,
}: {
  word: string;
  ids: string[];
  native: Lang;
  target: Lang;
  rate: number;
  onAgain: () => void;
  onBack: () => void;
}) {
  const t = getDict(native);
  const draft = useDraft(`try:world:${word}`, "text");
  const { wrap } = draft;
  const action = useMemo(() => wrap(tryInWorld.bind(null, word, { source: "library", ids })), [wrap, word, ids]);
  const [state, formAction, pending] = useActionState<WorldTryState, FormData>(action, { error: null, said: null });

  if (state.said) {
    return <SaidCard said={state.said} native={native} target={target} rate={rate} onAgain={onAgain} onBack={onBack} />;
  }
  return (
    <form action={formAction} className={shower.try}>
      <label htmlFor="world-try-text" className="label">
        {t.sekai.tryLabel}
      </label>
      <textarea
        id="world-try-text"
        name="text"
        required
        maxLength={200}
        className={`${shower.textarea} ${langClass(target)}`}
        onFocus={(e) => keepSentencesInView(TRY_REF, e.currentTarget)}
        value={draft.value}
        onChange={(e) => draft.change(e.target.value)}
      />
      <p className={shower.note}>{t.shower.tryHint}</p>
      {state.error ? (
        <p className={shower.error} role="alert">
          {state.error}
        </p>
      ) : null}
      <button type="submit" className="btn" disabled={pending}>
        {pending ? t.shower.tryPending : t.shower.trySubmit}
      </button>
    </form>
  );
}
