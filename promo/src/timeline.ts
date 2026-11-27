// いつ何が起きるか（秒で決めて、コマにする）。ナレーションの長さはクリップの長さ（src/voice.json：scripts/voice.mjs が
// 書く）から、例文の声は src/clips.json（scripts/assets.mjs）から。声が言い終わってから、次のできごとへ進む。例文の声は、
// ナレーションと重ならない所で鳴らす。ナレーションの中の言葉に合わせるところ（「答え合わせは」で押す、など）は、
// クリップの中のおよその位置（秒）で決めてある：声を作り直したら、ここも確かめる。
//
// 伝えたいこと：正解を選んで進めるものではなく、自分で使う力を育てるもの。「正解は選べるのに、自分の言葉では言えない」から
// 入り、アプリの画面で一人の流れを見せる：浴びる → 自分で気づく → 知らない語は自分で予想する（予想できなければ、そのまま残す）
// → 言ってみて直してもらう → 予想できなかった語が ことばの雨 でまた降る → 本当に送りたい一言は 自由に添削（ニュアンスも）
// → ことばの網：線をたどると文になる。締めは「クリアは、ありません。あるのは、言えることが、増えていくこと。」
import { f } from "./anim";
import CLIPS from "./clips.json";
import LIB from "./library.json";
import VOICE from "./voice.json";

type VoiceId = keyof typeof VOICE;
export type ClipId = keyof typeof CLIPS;
/** クリップの末尾の余白（声が消えてから残した 250ms と、足した 120ms）。次の声やできごとは、ここに重ねてよい。 */
const TAIL = 0.37;
const said = (id: VoiceId) => VOICE[id] - TAIL;
/** ナレーションを置いた時（秒）。 */
const cues: { id: VoiceId; at: number }[] = [];
const say = (id: VoiceId, at: number) => {
  cues.push({ id, at });
  return at + said(id);
};
/** 例文の声（アプリの置き場のもの）を鳴らす時。 */
const clips: { id: ClipId; at: number }[] = [];
const play = (id: ClipId, at: number) => {
  clips.push({ id, at });
  return at + CLIPS[id];
};
/** 雨の文と文のあいだ（ShowerPlayer の GAP_MS）。 */
const GAP = 0.7;
/** 例の文が欄に一字ずつ入る速さ（使い方の SayStep：85ms）。 */
export const TYPE_PER = 0.085;
/** 文が網の中を一つずつ進む速さ（WordNetwork の WALK_STEP_MS）。 */
export const WALK_PER = 0.48;
const typing = (text: string) => [...text].length * TYPE_PER;

function make() {
  // A. 問い：正解は選べる。レッスンも進んでいる（ゲームのような4択が三つ、正解して進み、「レッスン クリア！」）。なのに、
  //    自分の言葉では言えない（色が消えて、白紙の欄）。
  //    足りなかったのは：似た文が降ってきて、共通しているところが光る。
  const hook = { start: 0, q1: 0, q2: 0, q3: 0, clear: 0, blank: 0, out: 0, s1: 0, s2: 0, s3: 0, mark: 0, end: 0 };
  const v31 = 0.5;
  hook.q1 = v31 + 0.9;
  hook.q2 = v31 + 2.1;
  hook.q3 = v31 + 3.2;
  // 「進んでいる」のあたりで、レッスン クリア！
  hook.clear = hook.q3 + 0.45;
  // 「なのに」で、白紙の欄。
  hook.blank = v31 + 4.9;
  hook.out = say("V31", v31) + 0.5;
  hook.s1 = hook.out + 0.25;
  hook.s2 = hook.s1 + 0.45;
  hook.s3 = hook.s2 + 0.45;
  const v32 = hook.s1 + 0.2;
  // 「自分で気づいて」で光る。
  hook.mark = v32 + 4.3;
  hook.end = say("V32", v32) + 0.55;

  // B. ことのあめ。一行は「ことのはは」のところで。
  const title = { start: hook.end, icon: hook.end + 0.3, word: hook.end + 0.7, lead: 0, end: 0 };
  const v03 = title.word - 0.05;
  title.lead = v03 + 2.0;
  title.end = say("V03", v03) + 0.45;

  // C1. 浴びる：最初の画面（これから降る雨、その下に自分の成長）。少しして、いちばん下の雨の種類まで送る（look）。説明はない。
  //     浴びるを押すと、4つの文が一つずつ、その声で降る。
  const rain = { start: title.end - 0.2, cap: 0, look: 0, press: 0, s1: 0, s2: 0, s3: 0, s4: 0, end: 0 };
  rain.cap = rain.start + 0.4;
  rain.look = rain.start + 2.6;
  rain.press = say("V33", rain.start + 0.5) + 0.2;
  rain.s1 = rain.press + 0.3;
  rain.s2 = play("rain1", rain.s1) + GAP;
  rain.s3 = play("rain2", rain.s2) + GAP;
  rain.s4 = play("rain3", rain.s3) + GAP;
  rain.end = play("rain4", rain.s4) + 0.5;

  // C2. 気づく：見比べて、「答え合わせは」で「共通しているところは？」を押すと、文と訳の同じところが光る。
  const notice = { start: rain.end, cap: 0, press: 0, reveal: 0, end: 0 };
  notice.cap = notice.start + 0.4;
  const v05 = notice.start + 0.5;
  notice.press = v05 + 5.2;
  notice.reveal = notice.press + 0.15;
  notice.end = Math.max(say("V05", v05), notice.reveal + 2.6) + 0.35;

  // C3. 予想する：雨の三文目（오늘은 일찍 자고 싶어.）を「文を押して」で押すと語のシート、「単語を選ぶと」で 오늘 を選ぶと、ほかの
  //     文が5つ。「見比べて」で、左に並べた訳の同じところが光る。語（오늘）と予想（今日）を自分で打って、メモする。
  const guess = { start: notice.end, cap: 0, tap: 0, sheet: 0, pick: 0, others: 0, slide: 0, predict: 0, compare: 0, form: 0, word: 0, worded: 0, note: 0, noted: 0, memo: 0, end: 0 };
  guess.cap = guess.start + 0.4;
  const v34 = guess.start + 0.5;
  guess.tap = v34 + 4.3;
  guess.sheet = guess.tap + 0.15;
  guess.pick = v34 + 5.7;
  guess.others = guess.pick + 0.3;
  guess.slide = guess.others + 0.6;
  const v35 = say("V34", v34) + 0.3;
  guess.predict = v35 - 0.1;
  guess.compare = v35 + 0.05;
  // 言い終わったら、打つ欄まで送って、語と予想を打つ。
  guess.form = say("V35", v35) + 0.5;
  guess.word = guess.form + 0.7;
  guess.worded = guess.word + typing(LIB.look.word);
  guess.note = guess.worded + 0.45;
  guess.noted = guess.note + typing(LIB.look.guess) + 0.25;
  guess.memo = guess.noted + 0.35;
  guess.end = guess.memo + 1.1;

  // C4. 予想できなかった：語の並びへ戻って 일찍 を選び、「残していい」で「予想できなかった」。答え合わせのボタンが出るが、押さない
  //     （「答えを見るかどうかは」で、そのボタンに目が行く）。言い終わったら閉じる。
  const stuck = { start: guess.end, cap: 0, up: 0, pick: 0, down: 0, press: 0, answer: 0, look: 0, close: 0, end: 0 };
  stuck.cap = stuck.start + 0.3;
  const v36 = stuck.start + 0.5;
  stuck.up = stuck.start + 0.1;
  stuck.pick = v36 + 0.9;
  stuck.down = stuck.pick + 0.5;
  stuck.press = v36 + 2.9;
  stuck.answer = stuck.press + 0.35;
  stuck.look = v36 + 4.3;
  stuck.close = say("V36", v36) + 0.3;
  stuck.end = stuck.close + 0.5;

  // C5. 言ってみる：「これで言ってみる」で、言ってみるの頁へ。さっきの4文が並び、その下の欄まで送って（4文とも見えたまま）、
  //     欄を押して、そこから組んだ文（今日は韓国でいちご食べたい）を打ち、直してもらう。
  const tri = { start: stuck.end, cap: 0, press: 0, open: 0, field: 0, type: 0, typed: 0, send: 0, end: 0 };
  tri.cap = tri.start + 0.4;
  tri.press = tri.start + 0.9;
  tri.open = tri.press + 0.15;
  const v06 = say("V06", tri.start + 0.5);
  tri.type = tri.open + 1.15;
  tri.field = tri.type - 0.1;
  tri.typed = tri.type + typing(LIB.say.attempt);
  tri.send = Math.max(tri.typed + 0.4, v06 + 0.15);
  // 「直しています…」のあいだ（使い方と同じ 1.1 秒）。
  tri.end = tri.send + 1.1;

  // C6. 直った：あなたの文と直した文（에 に 서 を足した）。「どこを」で、どこを直したか。言い終わったら、コピー。
  const fixed = { start: tri.end, cap: 0, why: 0, copy: 0, end: 0 };
  fixed.cap = fixed.start + 0.4;
  const v24 = fixed.start + 0.5;
  fixed.why = v24 + 1.7;
  fixed.copy = say("V24", v24) + 0.25;
  fixed.end = fixed.copy + 1.0;

  // C7. ことばの雨：最初の画面に「予想できなかった語が入っています」。少しして、さっき言えるようになった言い方のところまで送る。
  //     浴びるを押すと、予想できなかった 일찍 が、かたちの違う4つの文で降る。降り終わったら「浴びているうちに」で、共通している
  //     ところ（일찍 と、訳の中の同じところ）が光る。
  const word = { start: fixed.end, cap: 0, press: 0, s1: 0, s2: 0, s3: 0, s4: 0, said: 0, reveal: 0, end: 0 };
  word.cap = word.start + 0.4;
  word.press = say("V37", word.start + 0.5) + 0.2;
  word.s1 = word.press + 0.3;
  word.s2 = play("word1", word.s1) + GAP;
  word.s3 = play("word2", word.s2) + GAP;
  word.s4 = play("word3", word.s3) + GAP;
  word.said = play("word4", word.s4) + 0.4;
  word.reveal = word.said + 0.9;
  word.end = say("V42", word.said) + 1.3;

  // C8. 自由に添削：送りたい一言を書き、「どんな感じで」で ＋ニュアンス を押して添える。直してもらうと、その感じに直る。
  const free = { start: word.end, cap: 0, type: 0, typed: 0, plus: 0, nuance: 0, nuanced: 0, send: 0, fixed: 0, why: 0, end: 0 };
  free.cap = free.start + 0.4;
  const v38 = free.start + 0.5;
  free.type = free.start + 1.0;
  free.typed = free.type + typing(LIB.free.attempt);
  free.plus = v38 + 4.2;
  free.nuance = free.plus + 0.5;
  free.nuanced = free.nuance + typing(LIB.free.nuance);
  free.send = Math.max(say("V38", v38), free.nuanced) + 0.3;
  free.fixed = free.send + 1.1;
  free.why = free.fixed + 1.2;
  free.end = free.fixed + 3.4;

  // C9. ことばの網：自分の頁。網が広がり、「線をたどると」で、さっき直してもらった文が、言う順に一つずつ光って進む。
  //     「まだ使っていない線が」で点（먹다）を押すと、その語を真ん中にした図。細い線の横の ＋ に目が行き、押す。
  const net = { start: free.end, cap: 0, grow: 0, walk: 0, walked: 0, cap2: 0, tap: 0, ego: 0, plus: 0, press: 0, end: 0 };
  net.cap = net.start + 0.4;
  net.grow = net.start + 0.5;
  const v39 = net.start + 0.7;
  net.walk = v39 + 3.7;
  net.walked = net.walk + LIB.net.walk.length * WALK_PER;
  const v40 = Math.max(say("V39", v39), net.walked) + 0.6;
  net.cap2 = v40 - 0.1;
  net.tap = v40 + 0.1;
  net.ego = net.tap + 0.15;
  net.plus = v40 + 1.7;
  net.press = say("V40", v40) + 0.35;
  net.end = net.press + 0.6;

  // C10. 締め（全面）：はじめの白紙の欄に戻る。今度は、文が打たれていく。
  const close = { start: net.end, type: 0, typed: 0, line: 0, end: 0 };
  const v41 = close.start + 0.6;
  close.type = close.start + 0.5;
  close.typed = close.type + typing(LIB.say.corrected);
  // 「あるのは」で、二行目。
  close.line = v41 + 2.3;
  close.end = Math.max(say("V41", v41), close.typed) + 0.9;

  // C11. 韓国語・英語・中国語：はじめの画面で選べる3つ（言うのに合わせて選ぶ）。同じ文が、それぞれの声で。
  const langs = { start: close.end, cap: 0, en: 0, zh: 0, ko: 0, enRain: 0, zhRain: 0, end: 0 };
  langs.cap = langs.start + 0.4;
  const v10 = langs.start + 0.5;
  langs.en = v10 + 1.39;
  langs.zh = v10 + 2.32;
  langs.ko = say("V10", v10) + 0.45;
  langs.enRain = play("karaoke-ko", langs.ko + 0.2) + 0.65;
  langs.zhRain = play("karaoke-en", langs.enRain + 0.2) + 0.65;
  langs.end = play("karaoke-zh", langs.zhRain + 0.2) + 0.7;

  // D. 終わり：名前と、「今日の雨を、少し浴びてみる。」（言うところで）、はじめ方。
  const end = { start: langs.end, icon: langs.end + 0.3, word: langs.end + 0.7, lead: 0, rest: 0, end: 0 };
  const v12 = end.word + 0.05;
  end.lead = v12 + 2.05;
  end.rest = end.lead + 0.6;
  end.end = Math.max(end.start + 6, say("V12", v12) + 1.6);

  return { hook, title, rain, notice, guess, stuck, tri, fixed, word, free, net, close, langs, end };
}

const S = make();
const frames = <T extends Record<string, number>>(o: T) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, f(v)])) as { [K in keyof T]: number };

export const T = {
  hook: frames(S.hook),
  title: frames(S.title),
  rain: frames(S.rain),
  notice: frames(S.notice),
  guess: frames(S.guess),
  stuck: frames(S.stuck),
  tri: frames(S.tri),
  fixed: frames(S.fixed),
  word: frames(S.word),
  free: frames(S.free),
  net: frames(S.net),
  close: frames(S.close),
  langs: frames(S.langs),
  end: frames(S.end),
};

export const TOTAL = f(S.end.end);

/** ナレーション：クリップと、鳴らしはじめるコマ・声が消えるコマ（音楽はこの間だけ下がる）。 */
export const VOICE_AT = cues.map((c) => ({ id: c.id, from: f(c.at), until: f(c.at + said(c.id)) }));

/** 例文の声：どの声を、どのコマから。 */
export const CLIP_AT = clips.map((c) => ({ id: c.id, from: f(c.at), until: f(c.at + CLIPS[c.id]) }));

/** `id` の声が `frame` に鳴っていれば、鳴りはじめてからのコマ（なければ -1）。 */
export function sounding(frame: number, id: ClipId): number {
  for (const c of CLIP_AT) if (c.id === id && frame >= c.from && frame < c.until) return frame - c.from;
  return -1;
}

/** `id` の声が鳴りはじめるコマ（雨の文は、このとき降ってくる）。 */
export function startOf(id: ClipId): number {
  return CLIP_AT.find((c) => c.id === id)?.from ?? Infinity;
}

/** 音楽の区切り（秒）。scripts/music.py に渡す。 */
export const MUSIC_MARKS = { title: S.title.start, story: S.rain.start, later: S.word.start, end: S.end.start, total: S.end.end };
