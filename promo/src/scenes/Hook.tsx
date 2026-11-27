// A. 問い：正解は、選べる。レッスンも、進んでいる（ゲームのような4択：連続記録・XP・ハート、「正解！」と紙吹雪、三つ目で
// 「レッスン クリア！」。どのアプリのものでもない、こちらの色と絵柄）。なのに、自分の言葉では、言えない（色が消えて、白紙の
// 欄に、カーソルだけ）。足りなかったのは、自分で気づいて、自分で使う練習：似た文が雨のように降って
// きて、共通しているところに、文と訳の両方で色が付く（ライブラリの文と、その印）。声はナレーションだけ：ここの文は鳴らさない。
//
// 締め（Close）：その白紙の欄に戻る。今度は、言ってみて直してもらった文が打たれていく。クリアは、ありません。
import { fall, leave, prog, rainFall, SOFT } from "../anim";
import LIB from "../library.json";
import { T, TYPE_PER } from "../timeline";
import { C, FONT } from "../theme";
import { Caret, Icon, Rain, Sent } from "../ui";

const ROWS = ["rain1", "rain2", "rain4"].map((k) => LIB.rain.find((s) => s.key === k)!);
const caption = { position: "absolute", left: 0, right: 0, margin: 0, textAlign: "center", fontFamily: FONT.ui, fontWeight: 600, color: C.ink } as const;

/** よくある4択：問いと、4つの答え（正しいのは `right`）。 */
const QUIZ: { ask: string; choices: string[]; right: number }[] = [
  { ask: "「食べたい」は、どれ？", choices: ["먹고 싶어", "먹지 마", "먹었어", "먹자"], right: 0 },
  { ask: "「行きたい」は、どれ？", choices: ["갔어", "가고 싶어", "가자", "안 가"], right: 1 },
  { ask: "「寝たい」は、どれ？", choices: ["자자", "안 자", "잤어", "자고 싶어"], right: 3 },
];

// ゲームのような学習アプリの色（ここだけ。ことのあめ の色ではない：あとの白紙の欄と、アプリの画面との落差のために）。
const G = { pink: "#ff4f8b", amber: "#ffb100", violet: "#7a5cff", ink: "#2b2d42", track: "#e9e9f0", edge: "#dcdce6" } as const;
const CONFETTI = [G.pink, G.amber, G.violet];

/** 弾んで出る：0 → 少し大きく → 1（`dur` コマ）。 */
function pop(frame: number, at: number, dur = 10): number {
  const p = prog(frame, at, dur, (t) => t);
  return p <= 0 ? 0 : p + 0.28 * Math.sin(p * Math.PI);
}

/** 紙吹雪：`at` のコマに、(x, y) から散る。種は決めてあるので毎回同じ。 */
function Confetti({ frame, at, x, y, n = 16, far = 150 }: { frame: number; at: number; x: number; y: number; n?: number; far?: number }) {
  const p = prog(frame, at, 24, (t) => 1 - (1 - t) * (1 - t));
  if (frame < at || p >= 1) return null;
  return (
    <>
      {Array.from({ length: n }, (_, k) => {
        const angle = k * 2.399963;
        const dist = far * (0.45 + ((k * 7) % 10) / 18);
        return (
          <i
            key={k}
            style={{
              position: "absolute",
              left: x + Math.cos(angle) * dist * p,
              top: y + Math.sin(angle) * dist * p + 90 * p * p,
              width: k % 3 === 0 ? 16 : 11,
              height: k % 3 === 0 ? 8 : 11,
              borderRadius: k % 2 ? 6 : 2,
              background: CONFETTI[k % 3],
              opacity: 1 - p * p,
              transform: `rotate(${k * 40 + p * 300}deg)`,
            }}
          />
        );
      })}
    </>
  );
}

const SHAPES = {
  flame: "M12 2c1 3.4 4.6 5.2 4.6 9.6A4.6 4.6 0 0 1 12 16.2a4.6 4.6 0 0 1-4.6-4.6c0-1.8.8-3 1.8-4 .3 1.4 1 2.2 1.9 2.6C10.6 7.6 11 4.6 12 2z",
  heart: "M12 20s-7-4.4-7-9.6A4 4 0 0 1 12 8a4 4 0 0 1 7 2.4C19 15.6 12 20 12 20z",
  star: "M12 3l2.7 5.6 6.1.8-4.5 4.3 1.1 6.1L12 16.9 6.6 19.8l1.1-6.1L3.2 9.4l6.1-.8z",
  bolt: "M13 2 5 13h5l-1 9 8-11h-5z",
};
function Shape({ name, size, color }: { name: keyof typeof SHAPES; size: number; color: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" style={{ display: "block", flexShrink: 0 }}>
      <path d={SHAPES[name]} fill={color} />
    </svg>
  );
}

/**
 * ゲームのような4択：連続記録の炎、XP、ハート、進む帯。選ぶと「正解！」が弾んで出て、紙吹雪が散り、XP が増える。三つ目で
 * 「レッスン クリア！」。どのアプリのものでもない、こちらの色と絵柄（よくある要素だけを借りる）。このあと色が消えて、白紙の欄。
 */
function Quiz({ frame }: { frame: number }) {
  const h = T.hook;
  const picks = [h.q1, h.q2, h.q3];
  // 次の問いは、正解してから少し（14 コマ）して、右から入れ替わる。
  const NEXT = 14;
  const now = picks.filter((at, i) => i > 0 && frame >= picks[i - 1] + NEXT).length;
  const q = QUIZ[now];
  const picked = frame >= picks[now];
  const done = picks.filter((at) => frame >= at).length;
  const swap = now > 0 ? prog(frame, picks[now - 1] + NEXT, 10, SOFT) : 1;
  const cleared = frame >= h.clear;
  const filled = Math.max(0, done - 1 + prog(frame, picks[Math.max(done - 1, 0)], 12, SOFT)) / 3;
  const xp = 120 + picks.reduce((sum, at) => sum + Math.round(10 * prog(frame, at + 2, 10, SOFT)), 0);
  const chip = { display: "inline-flex", alignItems: "center", gap: 8, padding: "8px 18px", borderRadius: 999, background: "#fff", border: `3px solid ${G.edge}`, fontFamily: FONT.ui, fontSize: 30, fontWeight: 700, color: G.ink, fontVariantNumeric: "tabular-nums" } as const;
  return (
    <div style={{ position: "absolute", left: 510, top: 250, width: 900, ...(frame >= h.blank ? leave(frame, h.blank, 8, 20) : fall(frame, 6, 16, 16)) }}>
      {/* 連続記録・XP・ハート */}
      <div style={{ display: "flex", alignItems: "center", gap: 16, marginBottom: 22 }}>
        <span style={chip}>
          <Shape name="flame" size={32} color={G.amber} />
          {cleared ? 8 : 7}日連続
        </span>
        <span style={{ ...chip, transform: `scale(${1 + 0.08 * Math.sin(prog(frame, picks[Math.max(done - 1, 0)] + 2, 10, (t) => t) * Math.PI)})` }}>
          <Shape name="bolt" size={30} color={G.violet} />
          {xp} XP
        </span>
        <span style={{ flex: 1 }} />
        {[0, 1, 2].map((k) => (
          <Shape key={k} name="heart" size={40} color={G.pink} />
        ))}
      </div>
      {/* 進む帯 */}
      <div style={{ height: 26, borderRadius: 13, background: G.track, overflow: "hidden", marginBottom: 34 }}>
        <div style={{ position: "relative", height: "100%", borderRadius: 13, background: G.pink, width: `${filled * 100}%` }}>
          <i style={{ position: "absolute", left: 14, right: 14, top: 6, height: 6, borderRadius: 3, background: "rgba(255,255,255,0.45)" }} />
        </div>
      </div>
      <div style={{ opacity: swap * (cleared ? 1 - prog(frame, h.clear, 6) : 1), transform: `translateX(${(1 - swap) * 60}px)` }}>
        <p style={{ margin: "0 0 26px", fontFamily: FONT.ui, fontSize: 44, fontWeight: 700, color: G.ink }}>{q.ask}</p>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
          {q.choices.map((c, i) => {
            const on = picked && i === q.right;
            const s = on ? pop(frame, picks[now], 9) : 1;
            return (
              <span
                key={c}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  minHeight: 104,
                  padding: "0 32px",
                  borderRadius: 22,
                  border: `3px solid ${on ? G.amber : G.edge}`,
                  borderBottomWidth: 8,
                  background: on ? "#fff4cf" : "#fff",
                  color: G.ink,
                  fontFamily: FONT.ko,
                  fontSize: 38,
                  fontWeight: 600,
                  transform: `scale(${on ? 0.92 + 0.08 * s : 1})`,
                }}
              >
                {c}
                {on ? <Icon name="check" size={44} stroke={3.2} color={G.amber} /> : null}
              </span>
            );
          })}
        </div>
        {/* 正解！ */}
        {picked && !cleared ? (
          <div style={{ display: "flex", alignItems: "center", gap: 16, marginTop: 26, padding: "18px 30px", borderRadius: 22, background: G.amber, color: "#fff", fontFamily: FONT.ui, fontSize: 40, fontWeight: 700, transformOrigin: "left center", transform: `scale(${pop(frame, picks[now] + 1, 9)})` }}>
            <Shape name="star" size={44} color="#fff" />
            正解！
            <span style={{ marginLeft: "auto", fontSize: 32 }}>+10 XP</span>
          </div>
        ) : null}
      </div>
      {picks.map((at, i) => (
        <Confetti key={at} frame={frame} at={at + 1} x={QUIZ[i].right % 2 ? 680 : 220} y={QUIZ[i].right < 2 ? 260 : 380} />
      ))}
      {/* レッスン クリア！ */}
      {cleared ? (
        <div style={{ position: "absolute", left: 0, right: 0, top: 150, display: "flex", flexDirection: "column", alignItems: "center", gap: 22 }}>
          <div style={{ display: "flex", gap: 18 }}>
            {[0, 1, 2].map((k) => (
              <span key={k} style={{ transform: `scale(${pop(frame, h.clear + 2 + k * 3, 9)}) rotate(${(k - 1) * 12}deg)`, marginTop: k === 1 ? 0 : 26 }}>
                <Shape name="star" size={k === 1 ? 130 : 104} color={G.amber} />
              </span>
            ))}
          </div>
          <p style={{ margin: 0, fontFamily: FONT.ui, fontSize: 84, fontWeight: 700, color: G.ink, letterSpacing: "0.02em", transform: `scale(${pop(frame, h.clear + 4, 10)})` }}>レッスン クリア！</p>
          <p style={{ margin: 0, display: "flex", gap: 16, transform: `scale(${pop(frame, h.clear + 9, 9)})` }}>
            <span style={{ ...chip, borderColor: G.violet, color: G.violet }}>+30 XP</span>
            <span style={{ ...chip, borderColor: G.amber }}>
              <Shape name="flame" size={32} color={G.amber} />
              8日連続
            </span>
          </p>
          <Confetti frame={frame} at={h.clear + 3} x={450} y={90} n={34} far={420} />
        </div>
      ) : null}
    </div>
  );
}

/** 白紙の欄：自分の言葉で書くところ。`text`：打たれた字。 */
function Field({ frame, text = "", top }: { frame: number; text?: string; top: number }) {
  return (
    <div style={{ position: "absolute", left: 460, top, width: 1000 }}>
      <p style={{ margin: "0 0 16px", fontFamily: FONT.ui, fontSize: 28, fontWeight: 600, color: C.muted }}>自分の言葉で</p>
      <div style={{ minHeight: 190, padding: "34px 38px", border: `3px solid ${C.ink}`, borderRadius: 26, background: C.paper, fontFamily: FONT.ko, fontSize: 54, fontWeight: 500, lineHeight: 1.6, color: C.ink }}>
        {text}
        <Caret frame={frame} color={C.ink} />
      </div>
    </div>
  );
}

export function Hook({ frame }: { frame: number }) {
  const h = T.hook;
  const falls = [h.s1, h.s2, h.s3];
  const lit = prog(frame, h.mark, 15);
  return (
    <>
      <Rain frame={frame} scale={1.7} fade={0.5 * prog(frame, h.out, 20) * (1 - 0.45 * prog(frame, h.s1, 20))} />

      {/* 正解は、選べる。レッスンも、進んでいる。 */}
      {frame < h.blank + 14 ? (
        <>
          <p style={{ ...caption, top: 96, fontSize: 60, lineHeight: 1.4, color: C.ink2, ...(frame >= h.blank ? leave(frame, h.blank, 8, 12) : {}) }}>
            <span style={{ display: "inline-block", ...fall(frame, 12, 14, 16) }}>正解は、選べる。</span>
            <span style={{ display: "inline-block", marginLeft: 28, ...fall(frame, h.q2 - 14, 14, 16) }}>レッスンも、進んでいる。</span>
          </p>
          <Quiz frame={frame} />
        </>
      ) : null}

      {/* なのに、自分の言葉では、言えない。 */}
      {frame >= h.blank && frame < h.out + 14 ? (
        <div style={frame >= h.out ? leave(frame, h.out, 12) : fall(frame, h.blank + 6, 16, 16)}>
          <p style={{ ...caption, top: 210, fontSize: 72, lineHeight: 1.45, letterSpacing: "0.01em" }}>なのに、自分の言葉では、言えない。</p>
          <Field frame={frame} top={430} />
        </div>
      ) : null}

      {/* 似た文が降ってきて、共通しているところが光る */}
      {frame >= h.s1 ? (
        <>
          <ol style={{ position: "absolute", left: 610, top: 150, width: 700, margin: 0, padding: 0, listStyle: "none", borderTop: `1.5px solid ${C.line}` }}>
            {ROWS.map((s, i) => (
              <li key={s.key} style={{ display: "flex", alignItems: "stretch", gap: 30, padding: "24px 0", borderBottom: `1.5px solid ${C.line}`, ...rainFall(frame, falls[i]) }}>
                <span style={{ width: 5, margin: "8px 0", borderRadius: 3, background: C.line2, transformOrigin: "top", transform: `scaleY(${prog(frame, falls[i] + 7, 13)})` }} />
                <span style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  <span style={{ fontFamily: FONT.ko, fontSize: 58, fontWeight: 500, lineHeight: 1.6 }}>
                    <Sent text={s.text} hl={s.mark ? [{ start: s.mark[0], end: s.mark[1], kind: "mark", p: lit }] : []} />
                  </span>
                  <span style={{ fontFamily: FONT.ja, fontSize: 28, lineHeight: 1.5, color: C.muted }}>
                    <Sent text={s.gloss} color={C.muted} hl={s.glossMark ? [{ start: s.glossMark[0], end: s.glossMark[1], kind: "mark", p: lit }] : []} />
                  </span>
                </span>
              </li>
            ))}
          </ol>
          <p style={{ ...caption, top: 800, fontSize: 50, lineHeight: 1.5 }}>
            <span style={{ display: "block", ...fall(frame, h.s1 + 6, 14, 16) }}>足りなかったのは、正解する練習ではなく、</span>
            <span style={{ display: "block", ...fall(frame, h.mark, 14, 16) }}>
              <span style={{ color: C.accent }}>自分で気づいて、自分で使う</span>練習。
            </span>
          </p>
        </>
      ) : null}
    </>
  );
}

/** 締め：はじめの白紙の欄に、言ってみて直してもらった文が打たれていく。 */
export function Close({ frame }: { frame: number }) {
  const c = T.close;
  const text = [...LIB.say.corrected];
  const count = frame >= c.type ? Math.min(text.length, Math.floor((frame - c.type) / (TYPE_PER * 30)) + 1) : 0;
  return (
    <>
      <Rain frame={frame} scale={1.7} fade={0.3} />
      <div style={fall(frame, c.start + 4, 16, 16)}>
        <Field frame={frame} text={text.slice(0, count).join("")} top={250} />
      </div>
      <p style={{ ...caption, top: 640, fontSize: 64, lineHeight: 1.5, letterSpacing: "0.01em" }}>
        <span style={{ display: "block", ...fall(frame, c.start + 20, 14, 16) }}>クリアは、ありません。</span>
        <span style={{ display: "block", ...fall(frame, c.line, 14, 16) }}>
          あるのは、<span style={{ color: C.accent }}>言えること</span>が、増えていくこと。
        </span>
      </p>
    </>
  );
}
