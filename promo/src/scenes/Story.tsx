// C. アプリの画面で、ひとめぐり。左に映像の言葉、右にアプリ（電話の幅：アプリの枠のいちばん広い 560px）。
//   浴びる：最初の画面（これから降る雨：はじめてのかたち。その下に自分の成長、いちばん下に雨の種類）で 浴びる を押すと、同じ
//     かたち（〜したい）の4つの文が、置き場の声で一つずつ降る。説明はない。
//   気づく：「共通しているところは？」で、文と訳の同じところに色が付く。共通していたところ：したいことを言う。
//   予想する：雨の三文目（오늘은 일찍 자고 싶어.）を押して、語のシート。오늘 を選ぶと、ほかの文が5つ。左でその訳を見比べて、
//     語と予想（今日）を自分で打ってメモ。일찍 は「予想できなかった」で残す（答え合わせのボタンは出るが、押さない）。
//   言ってみる：「これで言ってみる」で、言ってみるの頁。さっきの4文が詰めて並び（欄と一緒に、ひと目で見える）、その下の欄に、
//     雨の文から組んだ 오늘은 한국에 딸기 먹고 싶어. を打って、直してもらう。直った：あなたの文と直した文（에 に 서 を足した。
//     使えたかたちは光り、メモした語には点線）、どこを直したか。
//   ことばの雨：最初の画面に「予想できなかった語が入っています」。その 일찍 が、かたちの違う4つの文で降り（メモした語なので
//     点線が付く）、共通しているところとして光る。
//   自由に添削：かしこまった文に、＋ でニュアンス（友だちを軽く誘う感じで）を添えて、直してもらう。
//   ことばの網：自分の頁。網が広がり、さっき直してもらった文が、言う順に一つずつ光って進む。点を押すと、その語を真ん中に
//     した図：細い線（まだ言っていない言い方）の横の ＋ から、言ってみる。
//   （ここで全面の締め：Hook.tsx の Close。この画面は見えていない）
//   3つの言葉：はじめの画面で選べる 韓国語・英語・中国語。同じ文（いちごが食べたい）が、それぞれの声で。
import type { CSSProperties, ReactNode } from "react";
import { fall, leave, mix, mixColor, prog, rainFall, rise, SOFT } from "../anim";
import LIB from "../library.json";
import { sounding, startOf, T, TYPE_PER, WALK_PER, type ClipId } from "../timeline";
import { C, FONT, fontOf, type Lang } from "../theme";
import { BottomNav, Btn, Caret, Icon, label, Logo, note, PlayButton, Press, Rain, Sent, SolidSpeak, Sources, Toggles, Toolbar, TopBar, type HL } from "../ui";
import { CAP, Captions, type Cap } from "./Caption";

/** 映像の言葉：ひとめぐり（浴びる → 気づく → 予想する → 言ってみる → ことばの雨 → 自由に添削 → ことばの網）。 */
const CAPS: Cap[] = [
  { from: T.rain.cap, door: "rain", main: [["説明は、ありません。"], ["似た文が、降ってくるだけ。"]], sub: [["覚えようとしなくて大丈夫。"], ["聞きながら、見比べる。"]] },
  {
    from: T.notice.cap,
    door: "notice",
    main: [["共通しているところに、"], ["自分で気づく。"]],
    sub: [["答え合わせは、文と訳の同じところに"], ["色が付くだけ。"]],
    subAt: T.notice.press,
  },
  { from: T.guess.cap, door: "guess", main: [["知らない語も、"], ["すぐには教えない。"]], sub: [["文を押して語を選ぶと、ほかの文が出てくる。"]], subAt: T.guess.tap },
  { from: T.guess.predict, door: "guess", main: [["見比べて、"], ["意味を予想する。"]] },
  { from: T.stuck.cap, door: "guess", main: [["分からなければ、"], ["そのまま残していい。"]], sub: [["答えを見るかどうかは、自分で決める。"]], subAt: T.stuck.look },
  { from: T.tri.cap, door: "say", main: [["浴びたかたちで、"], ["自分のことを言ってみる。"]], sub: [["さっき降ってきた4文を、見ながら書ける。"]] },
  { from: T.fixed.cap, door: "say", main: [["AI が直して、"], ["理由を説明してくれる。"]], sub: [["直った文は、コピーしてそのまま送れる。"]] },
  {
    from: T.word.cap,
    door: "word",
    main: [["予想できなかった語が、"], ["別の文で、また降ってくる。"]],
    sub: [["浴びているうちに、分かるようになる。"]],
    subAt: T.word.said,
  },
  { from: T.free.cap, door: "free", main: [["本当に送りたい一言も、"], ["そのまま直せる。"]], sub: [["どんな感じで伝えたいかも、添えられる。"]], subAt: T.free.plus },
  { from: T.net.cap, door: "net", main: [["出会ったことばは、"], ["線でつながっている。"]], sub: [["線をたどると、文になる。"]], subAt: T.net.walk },
  { from: T.net.cap2, door: "net", main: [["まだ使っていない線が、"], ["次に言えること。"]], sub: [["細い線の ＋ から、言ってみる。"]], subAt: T.net.plus },
];

/** 映像の言葉：締めのあと、3つの言葉。 */
const LANGS: Cap[] = [
  {
    from: T.langs.cap,
    door: "langs",
    main: [["韓国語・英語・中国語を、"], ["日本語から。"]],
    sub: [["例文は、4つの言葉でそろえてある。"], ["中国語には、ピンインが付く。"]],
  },
];

const PANEL = { left: 880, top: 40, width: 900, height: 1000 };
/** 電話の幅：アプリの枠（app.module.css の .shell）のいちばん広い幅。 */
const PW = 560;
const K = PANEL.width / PW;
const PH = PANEL.height / K;
/** 下のタブ（4 + 50 + 8、上の線）。 */
const NAV = 63;
/** タブの上に見えている高さ。 */
const VIEW = PH - NAV;

export function Story({ frame }: { frame: number }) {
  return (
    <>
      <Captions frame={frame} caps={CAPS} until={T.close.start} />
      <Captions frame={frame} caps={LANGS} until={T.end.start} />
      <Compare frame={frame} />
      <Panel frame={frame} />
    </>
  );
}

/** 予想で、訳の中の その語のところ：どの訳にもある「今日」か「今夜」（学習者が見比べるところ。データではない）。 */
const SAME = /今日|今夜/;

/**
 * 見比べる（予想するの左、本文の下）：語のシートに出てきた、ほかの文の訳。「見比べて」で、どの訳にもある同じようなところが
 * 一つずつ光る（同じ色が対応：アプリの答え合わせと同じ見せ方）。予想を打つところで、たぶん。
 */
function Compare({ frame }: { frame: number }) {
  const g = T.guess;
  const until = T.stuck.cap;
  if (frame < g.others || frame > until + 14) return null;
  const style = frame >= until ? leave(frame, until, 9, 12) : fall(frame, g.others + 4, 12, 14);
  const word = LIB.look.word;
  return (
    <div style={{ position: "absolute", left: CAP.left, top: 600, width: CAP.width, ...style }}>
      <p style={{ margin: "0 0 10px", fontSize: 24, fontWeight: 600, color: C.muted, fontFamily: FONT.ui }}>
        <span style={{ fontFamily: FONT.ko }}>{word}</span> が入った、ほかの文の訳
      </p>
      <div style={{ display: "flex", flexDirection: "column", padding: "10px 26px", background: C.surface, borderRadius: 18 }}>
        {LIB.look.others.map((o, i) => {
          const m = o.gloss.match(SAME);
          const hl: HL[] = m ? [{ start: m.index!, end: m.index! + m[0].length, kind: "mark", p: prog(frame, g.compare + i * 3, 12, SOFT) }] : [];
          return (
            <span key={o.text} style={{ padding: "7px 0", fontFamily: FONT.ja, fontSize: 26, lineHeight: 1.45, color: C.ink2, borderTop: i ? `1px solid ${C.line2}` : undefined }}>
              <Sent text={o.gloss} color={C.ink2} hl={hl} />
            </span>
          );
        })}
      </div>
      <p style={{ margin: "20px 0 0", fontSize: 32, fontWeight: 600, lineHeight: 1.4, color: C.accent, fontFamily: FONT.ui, ...fall(frame, g.note, 10, 14) }}>
        たぶん、<span style={{ fontFamily: FONT.ko }}>{word}</span> は「{LIB.look.guess}」。
      </p>
    </div>
  );
}

function Panel({ frame }: { frame: number }) {
  // どの画面を、いつから：雨（気づく・予想するも、この頁で）→ 言ってみる → 直った → ことばの雨 → 自由に添削 → その直った文 →
  // ことばの網 →（締めで見えないあいだに）3つの言葉。
  const shows: [from: number, Screen: (p: { frame: number }) => ReactNode][] = [
    [T.rain.start, RainScreen],
    [T.tri.open, TryScreen],
    [T.fixed.start, FixScreen],
    [T.word.start, WordRainScreen],
    [T.free.start, FreeScreen],
    [T.free.fixed, FreeFixScreen],
    [T.net.start, NetScreen],
    [T.close.start + 12, LangsScreen],
  ];
  const w = (i: number) => (i === 0 ? 1 : prog(frame, shows[i][0], 12, SOFT)) * (i === shows.length - 1 ? 1 : 1 - prog(frame, shows[i + 1][0], 12, SOFT));
  return (
    <div style={{ position: "absolute", ...PANEL, borderRadius: 28, border: `1.5px solid ${C.line2}`, overflow: "hidden", background: C.paper, ...fall(frame, T.rain.start, 24, 18) }}>
      <div style={{ position: "absolute", left: 0, top: 0, width: PW, height: PH, transform: `scale(${K})`, transformOrigin: "0 0", fontFamily: FONT.ui, color: C.ink, fontSize: 16, lineHeight: 1.6 }}>
        {shows.map(([, Screen], i) =>
          w(i) > 0 ? (
            <div key={i} style={{ position: "absolute", inset: 0, overflow: "hidden", opacity: w(i), background: C.paper }}>
              <Screen frame={frame} />
            </div>
          ) : null,
        )}
      </div>
    </div>
  );
}

// ---- 部品 -----------------------------------------------------------------------------------------------------------

/** 画面を下へ送る：[いつ, どこまで, 何コマで] を順に。 */
function glide(frame: number, steps: [at: number, to: number, dur?: number][]): number {
  let v = 0;
  for (const [at, to, dur = 18] of steps) v = mix(v, to, prog(frame, at, dur, SOFT));
  return v;
}

/** 送られる頁（下のタブの分だけ、下にあき：app.module.css の .main）。 */
function Scroll({ y, children, bottom = NAV }: { y: number; children: ReactNode; bottom?: number }) {
  return <div style={{ position: "absolute", left: 0, right: 0, top: 0, paddingBottom: bottom, transform: `translateY(${-y}px)` }}>{children}</div>;
}

/** 浴びるの頁：名前と言葉の組、その下に中身（.body：上下 32px、左右 20px）。雨の種類は、最初の画面のいちばん下だけ。 */
function ShowerPage({ target = "한국어", targetLang = "ko", children }: { target?: string; targetLang?: Lang; children: ReactNode }) {
  return (
    <>
      <TopBar target={target} targetLang={targetLang} />
      <div style={{ padding: "32px 20px 32px" }}>{children}</div>
    </>
  );
}

/** 降っているあいだの並び（.wrap：間 20px）：雨の上の帯、雨、そのあと。 */
function Wrap({ children }: { children: ReactNode }) {
  return <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>{children}</div>;
}

/** 浴びるの最初の画面の、自分の成長のところ（scripts/assets.mjs が、その時までの網からアプリと同じ計算で出したもの）。 */
type HomeData = { early: boolean; next: { kind: string; text: string; gloss: string; phrase: string; times: number } | null; recent: string[] };
const HOME = LIB.home as { first: HomeData; second: HomeData };
/** メモした語のお知らせ（.memoNote）：また出会うものの紫。 */
const memoNote: CSSProperties = { margin: 0, fontSize: 13, lineHeight: 1.7, color: C.again, fontWeight: 500, fontFamily: FONT.ui };

/**
 * 浴びるの最初の画面（_shower/RainHome.tsx）。上：これから降る雨（どんな雨か、何文か、予想できなかった語が入っていればその
 * こと、浴びる、自動で流す・訳を隠す）。その下：自分の成長（あと一歩で言える文、なければ何度も浴びてまだ言っていない言い方。
 * さいきん言えるようになった）。いちばん下：雨の種類。毎回同じもの（空の絵、雨が来ています）は、もう無い。
 */
function Home({ frame, press, title, detail, stuck = false, home }: { frame: number; press: number; title: string; detail: string; stuck?: boolean; home: HomeData }) {
  const next = home.next;
  const at = next ? next.text.indexOf(next.phrase) : -1;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 28 }}>
      <section style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <p style={label}>これから降る雨</p>
        <p style={{ margin: 0, fontSize: 24, fontWeight: 600, lineHeight: 1.4 }}>{title}</p>
        <p style={{ margin: 0, fontSize: 15, lineHeight: 1.7, color: C.ink2 }}>{detail}</p>
        {stuck ? <p style={memoNote}>予想できなかった語が入っています。見比べて、意味を予想してみてください。</p> : null}
        {home.early ? <p style={{ margin: 0, fontSize: 15, lineHeight: 1.8, color: C.ink2 }}>聞きながら見比べて、共通しているところを探してみてください。答え合わせは最後に。</p> : null}
        <Btn full press={frame - press} style={{ marginTop: 12 }}>
          <Icon name="shower" size={22} />
          浴びる
        </Btn>
        <Toggles />
      </section>
      <section style={{ display: "flex", flexDirection: "column", gap: 24 }}>
        {next ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 6, padding: 18, background: C.surface, borderRadius: 12 }}>
            <p style={label}>{next.kind === "step" ? "あと一歩で言える文" : "何度も浴びて、まだ言っていない言い方"}</p>
            <p style={{ margin: 0, fontFamily: FONT.ko, fontSize: 21, fontWeight: 500, lineHeight: 1.7 }}>
              <Sent text={next.text} hl={at === -1 ? [] : [{ start: at, end: at + next.phrase.length, kind: "mark" }]} />
            </p>
            <p style={{ margin: 0, fontFamily: FONT.ja, fontSize: 14, color: C.muted }}>{next.gloss}</p>
            <p style={note}>{next.kind === "step" ? "色のついたところだけ、まだ言っていません。" : `${next.times}つの文で浴びました。`}</p>
            <Btn quiet full style={{ marginTop: 10 }}>
              <span>＋</span>
              <span style={{ fontFamily: FONT.ko }}>「{next.phrase}」で言ってみる</span>
            </Btn>
          </div>
        ) : home.recent.length === 0 ? (
          <p style={note}>雨のあとに自分のことを言ってみると、言えるようになったことがここに並びます。</p>
        ) : null}
        {home.recent.length > 0 ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <p style={label}>さいきん言えるようになった</p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {home.recent.map((phrase) => (
                <span key={phrase} style={{ minHeight: 40, display: "inline-flex", alignItems: "center", padding: "0 14px", border: `1px solid ${C.line2}`, borderRadius: 999, fontFamily: FONT.ko, fontSize: 16 }}>
                  {phrase}
                </span>
              ))}
            </div>
          </div>
        ) : null}
      </section>
      <Sources />
    </div>
  );
}

type Rained = { key: string; lang: string; text: string; gloss: string; mark: number[] | null; glossMark: number[] | null; reading: string[] | null };

/** メモした語が文の中に出てくるところ（アプリの findMemoHits：つづりで探す）。点線の下線になる。 */
function memoHits(text: string, words: string[]): HL[] {
  const out: HL[] = [];
  for (const w of words) for (let at = text.indexOf(w); at !== -1; at = text.indexOf(w, at + w.length)) out.push({ start: at, end: at + w.length, kind: "memo" });
  return out;
}

/**
 * 雨の一文（.item）：雨粒、文、訳、再生。`at`：降ってきたコマ。鳴っている間は青く、波紋。`tap`：文を押したコマ。
 * `memo`：この雨が選ばれたときにメモしてあった語（点線の下線）。
 */
function Item({ frame, s, at, revealAt = Infinity, tap = -99, memo = [] }: { frame: number; s: Rained; at: number; revealAt?: number; tap?: number; memo?: string[] }) {
  const play = sounding(frame, s.key as ClipId);
  const playing = play >= 0;
  const lit = prog(frame, revealAt, 15, SOFT);
  const lang = s.lang as Lang;
  const hl: HL[] = [...memoHits(s.text, memo), ...(s.mark ? [{ start: s.mark[0], end: s.mark[1], kind: "mark" as const, p: lit }] : [])];
  return (
    <li style={{ display: "flex", alignItems: "center", gap: 12, padding: "16px 0", borderBottom: `1px solid ${C.line}`, ...rainFall(frame, at) }}>
      <span
        style={{
          flexShrink: 0,
          alignSelf: "stretch",
          width: 3,
          margin: "6px 0",
          borderRadius: 2,
          background: mixColor(C.line2, C.accent, playing ? prog(frame, frame - play, 9) : 0),
          transformOrigin: "top",
          transform: `scaleY(${prog(frame, at + 7, 13, (t) => 1 - (1 - t) * (1 - t))})`,
        }}
      />
      <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 4 }}>
        <span style={{ position: "relative", alignSelf: "flex-start", fontFamily: fontOf(lang), fontSize: 23, fontWeight: 500, lineHeight: 1.75, color: playing ? C.accent : C.ink, borderRadius: 6 }}>
          <Sent text={s.text} hl={hl} reading={s.reading} color={playing ? C.accent : C.ink} />
          <Press t={frame - tap} size={56} />
        </span>
        <span style={{ fontFamily: FONT.ja, fontSize: 14, color: C.muted }}>
          <Sent text={s.gloss} color={C.muted} hl={s.glossMark ? [{ start: s.glossMark[0], end: s.glossMark[1], kind: "mark", p: lit }] : []} />
        </span>
      </div>
      <PlayButton play={play} />
    </li>
  );
}

/** 共通していたところ（.answer）。 */
function Answer({ frame, at }: { frame: number; at: number }) {
  return (
    <section style={{ display: "flex", flexDirection: "column", gap: 6, padding: 18, background: C.surface, borderRadius: 12, ...rise(frame, at, 6, 9) }}>
      <p style={label}>共通していたところ</p>
      <p style={{ margin: 0, fontSize: 19, fontWeight: 600, lineHeight: 1.5 }}>{LIB.label}</p>
      <p style={{ ...note, lineHeight: 1.7 }}>文の中と訳の中で、同じ色のところが対応しています。</p>
    </section>
  );
}

/** フォーカスのある欄（:focus-visible の 2px の輪）。 */
const focusRing = (on: boolean): CSSProperties => (on ? { outline: `2px solid ${C.accent}`, outlineOffset: 2 } : {});

/** 頁の上の帯（app.module.css の .subbar）：戻ると、頁の名前。 */
function SubBar({ title, strong = false }: { title: string; strong?: boolean }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 4, padding: "8px 12px 8px 8px", borderBottom: `1px solid ${C.line}` }}>
      <span style={{ width: 44, height: 44, flexShrink: 0, display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
        <Icon name="back" size={22} />
      </span>
      <p style={{ flex: 1, margin: 0, fontSize: 15, fontWeight: strong ? 600 : 500 }}>{title}</p>
    </div>
  );
}

/**
 * 言ってみるの文（_shower/Material.tsx の compact：電話では、キーボードが出ても4文とも欄の上に見えるように詰めてある。字は
 * 小さめ、訳はすぐ下、再生は小さめ、案内の一行は無い）。見出しと働き（答え合わせのあとなので光ったまま）、4つの文。言って
 * みるの頁と、直った文の頁で同じもの。`memo`：その頁を開いたときにメモしてあった語（点線の下線）。
 */
function Material({ title, memo = [] }: { title: string; memo?: string[] }) {
  return (
    <section style={{ display: "flex", flexDirection: "column", gap: 4 }}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "4px 12px" }}>
        <p style={label}>{title}</p>
        <span style={{ padding: "2px 10px", borderRadius: 999, background: C.tint, color: C.accent, fontSize: 13, fontWeight: 600 }}>{LIB.label}</span>
      </div>
      <ul style={{ listStyle: "none", margin: 0, padding: 0, borderTop: `1px solid ${C.line}` }}>
        {RAIN.map((s) => (
          <li key={s.key} style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 0", borderBottom: `1px solid ${C.line}` }}>
            <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
              <span style={{ alignSelf: "flex-start", fontFamily: fontOf(s.lang as Lang), fontSize: 17, fontWeight: 500, lineHeight: 1.5, borderRadius: 6 }}>
                <Sent text={s.text} hl={[...memoHits(s.text, memo), ...(s.mark ? [{ start: s.mark[0], end: s.mark[1], kind: "mark" as const }] : [])]} reading={s.reading} />
              </span>
              <span style={{ fontFamily: FONT.ja, fontSize: 12.5, lineHeight: 1.5, color: C.muted }}>
                <Sent text={s.gloss} color={C.muted} hl={s.glossMark ? [{ start: s.glossMark[0], end: s.glossMark[1], kind: "mark" }] : []} />
              </span>
            </div>
            <PlayButton size={36} />
          </li>
        ))}
      </ul>
    </section>
  );
}

// ---- 浴びる・気づく（雨の頁） ------------------------------------------------------------------------------------------

const RAIN = LIB.rain as Rained[];
/** 映像の学習者がメモした語：見比べて予想を書いた 오늘 と、予想できなかった 일찍。 */
const MEMO = [LIB.look.word, LIB.look.stuck];
/**
 * 雨の頁の高さの目安（px）：文の並びの上（名前の帯 56、頁の上のあき 32、雨の上の帯 36、間 20）、一文、など。画面をどこまで
 * 送るかに使う。
 */
const LIST_TOP = 144;
const ITEM = 100;
const listBottom = (n: number) => LIST_TOP + 1 + n * ITEM;
/** 送らなくても見えているものは、送らない。 */
const reach = (bottom: number) => Math.max(0, bottom - VIEW);

function RainScreen({ frame }: { frame: number }) {
  const r = T.rain;
  const n = T.notice;
  const tr = T.tri;
  const g = T.guess;
  const at = [r.press + 3, startOf("rain2"), startOf("rain3"), startOf("rain4")];
  const shown = at.filter((a) => frame >= a).length;
  const all = shown === RAIN.length;
  const revealed = frame >= n.reveal;
  // 画面の送り：最初の画面を、いちばん下の雨の種類まで → 降りはじめに上へ → 4つ目に合わせて → 答え合わせのボタン → 答え →
  // これで言ってみる。
  const afterTop = listBottom(4) + 20;
  const answerEnd = afterTop + 120;
  const tryTop = answerEnd + 12;
  const y = glide(frame, [
    [r.look, 84, 22],
    [r.press + 3, 0, 14],
    [at[3] + 4, reach(listBottom(4) + 16), 20],
    [n.start + 2, reach(afterTop + 52 + 16), 22],
    [n.reveal + 8, reach(answerEnd + 12), 24],
    [tr.start + 1, reach(tryTop + 52 + 16), 14],
  ]);
  return (
    <>
      <Scroll y={y}>
        <ShowerPage>
          {shown === 0 ? (
            <Home frame={frame} press={r.press} title="はじめてのかたち" detail={`${RAIN.length}つの文が、音声付きで降ってきます`} home={HOME.first} />
          ) : (
            <Wrap>
              <Toolbar badge="はじめてのかたち" />
              <ol style={{ listStyle: "none", margin: 0, padding: 0, borderTop: `1px solid ${C.line}` }}>
                {RAIN.slice(0, shown).map((s, i) => (
                  <Item key={s.key} frame={frame} s={s} at={at[i]} revealAt={n.reveal} tap={s.text === LIB.look.sentence ? g.tap : -99} />
                ))}
              </ol>
              {all ? (
                <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  {revealed ? (
                    <Answer frame={frame} at={n.reveal} />
                  ) : (
                    <Btn quiet full press={frame - n.press}>
                      共通しているところは？
                    </Btn>
                  )}
                  <Btn full press={frame - tr.press}>
                    これで言ってみる
                  </Btn>
                </div>
              ) : null}
            </Wrap>
          )}
        </ShowerPage>
      </Scroll>
      <BottomNav active="shower" />
      <WordSheet frame={frame} />
    </>
  );
}

// ---- 言ってみる（これで言ってみるの頁：_shower/TryPage.tsx）と、語のシート（_shower/WordSheet.tsx） --------------------------------------------------

/** 言ってみるの頁の高さの目安（px）：直してもらうの下の端（頁の帯 61、あき 20、詰めた4文 259、間 28、欄と案内とボタン 191）。 */
const FORM_BOTTOM = 559;

/**
 * これで言ってみるの頁：さっきの4文（光ったまま、詰めて）、その下に欄。4文も欄もボタンも、送らずにひと目で見える（アプリが
 * 文を詰めてあるのは、このため）。欄を押して打ち、直してもらう（ボタンの下に少しあきが出るぶんだけ送る）。この頁を開いたのは
 * 雨の頁の中なので、雨のあいだにメモした語の点線は、まだ付かない（付くのは、直った文の頁から）。
 */
function TryScreen({ frame }: { frame: number }) {
  const t = T.tri;
  const attempt = [...LIB.say.attempt];
  const count = frame >= t.type ? Math.min(attempt.length, Math.floor((frame - t.type) / (TYPE_PER * 30)) + 1) : 0;
  const sending = frame >= t.send;
  const focused = frame >= t.field && !sending;
  const y = glide(frame, [[t.typed - 3, reach(FORM_BOTTOM + 10), 10]]);
  return (
    <>
      <Scroll y={y}>
        <SubBar title="浴びたかたちで言ってみる" strong />
        <div style={{ display: "flex", flexDirection: "column", gap: 28, padding: "20px 20px 40px" }}>
          <Material title="さっき降ってきた文" />
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <p style={label}>さっきの文みたいに、自分のことを言ってみる</p>
            <div
              style={{
                position: "relative",
                minHeight: 72,
                padding: 14,
                border: `1.5px solid ${C.ink}`,
                borderRadius: 12,
                fontFamily: FONT.ko,
                fontSize: 18,
                lineHeight: 1.6,
                background: C.paper,
                ...focusRing(focused),
              }}
            >
              {attempt.slice(0, count).join("")}
              {focused ? <Caret frame={frame} color={C.ink} /> : null}
              <Press t={frame - t.field} x="30%" size={56} />
            </div>
            <p style={note}>分からないところは日本語のままで大丈夫です。</p>
            <Btn full press={frame - t.send} style={sending ? { opacity: 0.55 } : undefined}>
              {sending ? "直しています…" : "直してもらう"}
            </Btn>
          </div>
        </div>
      </Scroll>
      <BottomNav active="shower" />
    </>
  );
}

/** 一字ずつ打たれた字：`from` コマから、`text` を。 */
function typed(frame: number, from: number, text: string): string {
  const chars = [...text];
  return frame >= from ? chars.slice(0, Math.min(chars.length, Math.floor((frame - from) / (TYPE_PER * 30)) + 1)).join("") : "";
}

/** 語のシートの中の高さ（px）：ほかの文の一行、打つ欄のはじまり、シートの中で見えている高さ。どこまで送るかに使う。 */
const OTHER_ROW = 76;
const SHEET_FORM = 194 + 22 + 5 * OTHER_ROW + 14;
const SHEET_VIEW = PH * 0.88 - 40;

/**
 * 気になった語（WordSheet）：雨の頁で押した文（오늘은 일찍 자고 싶어.）の語。語は語のまとまり（助詞などの部品は点線）。
 * 予想する：오늘 を選ぶと、ほかの文が5つ（その語が光る）。見比べたら、下の欄まで送って、語（오늘）と予想（今日）を自分で打ち、
 * メモする。予想できなかった：語の並びへ戻って 일찍 を選び、語だけ打って「予想できなかった」。答え合わせのボタンが出るが、
 * 押さない。言い終わったら、シートの外を押して閉じる。シートは高さの 88% まで（はみ出たところは、シートの中で送る）。
 */
function WordSheet({ frame }: { frame: number }) {
  const g = T.guess;
  const k = T.stuck;
  if (frame < g.sheet || frame >= k.close + 10) return null;
  const up = frame < k.close ? prog(frame, g.sheet, 9) : 1 - prog(frame, k.close, 9, SOFT);
  const look = LIB.look;
  // いま選んでいる語：오늘、あとで 일찍。
  const second = frame >= k.pick + 2;
  const picked = second ? look.stuck : frame >= g.pick + 2 ? look.word : null;
  const others = second ? look.stuckOthers : look.others;
  const othersAt = second ? k.pick + 9 : g.others;
  const memoed = frame >= g.memo + 3 && !second;
  const stuck = frame >= k.press + 3;
  const answer = frame >= k.answer;
  const bottom = SHEET_FORM + 318;
  // 案内の一行が上の縁に隠れるまで（ほかの文が5つとも見える）→ 打つ欄まで → 語の並びへ戻って → また打つ欄へ → 答え合わせまで。
  const slid = glide(frame, [
    [g.slide, 145, 22],
    [g.form, bottom - SHEET_VIEW, 20],
    [k.up, 100, 16],
    [k.down, bottom - SHEET_VIEW, 16],
    [k.answer, bottom + 66 - SHEET_VIEW, 12],
  ]);
  const input: CSSProperties = { display: "flex", alignItems: "center", minHeight: 48, padding: "0 12px", border: `1.5px solid ${C.ink}`, borderRadius: 12, background: C.paper, fontSize: 17 };
  const word = second ? typed(frame, k.down + 9, look.stuck) : typed(frame, g.word, look.word);
  const guessed = second ? "" : typed(frame, g.note, look.guess);
  const typingWord = second ? frame >= k.down + 6 && !stuck : frame >= g.word - 3 && frame < g.note - 3;
  const typingGuess = !second && frame >= g.note - 3 && frame < g.memo;
  return (
    <div style={{ position: "absolute", inset: 0, zIndex: 20 }}>
      <div style={{ position: "absolute", inset: 0, background: `rgba(23,32,51,${0.32 * up})` }} />
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 0,
          height: PH * 0.88,
          overflow: "hidden",
          background: C.paper,
          borderRadius: "16px 16px 0 0",
          padding: "16px 20px 24px",
          transform: `translateY(${(1 - up) * 105}%)`,
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 14, transform: `translateY(${-slid}px)` }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexShrink: 0, height: 44 }}>
            <p style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>気になった語</p>
            <span style={{ position: "relative", width: 44, height: 44, marginRight: -10, display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
              <Icon name="close" size={20} />
            </span>
          </div>
          <p style={{ margin: 0, fontFamily: FONT.ko, fontSize: 20, fontWeight: 500, lineHeight: "32px", flexShrink: 0 }}>{look.sentence}</p>
          <p style={{ ...note, lineHeight: "22px", flexShrink: 0, whiteSpace: "nowrap", overflow: "hidden" }}>語を選ぶと、ほかの文での使われ方が見られます。見比べて、意味を予想してみてください。</p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, flexShrink: 0, height: 40 }}>
            {look.chips.map((c) => {
              const on = picked === c.base;
              return (
                <span
                  key={c.text}
                  style={{
                    position: "relative",
                    minHeight: 40,
                    padding: "0 14px",
                    border: `1px ${c.kind === "function" && !on ? "dashed" : "solid"} ${on ? C.accent : C.line2}`,
                    borderRadius: 999,
                    background: on ? C.tint : C.paper,
                    color: on ? C.accent : c.kind === "function" ? C.ink2 : C.ink,
                    fontWeight: on ? 600 : 400,
                    display: "inline-flex",
                    alignItems: "center",
                    fontFamily: FONT.ko,
                    fontSize: 16,
                  }}
                >
                  {c.text}
                  {c.base === look.word ? <Press t={frame - g.pick} size={46} /> : null}
                  {c.base === look.stuck ? <Press t={frame - k.pick} size={46} /> : null}
                </span>
              );
            })}
          </div>
          <section style={{ display: "flex", flexDirection: "column", flexShrink: 0, height: 22 + 5 * OTHER_ROW }}>
            <p style={{ ...label, lineHeight: "22px" }}>{picked ? "ほかの文" : ""}</p>
            {picked && frame >= othersAt
              ? others.map((o, i) => (
                  <div key={o.text} style={{ display: "flex", alignItems: "center", gap: 12, height: OTHER_ROW, borderBottom: `1px solid ${C.line}`, ...rise(frame, othersAt + i * 2, 6, 8) }}>
                    <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 2 }}>
                      <span style={{ fontFamily: FONT.ko, fontSize: 18, lineHeight: 1.6, whiteSpace: "nowrap" }}>
                        <Sent text={o.text} hl={o.hits.map(([start, end]) => ({ start, end, kind: "mark" as const }))} />
                      </span>
                      <span style={{ fontSize: 14, color: C.muted, whiteSpace: "nowrap" }}>{o.gloss}</span>
                    </div>
                    <PlayButton />
                  </div>
                ))
              : null}
          </section>
          <div style={{ display: "flex", flexDirection: "column", gap: 8, paddingTop: 14, borderTop: `1px solid ${C.line}`, flexShrink: 0 }}>
            <p style={label}>{picked ? `「${picked}」を自分で打ってメモ` : "自分で打ってメモ"}</p>
            {/* 打つまでは、選んだ語が薄く出ている（placeholder）。欄には、自分で打つ。 */}
            <div style={{ ...input, fontFamily: FONT.ko, ...focusRing(typingWord) }}>
              {word}
              {typingWord ? <Caret frame={frame} color={C.ink} /> : null}
              {picked && word === "" ? <span style={{ color: C.faint }}>{picked}</span> : null}
            </div>
            <p style={{ margin: 0, fontSize: 12, color: C.muted }}>どんな意味だと思う？（予想）</p>
            <div style={{ ...input, ...focusRing(typingGuess) }}>
              {guessed}
              {typingGuess ? <Caret frame={frame} color={C.ink} /> : null}
            </div>
            <p style={{ ...note, height: 44 }}>思いつかなければ「予想できなかった」でメモできます。この語の入った文が、また雨で降ってきます。</p>
            <p style={{ margin: 0, height: 22, fontSize: 14, color: C.ink2 }}>
              {stuck ? (
                <>
                  「<span style={{ fontFamily: FONT.ko }}>{look.stuck}</span>」を、予想できなかった語としてメモしました。
                </>
              ) : memoed ? (
                <>
                  「<span style={{ fontFamily: FONT.ko }}>{look.word}</span>」をメモしました。
                </>
              ) : null}
            </p>
            <div style={{ display: "flex", gap: 8 }}>
              <Btn press={second ? -99 : frame - g.memo} done={memoed} style={{ flex: 1 }}>
                {memoed ? (
                  <>
                    <Icon name="check" size={20} />
                    メモしました
                  </>
                ) : (
                  "メモする"
                )}
              </Btn>
              <Btn quiet press={frame - k.press} style={{ flex: 1, minHeight: 52 }}>
                予想できなかった
              </Btn>
            </div>
            {/* 答え合わせ：予想できなかった語にだけ出る。押すかどうかは、自分で決める（映像では押さない）。 */}
            {answer ? (
              <Btn quiet full style={{ marginTop: 6, ...rise(frame, k.answer, 6, 9), ...focusRing(frame >= k.look && frame < k.look + 40) }}>
                答え合わせする
              </Btn>
            ) : null}
          </div>
        </div>
      </div>
      {/* 閉じる：シートの外（上の暗いところ）を押す。 */}
      <Press t={frame - k.close} x="50%" y="6%" size={46} />
    </div>
  );
}

// ---- 直った（/app/s/[id]：浴びたかたちで言ってみた。電話では、直した文の下に次の雨、浴びた4文、もう一度書く） -------------

function FixScreen({ frame }: { frame: number }) {
  const t = T.fixed;
  const say = LIB.say;
  // 足しただけの直し（한국에 → 한국에서）では、消したところは無い（library.json では空の並び）。
  const removed: { start: number; end: number }[] = say.removed;
  const added: { start: number; end: number }[] = say.added;
  // 直した文に付く印（CorrectionView）：直したところ、使えたかたち（고 싶어：光る）、メモした語（오늘：点線）。
  const after: HL[] = [...added.map((r) => ({ ...r, kind: "ins" as const })), { ...say.pattern, kind: "mark" }, ...memoHits(say.corrected, MEMO)];
  const y = glide(frame, [[t.why, 50, 18]]);
  return (
    <>
      <Scroll y={y}>
        <SubBar title="浴びたかたちで言ってみた" />
        <div style={{ display: "flex", flexDirection: "column", gap: 28, padding: "20px 20px 40px" }}>
          <section style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <p style={label}>あなたの文</p>
            <p style={{ margin: 0, fontFamily: FONT.ko, fontSize: 20, lineHeight: 1.7, color: C.muted }}>
              <Sent text={say.attempt} color={C.muted} hl={removed.map((r) => ({ ...r, kind: "del" as const }))} />
            </p>
          </section>
          <section style={{ display: "flex", flexDirection: "column", gap: 8, borderTop: `1px solid ${C.line}`, paddingTop: 24 }}>
            <p style={label}>直した文</p>
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <p style={{ flex: 1, minWidth: 0, margin: 0, fontFamily: FONT.ko, fontSize: 24, fontWeight: 500, lineHeight: 1.8 }}>
                <Sent text={say.corrected} hl={after} />
              </p>
              <SolidSpeak />
            </div>
            <p style={{ margin: 0, fontSize: 14, color: C.muted }}>{say.meaning}</p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              <Btn quiet press={frame - t.copy}>
                <Icon name="copy" size={18} />
                {frame >= t.copy + 3 ? "コピーしました" : "コピー"}
              </Btn>
              <Btn quiet>
                <Icon name="bookmark" size={18} />
                語をメモ
              </Btn>
            </div>
            <Btn quiet full>
              詳しく解説
            </Btn>
          </section>
          <section style={{ display: "flex", flexDirection: "column", gap: 10, padding: 18, background: C.surface, borderRadius: 12 }}>
            <p style={label}>どこを直したか</p>
            <p style={{ margin: 0, fontSize: 15, lineHeight: 1.75 }}>{say.explanation}</p>
          </section>
          <Btn full>次の雨</Btn>
          <Material title="浴びた文" memo={MEMO} />
          <p style={{ margin: 0, minHeight: 44, display: "flex", alignItems: "center", paddingTop: 4, borderTop: `1px solid ${C.line}`, fontSize: 14, fontWeight: 500, color: C.ink2 }}>
            もう一度書く
          </p>
        </div>
      </Scroll>
      <BottomNav active="write" />
    </>
  );
}

// ---- ことばの雨（3回に1回：同じ語を含む、かたちの違う文） ------------------------------------------------------------

const WORDS = LIB.word.sentences as Rained[];

/**
 * ことばの雨。最初の画面：これから降る雨は ことばの雨、「予想できなかった語が入っています」（どの語かは言わない）。その下の
 * 自分の成長には、さっき言ってみた文で言えるようになった言い方が並んでいる（そこまで送って見せる）。浴びると、予想できなかった
 * 일찍 が、かたちの違う4つの文で降る：メモした語なので点線が付き、「メモした「일찍」が、また降ってきました。」。降り終わったら、
 * 共通しているところ（その語）が光る。
 */
function WordRainScreen({ frame }: { frame: number }) {
  const w = T.word;
  const at = [w.press + 3, startOf("word2"), startOf("word3"), startOf("word4")];
  const shown = at.filter((x) => frame >= x).length;
  const all = shown === WORDS.length;
  const revealed = frame >= w.reveal;
  // 文の並びの下に、メモした語のお知らせ（一行 22、間 20）。そのあとに、答えとボタン。
  const afterTop = listBottom(4) + 20 + 22 + 20;
  const y = glide(frame, [
    [w.start + 70, 186, 24],
    [w.press + 3, 0, 14],
    [at[3] + 4, reach(listBottom(4) + 20 + 22 + 16), 20],
    // 答えが出たら、4つの文と答えが一緒に見えるところまで（一つ目の文が上の縁に掛からないように）。
    [w.reveal + 4, Math.min(LIST_TOP + 14, reach(afterTop + 120 + 12)), 22],
  ]);
  return (
    <>
      <Scroll y={y}>
        <ShowerPage>
          {shown === 0 ? (
            <Home frame={frame} press={w.press} title="ことばの雨" detail={`ひとつのことばが、${WORDS.length}つの文で降ってきます`} stuck home={HOME.second} />
          ) : (
            <Wrap>
              <Toolbar badge="ことばの雨" />
              <ol style={{ listStyle: "none", margin: 0, padding: 0, borderTop: `1px solid ${C.line}` }}>
                {WORDS.slice(0, shown).map((s, i) => (
                  <Item key={s.key} frame={frame} s={s} at={at[i]} revealAt={w.reveal} memo={[LIB.word.base]} />
                ))}
              </ol>
              <p style={{ ...memoNote, ...rise(frame, at[0] + 8, 6, 9) }}>
                メモした「<span style={{ fontFamily: FONT.ko }}>{LIB.word.base}</span>」が、また降ってきました。
              </p>
              {all ? (
                <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  {revealed ? (
                    <section style={{ display: "flex", flexDirection: "column", gap: 6, padding: 18, background: C.surface, borderRadius: 12, ...rise(frame, w.reveal, 6, 9) }}>
                      <p style={label}>共通していたところ</p>
                      <p style={{ margin: 0, fontFamily: FONT.ko, fontSize: 19, fontWeight: 600, lineHeight: 1.5 }}>{LIB.word.base}</p>
                      <p style={{ ...note, lineHeight: 1.7 }}>文の中と訳の中で、同じ色のところが対応しています。</p>
                    </section>
                  ) : (
                    <Btn quiet full>
                      共通しているところは？
                    </Btn>
                  )}
                  <Btn full>これで言ってみる</Btn>
                </div>
              ) : null}
            </Wrap>
          )}
        </ShowerPage>
      </Scroll>
      <BottomNav active="shower" />
    </>
  );
}

// ---- 自由に添削（/app/write）：書いて、＋ でニュアンスを添えて、直してもらう -------------------------------------------

const area: CSSProperties = { position: "relative", padding: 16, border: `1.5px solid ${C.ink}`, borderRadius: 12, fontSize: 17, lineHeight: 1.6, background: C.paper };

function FreeScreen({ frame }: { frame: number }) {
  const t = T.free;
  const free = LIB.free;
  const open = frame >= t.plus + 3;
  const sending = frame >= t.send;
  const writing = frame >= t.type - 4 && frame < t.plus;
  const adding = open && frame < t.send;
  const y = glide(frame, [[t.plus + 3, 166, 16]]);
  return (
    <>
      <Scroll y={y}>
        <div style={{ display: "flex", flexDirection: "column", gap: 16, padding: "32px 20px 32px" }}>
          <p style={{ margin: 0, fontSize: 30, fontWeight: 600, letterSpacing: "-0.02em", lineHeight: 1.3 }}>自由に添削</p>
          <p style={{ margin: 0, fontSize: 15, lineHeight: 1.7, color: C.muted }}>
            言いたいことを、友だちに送るつもりで韓国語で書いてみてください。AI が直して、どこを直したか教えてくれます。直った文はコピーしてそのまま送れます。
          </p>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <p style={label}>韓国語で書いてみる</p>
            <div style={{ ...area, minHeight: 112, fontFamily: FONT.ko, ...focusRing(writing) }}>
              {typed(frame, t.type, free.attempt)}
              {writing ? <Caret frame={frame} color={C.ink} /> : null}
            </div>
            <p style={note}>分からないところは日本語のままで大丈夫です。</p>
          </div>
          {open ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 8, ...rise(frame, t.plus + 3, 8, 9) }}>
              {/* 見出しと、外す × （.optionHead：× の押せる広さは、欄を押し下げない）。 */}
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, margin: "-12px -10px -10px 0" }}>
                <p style={label}>ニュアンス</p>
                <span style={{ width: 44, height: 44, flexShrink: 0, display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
                  <Icon name="close" size={18} />
                </span>
              </div>
              <div style={{ ...area, minHeight: 80, ...focusRing(adding) }}>
                {typed(frame, t.nuance, free.nuance)}
                {adding ? <Caret frame={frame} color={C.ink} /> : null}
                {frame < t.nuance ? <span style={{ color: C.faint }}>例：軽く誘う感じ／目上の人に丁寧に</span> : null}
              </div>
              <p style={note}>こう聞こえるように直します。書いた文の言い方より、こちらを優先します。</p>
            </div>
          ) : null}
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <p style={note}>どんな感じで直してほしいか、添えることもできます。</p>
            <div style={{ display: "flex", gap: 6 }}>
              {["日本語訳", "ニュアンス"].map((name) =>
                open && name === "ニュアンス" ? null : (
                  <span key={name} style={{ position: "relative", minHeight: 40, padding: "0 14px", display: "inline-flex", alignItems: "center", gap: 6, border: `1px solid ${C.line2}`, borderRadius: 999, fontSize: 14 }}>
                    ＋ {name}
                    {name === "ニュアンス" ? <Press t={frame - t.plus} size={46} /> : null}
                  </span>
                ),
              )}
            </div>
          </div>
          <Btn full press={frame - t.send} style={sending ? { opacity: 0.55 } : undefined}>
            {sending ? "直しています…" : "直してもらう"}
          </Btn>
          <p style={note}>今日の添削 あと19回</p>
        </div>
      </Scroll>
      <BottomNav active="write" />
    </>
  );
}

/** 直った（/app/s/[id]）：あなたの文と添えたニュアンス、直した文（かしこまった 봅시다 が、軽く誘う 볼래? に）、どこを直したか。 */
function FreeFixScreen({ frame }: { frame: number }) {
  const t = T.free;
  const free = LIB.free;
  const removed: { start: number; end: number }[] = free.removed;
  const added: { start: number; end: number }[] = free.added;
  const y = glide(frame, [[t.why, 74, 18]]);
  return (
    <>
      <Scroll y={y}>
        <SubBar title="自由に添削" />
        <div style={{ display: "flex", flexDirection: "column", gap: 28, padding: "20px 20px 40px" }}>
          <section style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <p style={label}>あなたの文</p>
            <p style={{ margin: 0, fontFamily: FONT.ko, fontSize: 20, lineHeight: 1.7, color: C.muted }}>
              <Sent text={free.attempt} color={C.muted} hl={removed.map((r) => ({ ...r, kind: "del" as const }))} />
            </p>
            <p style={note}>ニュアンス：{free.nuance}</p>
          </section>
          <section style={{ display: "flex", flexDirection: "column", gap: 8, borderTop: `1px solid ${C.line}`, paddingTop: 24 }}>
            <p style={label}>直した文</p>
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <p style={{ flex: 1, minWidth: 0, margin: 0, fontFamily: FONT.ko, fontSize: 24, fontWeight: 500, lineHeight: 1.8 }}>
                <Sent text={free.corrected} hl={added.map((r) => ({ ...r, kind: "ins" as const }))} />
              </p>
              <SolidSpeak />
            </div>
            <p style={{ margin: 0, fontSize: 14, color: C.muted }}>{free.meaning}</p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              <Btn quiet>
                <Icon name="copy" size={18} />
                コピー
              </Btn>
              <Btn quiet>
                <Icon name="bookmark" size={18} />
                語をメモ
              </Btn>
            </div>
            <Btn quiet full>
              詳しく解説
            </Btn>
          </section>
          <section style={{ display: "flex", flexDirection: "column", gap: 10, padding: 18, background: C.surface, borderRadius: 12 }}>
            <p style={label}>どこを直したか</p>
            <p style={{ margin: 0, fontSize: 15, lineHeight: 1.75 }}>{free.explanation}</p>
          </section>
        </div>
      </Scroll>
      <BottomNav active="write" />
    </>
  );
}

// ---- ことばの網（/app/me：me/WordNetwork.tsx）：線をたどると、文になる ------------------------------------------------

const NET = LIB.net;
/** 網を描く箱（電話の幅から左右 20px）。点の置き場（アプリと同じ力の計算で決めたもの）を、この箱に収める。 */
const STAGE = { w: PW - 40, h: 380 };
/** 箱に収める：遠く離れた点（端の 8% ずつ）は数えずに大きさを決め、はみ出す点は縁に寄せる（網のまとまりが箱いっぱいに見える）。 */
const NET_FIT = (() => {
  const span = (vs: number[]) => {
    const sorted = [...vs].sort((a, b) => a - b);
    const cut = Math.floor(sorted.length * 0.08);
    return [sorted[cut], sorted[sorted.length - 1 - cut]];
  };
  const [x0, x1] = span(NET.nodes.map((n) => n.x));
  const [y0, y1] = span(NET.nodes.map((n) => n.y));
  const k = Math.min((STAGE.w - 90) / (x1 - x0), (STAGE.h - 90) / (y1 - y0));
  return { k, x: STAGE.w / 2 - ((x0 + x1) / 2) * k, y: STAGE.h / 2 - 8 - ((y0 + y1) / 2) * k };
})();
const within = (v: number, max: number) => Math.min(max - 18, Math.max(18, v));
const spot = (i: number) => ({ x: within(NET.nodes[i].x * NET_FIT.k + NET_FIT.x, STAGE.w), y: within(NET.nodes[i].y * NET_FIT.k + NET_FIT.y, STAGE.h - 14) });
/** はじめから名前の出ている点：よく出会うもの（アプリの NAMED_AT_FIRST と同じ考え）。 */
const NAMED = new Set([...NET.nodes.keys()].sort((a, b) => NET.nodes[b].weight - NET.nodes[a].weight).slice(0, 12));

/**
 * 自分の頁の ことばの網。網が広がり（点が、よく出会うものから順に現れ、線がつながる）、「線をたどると」で、さっき直してもらった
 * 文（오늘은 한국에서 딸기 먹고 싶어.）の点が、言う順に一つずつ光って、太い線でつながる。そのあと点（먹다）を押すと、その語を
 * 真ん中にした図（EgoView）。
 */
function NetScreen({ frame }: { frame: number }) {
  const t = T.net;
  const step = Math.round(WALK_PER * 30);
  const walked = frame >= t.walk ? NET.walk.slice(0, Math.min(NET.walk.length, Math.floor((frame - t.walk) / step) + 1)) : [];
  const walking = walked.length > 0;
  const lit = new Set(walked);
  const ego = frame >= t.ego;
  const say = LIB.say;
  // 頁の上（自分・設定）から、網がひと目で見えるところまで送る。文が進むときは、下の文の欄も見えるところまで。
  const y = glide(frame, [
    [t.start + 14, 104, 22],
    [t.walk - 8, 150, 16],
  ]);
  return (
    <>
      <Scroll y={y}>
        <div style={{ display: "flex", alignItems: "center", gap: 4, padding: "8px 12px 8px 8px", borderBottom: `1px solid ${C.line}` }}>
          <p style={{ flex: 1, margin: 0, paddingLeft: 12, fontSize: 15, fontWeight: 600 }}>自分</p>
          <span style={{ minHeight: 44, padding: "0 16px", border: `1px solid ${C.line2}`, borderRadius: 999, display: "inline-flex", alignItems: "center", gap: 8, fontSize: 13 }}>
            <Icon name="sliders" size={18} />
            設定
          </span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 10, padding: "20px 20px 40px" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: -2 }}>
            <p style={label}>ことばの網</p>
            <p style={note}>線は、一緒に言える組み合わせです。線をたどると、文になります。道が増えるほど、言えることが増えていきます。</p>
          </div>
          {/* 網の上の帯（.bar）：動かし方と、全体を見る・大きく見る。 */}
          <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "4px 12px" }}>
            <span style={{ flex: "1 1 12em", fontSize: 12, color: C.muted }}>点はつかんで動かせます。二本指で広げると、すべての語が見えます。</span>
            {["全体を見る", "大きく見る"].map((name) => (
              <span key={name} style={{ display: "inline-flex", alignItems: "center", minHeight: 36, fontSize: 13, fontWeight: 500, color: C.accent }}>
                {name}
              </span>
            ))}
          </div>
          <div style={{ position: "relative", width: STAGE.w, height: STAGE.h, borderRadius: 12, background: C.surface, overflow: "hidden" }}>
            <svg width={STAGE.w} height={STAGE.h} style={{ display: "block" }}>
              {NET.edges.map((e, k) => {
                const a = spot(e.a), b = spot(e.b);
                const shown = prog(frame, t.grow + 10 + Math.max(e.a, e.b) * 1.2, 12, SOFT);
                return (
                  <line
                    key={k}
                    x1={a.x}
                    y1={a.y}
                    x2={b.x}
                    y2={b.y}
                    stroke={e.said ? C.accent : e.fresh ? C.again : C.line2}
                    strokeWidth={e.said ? 1.8 : e.fresh ? 1.4 : 0.9}
                    strokeLinecap="round"
                    opacity={shown * (walking ? 0.1 : e.said ? 0.75 : 1)}
                  />
                );
              })}
              {/* 文が通った道：太い一本の線。 */}
              {walked.length > 1 ? (
                <polyline points={walked.map((i) => `${spot(i).x},${spot(i).y}`).join(" ")} fill="none" stroke={C.accent} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
              ) : null}
              {NET.nodes.map((n, i) => {
                const p = spot(i);
                const shown = prog(frame, t.grow + i * 1.2, 10);
                const on = lit.has(i);
                const last = walked[walked.length - 1] === i;
                const named = on || (!walking && NAMED.has(i));
                // 進んだ道の名前は、一つおきに点の上へ（隣どうしで重ならないように）。
                const above = on && walked.indexOf(i) % 2 === 1;
                return (
                  <g key={i} opacity={shown * (walking && !on ? 0.18 : 1)}>
                    <circle
                      cx={p.x}
                      cy={p.y}
                      r={n.r * (0.6 + 0.4 * shown) * (on ? 1.25 : 1)}
                      fill={n.kind === "form" ? C.accent : n.said ? C.ink : C.muted}
                      stroke={last ? C.again : "none"}
                      strokeWidth={3}
                    />
                    {named ? (
                      <text
                        x={p.x}
                        y={above ? p.y - n.r - 7 : p.y + n.r + 5}
                        textAnchor="middle"
                        dominantBaseline={above ? "auto" : "hanging"}
                        style={{ fontFamily: FONT.ko, fontSize: on ? 13 : 11, fontWeight: on ? 600 : 500, fill: on ? C.ink : C.ink2, paintOrder: "stroke", stroke: C.surface, strokeWidth: 3.5, strokeLinejoin: "round" }}
                      >
                        {n.label}
                      </text>
                    ) : null}
                  </g>
                );
              })}
            </svg>
            <Press t={frame - t.tap} x={spot(NET.ego.node).x} y={spot(NET.ego.node).y} size={46} />
            {ego ? <EgoView frame={frame} /> : null}
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 16px", fontSize: 12, color: C.muted }}>
            {(
              [
                ["かたち", <i key="f" style={{ width: 8, height: 8, borderRadius: "50%", background: C.accent }} />],
                ["ことば", <i key="w" style={{ width: 8, height: 8, borderRadius: "50%", background: C.muted }} />],
                ["浴びて知っている", <i key="h" style={{ width: 18, borderTop: `1px solid ${C.line2}` }} />],
                ["自分の文で言えた", <i key="s" style={{ width: 18, borderTop: `2px solid ${C.accent}` }} />],
                ["今日つながった", <i key="t" style={{ width: 18, borderTop: `2px solid ${C.again}` }} />],
              ] as const
            ).map(([name, key]) => (
              <span key={name} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                {key}
                {name}
              </span>
            ))}
          </div>
          {/* 網の下（.panel / .hint）：進んでいる文、押した点の出てきた文、どちらでもなければ案内の一行。 */}
          {ego ? (
            <section style={{ display: "flex", flexDirection: "column", gap: 8, padding: "14px 16px", border: `1px solid ${C.line}`, borderRadius: 12, ...rise(frame, t.ego, 8, 9) }}>
              <p style={label}>出てきた文</p>
              {NET.ego.shown.map((s) => (
                <div key={s.text} style={{ display: "flex", flexDirection: "column", gap: 2, fontSize: 16, lineHeight: 1.6 }}>
                  <span style={{ alignSelf: "flex-start", fontFamily: FONT.ko, textDecoration: "underline", textDecorationColor: C.line2, textUnderlineOffset: 4 }}>{s.text}</span>
                  <span style={{ fontSize: 13, color: C.muted }}>{s.gloss}</span>
                </div>
              ))}
            </section>
          ) : walking ? (
            <section style={{ display: "flex", flexDirection: "column", gap: 8, padding: "14px 16px", border: `1px solid ${C.line}`, borderRadius: 12, ...rise(frame, t.walk, 8, 9) }}>
              <p style={{ margin: 0, fontFamily: FONT.ko, fontSize: 22, fontWeight: 600, lineHeight: 1.4 }}>{say.corrected}</p>
              <p style={{ margin: "-4px 0 0", fontSize: 14, color: C.ink2 }}>{say.meaning}</p>
              <p style={note}>線をたどると、文になります。</p>
            </section>
          ) : (
            <p style={note}>点を押すと、そのことばと一緒に言えることばが見られます。</p>
          )}
        </div>
      </Scroll>
      <BottomNav active="me" />
    </>
  );
}

/**
 * 点を押したときの図：その語を真ん中に、前に来る言い方を左、後ろに続く言い方を右に。線の先は、実際の言い方。自分で言えたものは
 * 青い太線、浴びただけのものは細い線で、横に ＋。「まだ使っていない線が」で、その ＋ に目が行き、言い終わったら押す。
 */
function EgoView({ frame }: { frame: number }) {
  const t = T.net;
  const ego = NET.ego;
  const sides = [ego.left, ego.right];
  const BAR = 44;
  const body = STAGE.h - BAR;
  // ＋ を押すのは、左のいちばん上の細い線。
  const target = ego.left.findIndex((x) => !x.said);
  return (
    <div style={{ position: "absolute", inset: 0, background: C.surface, opacity: prog(frame, t.ego, 8, SOFT) }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, height: BAR, padding: "4px 12px 0" }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 4, flexShrink: 0, fontSize: 13, fontWeight: 500, color: C.accent }}>
          <Icon name="back" size={16} />
          網にもどる
        </span>
        <span style={{ flex: 1, fontSize: 12, lineHeight: 1.5, color: C.muted }}>左は前に、右は後ろに続く言い方です。押すとそのことばに移り、＋でまだ言っていない言い方を言ってみられます。</span>
      </div>
      <div style={{ position: "relative", height: body }}>
        <svg width={STAGE.w} height={body} viewBox="0 0 100 100" preserveAspectRatio="none" style={{ position: "absolute", inset: 0 }}>
          {sides.flatMap((side, right) =>
            side.map((x, row) => (
              <line
                key={`${right}${row}`}
                x1={right ? 64 : 36}
                y1={((row + 0.5) / side.length) * 100}
                x2={50}
                y2={50}
                stroke={x.said ? C.accent : C.line2}
                strokeWidth={x.said ? 2.5 : 1}
                vectorEffect="non-scaling-stroke"
                opacity={prog(frame, t.ego + 4 + row * 2, 8, SOFT)}
              />
            )),
          )}
        </svg>
        {sides.map((side, right) => (
          <div key={right} style={{ position: "absolute", top: 0, bottom: 0, [right ? "right" : "left"]: 0, width: "36%", display: "grid", gridTemplateRows: `repeat(${Math.max(side.length, 1)}, minmax(0, 1fr))` }}>
            {side.map((x, row) => {
              const plus = x.said ? null : (
                <span style={{ position: "relative", flexShrink: 0, width: 30, height: 30, borderRadius: "50%", border: `1px solid ${C.accent}`, background: C.paper, color: C.accent, fontSize: 16, fontWeight: 600, display: "inline-flex", alignItems: "center", justifyContent: "center", ...(!right && row === target ? focusRing(frame >= t.plus) : {}) }}>
                  ＋
                  {!right && row === target ? <Press t={frame - t.press} size={44} /> : null}
                </span>
              );
              return (
                <div key={row} style={{ display: "flex", alignItems: "center", justifyContent: right ? "flex-start" : "flex-end", gap: 4, padding: right ? "0 8px 0 4px" : "0 4px 0 8px", ...rise(frame, t.ego + 4 + row * 2, 6, 8) }}>
                  {right ? null : plus}
                  <span style={{ padding: "4px 6px", borderRadius: 8, background: C.surface, fontFamily: FONT.ko, fontSize: 15, lineHeight: 1.35, color: x.said ? C.accent : C.ink2, fontWeight: x.said ? 600 : 400, whiteSpace: "nowrap" }}>{x.phrase}</span>
                  {right ? plus : null}
                </div>
              );
            })}
          </div>
        ))}
        <div style={{ position: "absolute", left: "36%", width: "28%", top: 0, bottom: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 6 }}>
          <span style={{ padding: "8px 14px", borderRadius: 999, background: C.ink, color: C.paper, fontFamily: FONT.ko, fontSize: 19, fontWeight: 600, lineHeight: 1.3 }}>{ego.label}</span>
          {ego.meaning ? <span style={{ padding: "2px 6px", borderRadius: 6, background: C.surface, fontSize: 12.5, color: C.muted }}>{ego.meaning}</span> : null}
        </div>
      </div>
    </div>
  );
}

// ---- 3つの言葉：はじめの画面（/start）と、同じ文の雨 -----------------------------------------------------------------

const TARGETS: [Lang, string, string][] = [
  ["ko", "韓国語", "한국어"],
  ["en", "英語", "English"],
  ["zh", "中国語（ピンイン付き）", "中文"],
];

function LangsScreen({ frame }: { frame: number }) {
  const l = T.langs;
  const parts: [number, ReactNode][] = [
    [l.start, <StartScreen key="start" frame={frame} />],
    [l.ko, <OneRain key="ko" frame={frame} lang="ko" at={l.ko} />],
    [l.enRain, <OneRain key="en" frame={frame} lang="en" at={l.enRain} />],
    [l.zhRain, <OneRain key="zh" frame={frame} lang="zh" at={l.zhRain} />],
  ];
  return (
    <>
      {parts.map(([from, node], i) => {
        const to = parts[i + 1]?.[0] ?? Infinity;
        const o = (i === 0 ? 1 : prog(frame, from, 10, SOFT)) * (1 - prog(frame, to, 10, SOFT));
        return o > 0 ? (
          <div key={i} style={{ position: "absolute", inset: 0, opacity: o, background: C.paper }}>
            {node}
          </div>
        ) : null;
      })}
    </>
  );
}

/** はじめの画面：どの言葉の雨を浴びますか？ 言うのに合わせて、韓国語・英語・中国語と選んでみる。 */
function StartScreen({ frame }: { frame: number }) {
  const l = T.langs;
  const picked = frame >= l.zh ? 2 : frame >= l.en ? 1 : 0;
  // 選ぶところまで少し送る（名前は見えたまま）。
  const y = glide(frame, [[l.start + 30, 62, 22]]);
  return (
    <Scroll y={y} bottom={48}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "0 16px" }}>
        <div style={{ position: "relative", width: "100%", maxWidth: 460, padding: "56px 4px 32px" }}>
          <Rain frame={frame} />
          <div style={{ position: "relative", display: "flex", flexDirection: "column", gap: 16 }}>
            <Logo size="lg" />
            <p style={{ margin: 0, fontSize: 17, fontWeight: 500, lineHeight: 1.7 }}>例文の雨を浴びて、使える言葉へ。</p>
          </div>
        </div>
        <div style={{ width: "100%", maxWidth: 460, display: "flex", flexDirection: "column", gap: 20, padding: "0 4px" }}>
          <p style={{ margin: 0, fontSize: 22, fontWeight: 600, letterSpacing: "-0.01em" }}>どの言葉の雨を浴びますか？</p>
          <p style={{ margin: 0, fontSize: 15, lineHeight: 1.85, color: C.ink2 }}>
            同じかたちの短い文が、音声付きで雨のように降ってきます。共通しているところに自分で気づいたら、自分でも言ってみて、AI に直してもらう。知らない語は自分で打ってメモ。忘れても、また降ってきます。
          </p>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {TARGETS.map(([lang, name, native], i) => {
              const on = i === picked;
              return (
                <span
                  key={lang}
                  style={{
                    position: "relative",
                    display: "flex",
                    alignItems: "baseline",
                    justifyContent: "space-between",
                    gap: 12,
                    minHeight: 60,
                    padding: on ? "15.5px 17.5px" : "16px 18px",
                    border: on ? `1.5px solid ${C.accent}` : `1px solid ${C.line2}`,
                    borderRadius: 12,
                    background: on ? C.tint : C.paper,
                  }}
                >
                  <span style={{ fontSize: 17, color: on ? C.accent : C.ink, fontWeight: on ? 600 : 400 }}>{name}</span>
                  <span style={{ fontFamily: fontOf(lang), fontSize: 15, color: C.muted }}>{native}</span>
                  <Press t={frame - (i === 1 ? l.en : i === 2 ? l.zh : -99)} x="20%" size={50} />
                </span>
              );
            })}
          </div>
          <Btn full>はじめる</Btn>
          <p style={{ ...note, lineHeight: 1.7 }}>いまは日本語を話す人向けです。韓国語・英語・中国語を話す人向けは準備中です。</p>
        </div>
      </div>
    </Scroll>
  );
}

/** その言葉の雨の、最初の一文が降ってきたところ。 */
function OneRain({ frame, lang, at }: { frame: number; lang: Lang; at: number }) {
  const s = LIB.karaoke[lang as "ko" | "en" | "zh"] as Rained;
  const name = TARGETS.find((x) => x[0] === lang)![2];
  return (
    <>
      <Scroll y={0}>
        <ShowerPage target={name} targetLang={lang}>
          <Wrap>
            <Toolbar badge="はじめてのかたち" />
            <ol style={{ listStyle: "none", margin: 0, padding: 0, borderTop: `1px solid ${C.line}` }}>
              <Item frame={frame} s={s} at={at + 3} />
            </ol>
          </Wrap>
        </ShowerPage>
      </Scroll>
      <BottomNav active="shower" />
    </>
  );
}
