"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { playToEnd, stopAudio, type AudioSource } from "@/components/audio";
import { Icon } from "@/components/Icon";
import { usePref } from "@/components/local";
import { SentenceText, type Highlight } from "@/components/SentenceText";
import { getDict } from "@/lib/i18n";
import { langClass, type Lang } from "@/lib/langs";
import type { WorldData } from "@/lib/sekai/load";
import { deedKey, nameOf, say, type Color, type Deed, type NounId, type Said, type WorldLang } from "@/lib/sekai/words";
import type { ShowerCluster, ShowerSentence } from "@/lib/shower";
import { memoSpans } from "@/lib/shower-core";
import { WordSheet, type SheetSentence } from "../_shower/WordSheet";
import shower from "../_shower/shower.module.css";
import app from "../app.module.css";
import type { Anchor, SekaiWorld, WorldEvents } from "./_engine/world";
import { WorldRain } from "./WorldRain";
import styles from "./sekai.module.css";

// A wav with no sound: played on the first tap, it lets a phone play the world's sentences later on its own.
const SILENT = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQAAAAA=";
/** How long a name stays over what was pointed at (the thing in hand keeps its name while it is held). */
const LABEL_MS = 4500;
const KEEP_HEARD = 30;

/** Something the world said, as the rain shows a sentence. */
type Heard = { key: number; deed: Deed; said: Said; audio: AudioSource };
type Label = { key: string; noun: NounId; color?: Color; anchor: Anchor; lasting: boolean };

declare global {
  interface Window {
    __sekai?: { debug: () => ReturnType<SekaiWorld["debug"]> };
  }
}

/**
 * Where a world sentence's sound is: its stored clip (named by its text, as every clip is), and otherwise the server,
 * which puts the sentence together again from the deed and makes the clip once (signed in only).
 */
async function soundOf(deed: Deed, text: string, lang: WorldLang): Promise<AudioSource> {
  const fallback = `/api/tts?world=${encodeURIComponent(deedKey(deed))}&lang=${lang}`;
  try {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    const hash = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
    return { src: `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/pl-audio/Kore/${lang}/${hash}.wav`, fallback };
  } catch {
    return { src: fallback, fallback: null };
  }
}

/**
 * ことのせかい: the world above, and below it (beside it on a wide screen) what was heard there, falling like the rain.
 * Whatever the learner does, wherever and whenever, the world says it; no translation is shown, for what they did is
 * what the sentence means. A word tapped (in a sentence, or a name floating in the world) opens the word sheet: memo it
 * in their own typing, or bathe in its rain (ことばの雨) and say something with it, corrected, without leaving.
 */
export function SekaiPlayer({
  world,
  native,
  target,
  rate,
  preview = false,
}: {
  world: WorldData;
  native: Lang;
  target: WorldLang;
  rate: number;
  /** Development only, signed out: the world as it is, without the parts that need an account. */
  preview?: boolean;
}) {
  const t = getDict(native);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const engineRef = useRef<SekaiWorld | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const unlocked = useRef(false);
  const seq = useRef(0);
  const labelEls = useRef(new Map<string, HTMLElement>());
  const labelsRef = useRef<Label[]>([]);
  const [heard, setHeard] = useState<Heard[]>([]);
  const [labels, setLabels] = useState<Label[]>([]);
  const [playing, setPlaying] = useState<number | null>(null);
  const [sheet, setSheet] = useState<{ sentence: SheetSentence; start: string | null } | null>(null);
  const [rain, setRain] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  // A PC: the mouse captured to look round (a click on the world; Esc sets it free), and what the middle of the view is on.
  const [look, setLook] = useState({ locked: false, can: false });
  const [aim, setAim] = useState<"use" | "name" | null>(null);
  const [sound, setSound] = usePref("sekaiSound", true);
  const soundRef = useRef(sound);
  useEffect(() => {
    soundRef.current = sound;
  }, [sound]);
  useEffect(() => {
    labelsRef.current = labels;
  }, [labels]);

  const audio = useCallback(() => {
    if (!audioRef.current) audioRef.current = new Audio();
    return audioRef.current;
  }, []);

  // The world itself: drawn by three.js, loaded only here (it is large), and told what happens through its events.
  useEffect(() => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) return;
    let engine: SekaiWorld | null = null;
    let live = true;
    const timers = new Map<string, number>();
    const ro = new ResizeObserver(() => engine?.resize(stage.clientWidth, stage.clientHeight));

    const events: WorldEvents = {
      name(key, noun, color, anchor, lasting) {
        // One name at a time: the next thing touched takes the place of the last (the one in hand too).
        setLabels([{ key, noun, color, anchor, lasting }]);
        for (const id of timers.values()) window.clearTimeout(id);
        timers.clear();
        if (!lasting) timers.set(key, window.setTimeout(() => setLabels((ls) => ls.filter((l) => l.key !== key || l.lasting)), LABEL_MS));
        // The word, in the browser's own voice (a single word has no recording of its own).
        if (soundRef.current) void playToEnd(audio(), null, nameOf(noun, target, color).text, target, rate);
      },
      unname(key) {
        window.clearTimeout(timers.get(key));
        setLabels((ls) => ls.filter((l) => l.key !== key));
      },
      said(deed) {
        const said = say(deed, target);
        const key = ++seq.current;
        void soundOf(deed, said.text, target).then((src) => {
          if (!live) return;
          setHeard((h) => [{ key, deed, said, audio: src }, ...h.filter((x) => x.said.text !== said.text)].slice(0, KEEP_HEARD));
          if (soundRef.current) {
            setPlaying(key);
            void playToEnd(audio(), src, said.text, target, rate).then(() => setPlaying((p) => (p === key ? null : p)));
          }
        });
      },
      hold() {},
      phase() {},
      look(locked, can) {
        setLook({ locked, can });
        if (!locked) setAim(null);
      },
      aim(on) {
        setAim(on);
      },
      pressName(x, y) {
        // A name floating at the middle of the view: the mouse is set free and its sheet opens, as a click on it would.
        for (const el of labelEls.current.values()) {
          const r = el.getBoundingClientRect();
          if (el.style.visibility === "hidden" || x < r.left - 6 || x > r.right + 6 || y < r.top - 6 || y > r.bottom + 6) continue;
          document.exitPointerLock();
          el.click();
          return true;
        }
        return false;
      },
      frame() {
        if (!engine) return;
        for (const l of labelsRef.current) {
          const el = labelEls.current.get(l.key);
          if (!el) continue;
          const p = engine.screenOf(l.anchor);
          if (!p) {
            el.style.visibility = "hidden";
            continue;
          }
          el.style.visibility = "visible";
          el.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px) translate(-50%, -100%)`;
        }
      },
    };

    import("./_engine/world").then(
      ({ SekaiWorld }) => {
        if (!live) return;
        const css = getComputedStyle(stage);
        try {
          engine = new SekaiWorld(canvas, {
            accent: css.getPropertyValue("--accent").trim() || "#0a64f0",
            tint: css.getPropertyValue("--tint").trim() || "#e6f0ff",
            reduceMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
            events,
          });
        } catch {
          setFailed(true);
          return;
        }
        engineRef.current = engine;
        engine.resize(stage.clientWidth, stage.clientHeight);
        ro.observe(stage);
        if (process.env.NODE_ENV !== "production") {
          const e = engine;
          window.__sekai = { debug: () => e.debug() };
        }
      },
      () => live && setFailed(true),
    );
    return () => {
      live = false;
      ro.disconnect();
      engine?.dispose();
      engineRef.current = null;
      for (const id of timers.values()) window.clearTimeout(id);
      if (process.env.NODE_ENV !== "production") delete window.__sekai;
    };
  }, [target, rate, audio]);

  useEffect(() => () => stopAudio(audioRef.current), []);

  // The first touch lets the page speak later on its own (a phone allows sound only from a tap).
  function unlock() {
    if (unlocked.current) return;
    unlocked.current = true;
    const el = audio();
    el.src = SILENT;
    void el.play().catch(() => {});
    try {
      const u = new SpeechSynthesisUtterance(" ");
      u.volume = 0;
      window.speechSynthesis?.speak(u);
    } catch {
      // No voice in this browser: the recorded sentences still play.
    }
  }

  async function play(h: Heard) {
    setPlaying(h.key);
    await playToEnd(audio(), h.audio, h.said.text, target, rate);
    setPlaying((p) => (p === h.key ? null : p));
  }

  /** A name floating in the world, opened in the word sheet with itself picked. */
  function openName(l: Label) {
    const n = nameOf(l.noun, target, l.color);
    // A name said in two words (요리 영상, 빨간 사과) is split by the sheet itself.
    const whole = !/\s/.test(n.text) || target === "de" || target === "en";
    const parts = whole ? [{ start: 0, end: n.text.length, base: n.base, kind: "word" as const, meaning: null, gloss: null }] : null;
    setSheet({ sentence: { id: null, text: n.text, reading: n.reading, gloss: null, parts }, start: whole ? n.text : null });
  }

  function openRain(word: string) {
    setSheet(null);
    stopAudio(audioRef.current);
    setPlaying(null);
    setRain(word);
    if (!window.matchMedia("(min-width: 1024px)").matches) {
      requestAnimationFrame(() => panelRef.current?.scrollIntoView({ block: "start", behavior: "smooth" }));
    }
  }

  // Preview only (the library needs an account): a word's rain from what the world has said so far.
  const localRain = (word: string): ShowerCluster | null => {
    const key = word.toLowerCase();
    const sentences: ShowerSentence[] = heard.flatMap((h) => {
      const piece = h.said.parts.find((p) => p.base.toLowerCase() === key);
      return piece
        ? [
            {
              id: `world-${h.key}`,
              text: h.said.text,
              gloss: "",
              reading: h.said.reading,
              audio: h.audio,
              mark: { start: piece.start, end: piece.end },
              glossMark: null,
              seenBefore: false,
              memoHits: [],
              parts: h.said.parts,
            },
          ]
        : [];
    });
    return sentences.length >= 2 ? { patternId: "", word, label: word, again: false, againDays: null, sentences: sentences.slice(0, 4) } : null;
  };

  // The stick, on a phone: walking with the thumb while the other hand looks around.
  const stickRef = useRef<{ id: number; cx: number; cy: number } | null>(null);
  const knobRef = useRef<HTMLSpanElement>(null);
  function stickDown(e: React.PointerEvent<HTMLDivElement>) {
    unlock();
    const r = e.currentTarget.getBoundingClientRect();
    stickRef.current = { id: e.pointerId, cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
    e.currentTarget.setPointerCapture(e.pointerId);
    stickMove(e);
  }
  function stickMove(e: React.PointerEvent<HTMLDivElement>) {
    const s = stickRef.current;
    if (!s || s.id !== e.pointerId) return;
    const max = 44;
    let dx = e.clientX - s.cx;
    let dy = e.clientY - s.cy;
    const len = Math.hypot(dx, dy);
    // The thumb pulled out past the ring: running.
    const run = len > max * 1.35;
    if (len > max) {
      dx = (dx / len) * max;
      dy = (dy / len) * max;
    }
    if (knobRef.current) {
      knobRef.current.style.transform = `translate(${dx}px, ${dy}px)`;
      knobRef.current.dataset.run = run ? "1" : "";
    }
    engineRef.current?.setStick(dx / max, -dy / max, run);
  }
  function stickUp(e: React.PointerEvent<HTMLDivElement>) {
    if (stickRef.current?.id !== e.pointerId) return;
    stickRef.current = null;
    if (knobRef.current) {
      knobRef.current.style.transform = "";
      knobRef.current.dataset.run = "";
    }
    engineRef.current?.setStick(0, 0);
  }

  return (
    <div className={styles.page}>
      <header className={`${app.subbar} ${styles.bar}`}>
        <Link href="/app" className={app.iconLink} aria-label={t.common.back}>
          <Icon name="back" size={22} />
        </Link>
        <h1 className={`${app.subtitleStrong} wordmark-kana`}>{t.sekai.title}</h1>
      </header>

      <div className={styles.split}>
        <div ref={stageRef} className={styles.stage} onPointerDownCapture={unlock}>
          <canvas ref={canvasRef} className={styles.canvas} aria-label={t.sekai.stage} />
          <div className={styles.labels}>
            {labels.map((l) => {
              const n = nameOf(l.noun, target, l.color);
              return (
                <button
                  key={l.key}
                  type="button"
                  ref={(el) => {
                    if (!el) return;
                    labelEls.current.set(l.key, el);
                    const p = engineRef.current?.screenOf(l.anchor);
                    if (p) el.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px) translate(-50%, -100%)`;
                    else el.style.visibility = "hidden";
                    return () => {
                      labelEls.current.delete(l.key);
                    };
                  }}
                  className={`${styles.label} ${l.lasting ? styles.labelHeld : ""} ${langClass(target)}`}
                  onClick={() => openName(l)}
                  aria-label={t.sekai.labelHint(n.text)}
                >
                  <SentenceText text={n.text} reading={n.reading} />
                </button>
              );
            })}
          </div>
          <div
            className={styles.stick}
            onPointerDown={stickDown}
            onPointerMove={stickMove}
            onPointerUp={stickUp}
            onPointerCancel={stickUp}
            aria-hidden="true"
          >
            <span ref={knobRef} className={styles.knob} />
          </div>
          {look.locked && <span className={styles.aim} data-on={aim ?? "none"} aria-hidden="true" />}
          {look.can && !look.locked && !failed && (
            <p className={styles.lookHint} aria-hidden="true">
              {t.sekai.lookStart}
              <small>{t.sekai.lookEsc}</small>
            </p>
          )}
          <p className={styles.keysHint} aria-hidden="true">
            W A S D<span className={styles.keysEsc}>{t.sekai.runKey}</span>
            {look.locked && <span className={styles.keysEsc}>{t.sekai.lookEsc}</span>}
          </p>
          {failed ? <p className={styles.failed}>{t.sekai.noWebgl}</p> : null}
        </div>

        <section ref={panelRef} className={styles.panel} aria-label={t.sekai.heard}>
          {rain ? (
            <WorldRain
              key={rain}
              word={rain}
              native={native}
              target={target}
              rate={rate}
              sound={sound}
              audio={audio}
              local={preview ? localRain(rain) : undefined}
              onSheet={(s) => setSheet({ sentence: s, start: null })}
              onBack={() => setRain(null)}
            />
          ) : (
            <>
              <div className={styles.panelHead}>
                <h2 className="label">{t.sekai.heard}</h2>
                <label className={shower.toggle}>
                  <input
                    type="checkbox"
                    checked={sound}
                    onChange={(e) => {
                      setSound(e.target.checked);
                      if (!e.target.checked) {
                        stopAudio(audioRef.current);
                        setPlaying(null);
                      }
                    }}
                  />
                  {t.sekai.sound}
                </label>
              </div>
              {heard.length === 0 ? (
                <ul className={styles.hints}>
                  <li>{t.sekai.hintMove}</li>
                  <li>{t.sekai.hintPoint}</li>
                  <li>{t.sekai.hintUse}</li>
                  <li>{t.sekai.hintMeaning}</li>
                </ul>
              ) : (
                <>
                  <ol className={shower.list} aria-live="polite">
                    {heard.map((h) => {
                      const highlights: Highlight[] = memoSpans(h.said.text, h.said.parts, world.memo).map((s) => ({ ...s, kind: "memo" as const }));
                      const on = playing === h.key;
                      return (
                        <li key={h.key} className={on ? `${shower.item} ${shower.playing}` : shower.item}>
                          <span className={shower.drop} aria-hidden="true" />
                          <div className={shower.itemMain}>
                            <button
                              type="button"
                              className={`${shower.sentence} ${langClass(target)}`}
                              onClick={() => setSheet({ sentence: { id: null, text: h.said.text, reading: h.said.reading, gloss: null, parts: h.said.parts }, start: null })}
                            >
                              <SentenceText text={h.said.text} highlights={highlights} reading={h.said.reading} />
                            </button>
                          </div>
                          <button
                            type="button"
                            className={on ? `${shower.play} ${shower.playOn}` : shower.play}
                            onClick={() => play(h)}
                            aria-label={t.common.play}
                          >
                            <Icon name="speaker" size={20} />
                          </button>
                        </li>
                      );
                    })}
                  </ol>
                  <p className={shower.note}>{t.sekai.tapNote}</p>
                </>
              )}
              {preview ? <p className={styles.previewNote}>{t.sekai.preview}</p> : null}
            </>
          )}
        </section>
      </div>

      {sheet ? (
        preview ? (
          <PreviewSheet sentence={sheet.sentence} native={native} target={target} onClose={() => setSheet(null)} onRain={openRain} />
        ) : (
          <WordSheet
            key={`${sheet.sentence.id ?? ""}:${sheet.sentence.text}`}
            sentence={sheet.sentence}
            native={native}
            target={target}
            rate={rate}
            onClose={() => setSheet(null)}
            glosses={false}
            startWith={sheet.start}
            onRain={openRain}
          />
        )
      ) : null}
    </div>
  );
}

/** Preview only: the word sheet's chips and the way to a word's rain, without the memo (it needs an account). */
function PreviewSheet({
  sentence,
  native,
  target,
  onClose,
  onRain,
}: {
  sentence: SheetSentence;
  native: Lang;
  target: Lang;
  onClose: () => void;
  onRain: (word: string) => void;
}) {
  const t = getDict(native);
  const words = sentence.parts?.length
    ? sentence.parts.map((p) => ({ word: sentence.text.slice(p.start, p.end), base: p.base }))
    : sentence.text.split(/\s+/).map((w) => ({ word: w, base: w }));
  return (
    <div className={shower.backdrop} onClick={onClose}>
      <div role="dialog" aria-modal="true" className={shower.sheet} onClick={(e) => e.stopPropagation()}>
        <div className={shower.sheetHead}>
          <h2 className={shower.sheetTitle}>{t.word.sheetTitle}</h2>
          <button type="button" className={shower.close} onClick={onClose} aria-label={t.common.close}>
            <Icon name="close" size={20} />
          </button>
        </div>
        <p className={`${shower.sheetSentence} ${langClass(target)}`}>
          <SentenceText text={sentence.text} reading={sentence.reading} />
        </p>
        <div className={shower.chips}>
          {words.map((w, i) => (
            <button key={`${w.word}-${i}`} type="button" className={`${shower.chip} ${langClass(target)}`} onClick={() => onRain(w.base)}>
              {w.word}
            </button>
          ))}
        </div>
        <p className={shower.note}>{t.sekai.preview}</p>
      </div>
    </div>
  );
}
