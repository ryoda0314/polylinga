// 映像に要るものを public/ と src/ に集める。どれもアプリそのものから：
//   - アプリのアイコン（../public/icons/icon-512.png）
//   - 例文：アプリと同じライブラリ（pl_sentences・pl_sentence_patterns・pl_functions）を、公開の鍵（anon）で読むだけ。
//     公開済みの文は誰でも読める（RLS：status = 'approved'）。書き込みはしない。→ src/library.json
//   - 例文の声：アプリの公開の置き場（pl-audio、名前は文の sha256：../src/lib/audio.ts）からそのまま。大きさだけ
//     ナレーションにそろえて（山は -1 dBFS まで）WAV に → public/app/<key>.wav、長さは src/clips.json
//   - 語を押したときのシート：語のまとまり（pl_sentence_parts）と、その語の元の形で探した「ほかの文」（アプリの
//     WordSheet・../src/lib/shower.ts の sentencesWith と同じ）
//   - ことばの雨：同じ語（元の形）を含む、かたちの違う文。自由に添削の例（下の FREE）
//   - ことばの網：浴びた文と言った文から、アプリと同じ組み立て（../src/lib/network-core.ts の buildNetwork・simulate）で
//   - 浴びるの最初の画面の、自分の成長のところ：その時までの網から、アプリと同じ計算（nearlySaid・oftenHeard・latelySaid）で
//   - 言ってみるの例：予測した語で言ってみた文と、それにアプリの添削が返したもの（下の SAY）。直したところはアプリの diff
//     （../src/lib/diff.ts）で
//   - 字（IBM Plex Sans JP・IBM Plex Sans KR・Noto Sans SC・しっぽり明朝）。映像に出てくる字だけに切る（Python の fontTools）
//   node scripts/assets.mjs        (npm run assets)
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { diffRanges } from "../../src/lib/diff.ts";
import { buildNetwork, latelySaid, lineHref, nearlySaid, oftenHeard, seedNodes, simulate } from "../../src/lib/network-core.ts";

const APP = "..";
const WHOLE = "node_modules/.cache/fonts";
const RAW = "node_modules/.cache/audio";
for (const d of ["public/app", "public/fonts", WHOLE, RAW]) mkdirSync(d, { recursive: true });
copyFileSync(`${APP}/public/icons/icon-512.png`, "public/app/icon.png");

// ---- 例文（使い方の韓国語の雨と同じ：〜したい） -------------------------------------------------------------------

/** 使い方（../src/lib/tutorial.ts の PICKS.ko）の雨。 */
const RAIN = ["한국에 가고 싶어.", "딸기 먹고 싶어.", "오늘은 일찍 자고 싶어.", "아이스커피 마시고 싶어."];
// アプリの例と同じであることを確かめる（アプリの方が変わったら、ここも合わせる）。
const tutorialSource = readFileSync(`${APP}/src/lib/tutorial.ts`, "utf8");
for (const s of RAIN) {
  if (!tutorialSource.includes(s)) throw new Error(`使い方の例に無い：${s}`);
}
const FUNCTION = "want";
const PATTERN = "ko-go-sipeo";
/** 3つの言葉で見せる文（いちごが食べたい）。 */
const KARAOKE = "딸기 먹고 싶어.";
/**
 * 予想する：雨の三文目（오늘은 일찍 자고 싶어.）を押して、語を選ぶ（アプリの WordSheet）。語は語のまとまり（pl_sentence_parts：
 * 오늘｜은｜일찍｜자고｜싶어）で、ほかの文はその語の元の形で探す（sentencesWith と同じ）。오늘 は見比べて予想を書く。
 * 일찍 は「予想できなかった」で残す：その語が、あとで ことばの雨 に降る。
 */
const LOOK = { sentence: RAIN[2], word: "오늘", guess: "今日", stuck: "일찍" };
/** ことばの雨：予想できなかった 일찍 を含む、かたちの違う文（まだ出会っていないもの。寝る・〜しない・〜しよう）。 */
const WORD = { base: LOOK.stuck, sentences: ["매일 일찍 자.", "내일은 일찍 안 일어나", "일찍 출발하자.", "일요일에 일찍 자."] };
/**
 * 自由に添削の例：かしこまった言い方で書いた文に、ニュアンス（友だちを軽く誘う感じで）を添える。直した文・訳・どこを直したかは、
 * アプリの添削（../src/lib/ai.ts の correctSentence を、correctFreely と同じく intent なし・ニュアンスつきで）がこの文に返した
 * もの（2026-11-13、gpt-6.1-sol。2回とも 볼래? に直した）。pieces は、その添削が返した語のまとまり（元の形）。
 */
const FREE = {
  attempt: "주말에 같이 영화 봅시다.",
  nuance: "友だちを軽く誘う感じで",
  corrected: "주말에 같이 영화 볼래?",
  meaning: "週末、一緒に映画見ない？",
  explanation: "「봅시다」は少しかしこまった「〜しましょう」なので、友だちを軽く誘う「볼래?（見る？）」にしました。「보다」は語幹にパッチムがないので「-ㄹ래?」を付けます。",
  pieces: [
    ["주말", "주말", "word"],
    ["에", "에", "function"],
    ["같이", "같이", "word"],
    ["영화", "영화", "word"],
    ["볼래", "보다", "word"],
  ],
};
/**
 * ことばの網に使う、前の日までに浴びたことにする文のかたち（はじめのほうのかたち）と、それぞれ何文か。映像の雨のかたち（〜したい）は
 * 入れない：映像の学習者には、今日がはじめてのかたち。
 */
const NET = { patterns: ["ko-eat", "ko-drink", "ko-go", "ko-watch", "ko-meet", "ko-sleep", "ko-not-do", "ko-ja"], each: 7, words: ["같이"], nodes: 44 };
if (NET.patterns.includes(PATTERN)) throw new Error(`${PATTERN} は映像の雨のかたち（はじめてのかたち）：前に浴びたことにしない`);
/** アプリが網を組むときの数（../src/lib/network.ts）と、浴びるの最初の画面の数（../src/lib/home.ts）。アプリと同じにする。 */
const appNumber = (file, name) => {
  const m = readFileSync(`${APP}/src/lib/${file}`, "utf8").match(new RegExp(`const ${name} = (\\d+);`));
  if (!m) throw new Error(`${file} に ${name} が無い`);
  return Number(m[1]);
};
const APP_NET = { maxNodes: appNumber("network.ts", "MAX_NODES"), keepSaid: appNumber("network.ts", "KEEP_SAID") };
const HOME = { latelyDays: appNumber("home.ts", "LATELY_DAYS"), earlySentences: appNumber("home.ts", "EARLY_SENTENCES") };
/**
 * 言ってみるの例：予測した 오늘은 に、一文目の 한국에（韓国に）と二文目（딸기 먹고 싶어）をつないで「今日は韓国でいちご
 * 食べたい」と言ってみた文。「で」だけは、どの雨の文にも無い。直した文・訳・どこを直したかは、アプリの添削
 * （../src/lib/ai.ts の correctSentence を、tryPattern と同じく intent なし・練習中のかたち V + 고 싶어 で）がこの文に
 * 返したもの（2026-11-01、gpt-6.1-sol。4回とも 한국에서 に直し、説明もほぼ同じ）、詳しく解説の語は explainSentence が
 * 返したもの。映像では AI を呼ばない（使い方と同じ）。parts：[語, ここでの意味, 訳の中の対応するところ]。
 * pieces：語のまとまり（元の形）。ことばの網で、この文が通る道になる。
 */
const SAY = {
  attempt: "오늘은 한국에 딸기 먹고 싶어.",
  corrected: "오늘은 한국에서 딸기 먹고 싶어.",
  meaning: "今日は韓国でいちごを食べたい。",
  explanation: "「한국에」を「한국에서」に直しました。「食べる」などの動作をする場所には「에서」を使います。「먹고 싶어」で「食べたい」は正しく言えています。",
  parts: [
    ["오늘은", "今日は", "今日は"],
    ["한국에서", "韓国で", "韓国で"],
    ["딸기", "いちご", "いちごを"],
    ["먹고 싶어", "食べたい", "食べたい"],
  ],
  pieces: [
    ["오늘", "오늘", "word"],
    ["은", "은", "function"],
    ["한국", "한국", "word"],
    ["에서", "에서", "function"],
    ["딸기", "딸기", "word"],
    ["먹고", "먹다", "word"],
    ["싶어", "싶다", "function"],
  ],
};
// 言ってみる文は、雨の文だけで組めている：三文目で予測した語、一文目の 한국에、二文目。
if (SAY.attempt !== `${RAIN[2].split(" ")[0]} ${RAIN[0].split(" ")[0]} ${RAIN[1]}`) throw new Error(`言ってみるの例が雨の文から組めていない：${SAY.attempt}`);

function readEnv(path) {
  const env = {};
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
    if (m) env[m[1]] = m[2].trim().replace(/^["']|["']$/g, "");
  }
  return env;
}
const env = readEnv(`${APP}/.env.local`);
const BASE = env.NEXT_PUBLIC_SUPABASE_URL;
const ANON = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
if (!BASE || !ANON) throw new Error("../.env.local に NEXT_PUBLIC_SUPABASE_URL と NEXT_PUBLIC_SUPABASE_ANON_KEY が要る");
const read = async (path) => {
  const res = await fetch(`${BASE}/rest/v1/${path}`, { headers: { apikey: ANON, Authorization: `Bearer ${ANON}` } });
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  return res.json();
};
const list = (xs) => encodeURIComponent(`(${xs.map((x) => `"${x}"`).join(",")})`);

const wanted = [...new Set([...RAIN, KARAOKE])];
const rows = await read(`pl_sentences?select=id,ja,en,ko,zh,zh_pinyin&ko=in.${list(wanted)}`);
const byKo = new Map(rows.map((r) => [r.ko, r]));
for (const k of wanted) if (!byKo.has(k)) throw new Error(`ライブラリに無い（公開されていない）：${k}`);
const marks = await read(`pl_sentence_patterns?select=sentence_id,pattern_id,lang,start_index,end_index&sentence_id=in.(${rows.map((r) => r.id).join(",")})`);
for (const k of wanted) {
  if (!marks.some((m) => m.sentence_id === byKo.get(k).id && m.pattern_id === PATTERN)) throw new Error(`${PATTERN} の文ではない：${k}`);
}
const [fn] = await read(`pl_functions?select=id,label&id=eq.${FUNCTION}`);
// 光るところは、その働きの、その言葉のかたちのものだけ（一つの文に、ほかの働きの印が付いていることもある）。
const patternOf = Object.fromEntries((await read(`pl_patterns?select=id,lang&function_id=eq.${FUNCTION}`)).map((p) => [p.lang, p.id]));
const markOf = (id, lang) => {
  const m = marks.find((x) => x.sentence_id === id && x.lang === lang && x.pattern_id === patternOf[lang]);
  return m ? [m.start_index, m.end_index] : null;
};

// ---- 例文の声 -------------------------------------------------------------------------------------------------------

/** アプリの置き場の声の名前（../src/lib/audio.ts の audioPath と同じ）。 */
const hashOf = (text) => createHash("sha256").update(text, "utf8").digest("hex");
const audioUrl = (text, lang) => `${BASE}/storage/v1/object/public/pl-audio/Kore/${lang}/${hashOf(text)}.wav`;
/**
 * 例文の声の大きさをナレーションにそろえる：声のある所の RMS を -15.5 dBFS（ナレーションの中ほど）に。ただし山は -1 dBFS を
 * 越えさせない（置き場の声には、もう 0 dBFS に届いているものがある：一律に上げると割れる）。
 */
const LEVEL = -15.5;
const CEILING = -1;
/** WAV（16bit・モノ）を読む：かたまりを順に見て fmt と data を探す。 */
function readWav(file) {
  const wav = readFileSync(file);
  let at = 12;
  let rate = 0;
  let bits = 0;
  let channels = 0;
  while (at + 8 <= wav.length) {
    const id = wav.toString("ascii", at, at + 4);
    const size = wav.readUInt32LE(at + 4);
    if (id === "fmt ") {
      channels = wav.readUInt16LE(at + 10);
      rate = wav.readUInt32LE(at + 12);
      bits = wav.readUInt16LE(at + 22);
    }
    if (id === "data") {
      if (bits !== 16 || channels !== 1) throw new Error(`${file}：16bit・モノではない（${bits}bit・${channels}ch）`);
      const pcm = new Int16Array(size / 2);
      for (let i = 0; i < pcm.length; i++) pcm[i] = wav.readInt16LE(at + 8 + i * 2);
      return { rate, pcm };
    }
    at += 8 + size + (size % 2);
  }
  throw new Error(`${file}：data が無い`);
}
function writeWav(file, rate, pcm) {
  const out = Buffer.alloc(44 + pcm.length * 2);
  out.write("RIFF", 0);
  out.writeUInt32LE(36 + pcm.length * 2, 4);
  out.write("WAVEfmt ", 8);
  out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20);
  out.writeUInt16LE(1, 22);
  out.writeUInt32LE(rate, 24);
  out.writeUInt32LE(rate * 2, 28);
  out.writeUInt16LE(2, 32);
  out.writeUInt16LE(16, 34);
  out.write("data", 36);
  out.writeUInt32LE(pcm.length * 2, 40);
  for (let i = 0; i < pcm.length; i++) out.writeInt16LE(pcm[i], 44 + i * 2);
  writeFileSync(file, out);
}
const dB = (x) => 20 * Math.log10(Math.max(x, 1e-9));
/** 声のある所（50ms ごとの RMS が -40 dBFS より上）の RMS と、山（dBFS）。 */
function levels(pcm, rate) {
  const hop = Math.round(rate * 0.05);
  let sum = 0;
  let n = 0;
  let peak = 0;
  for (let i = 0; i + hop <= pcm.length; i += hop) {
    let s = 0;
    for (let j = i; j < i + hop; j++) s += (pcm[j] / 32768) ** 2;
    if (dB(Math.sqrt(s / hop)) > -40) {
      sum += s;
      n += hop;
    }
  }
  for (const v of pcm) peak = Math.max(peak, Math.abs(v) / 32768);
  return { rms: dB(Math.sqrt(sum / Math.max(n, 1))), peak: dB(peak) };
}
function level(from, to) {
  const { rate, pcm } = readWav(from);
  const { rms, peak } = levels(pcm, rate);
  const gain = Math.min(LEVEL - rms, CEILING - peak);
  const k = 10 ** (gain / 20);
  writeWav(to, rate, pcm.map((v) => Math.max(-32768, Math.min(32767, Math.round(v * k)))));
  return Math.round((pcm.length / rate) * 1000) / 1000;
}
const clips = {};
async function voice(key, text, lang) {
  // 取ってきた声は、文ごとに（同じ名前の key が別の文になっても取り違えない）。
  const raw = `${RAW}/${lang}-${hashOf(text)}.wav`;
  if (!existsSync(raw)) {
    const res = await fetch(audioUrl(text, lang));
    if (!res.ok) throw new Error(`${text} の声が置き場に無い（${res.status}）`);
    writeFileSync(raw, Buffer.from(await res.arrayBuffer()));
  }
  clips[key] = level(raw, `public/app/${key}.wav`);
  return `app/${key}.wav`;
}

/** 一文：文・訳・光るところ（文と訳）・中国語ならピンイン（字ごと）・声。 */
async function sentence(key, ko, lang = "ko") {
  const r = byKo.get(ko);
  const text = r[lang];
  const pinyin = lang === "zh" && r.zh_pinyin ? readingOf(text, r.zh_pinyin) : null;
  return { key, lang, text, gloss: r.ja, mark: markOf(r.id, lang), glossMark: markOf(r.id, "ja"), reading: pinyin, audio: await voice(key, text, lang) };
}
/** 確かめたピンインを漢字に一つずつ（アプリの readingFor と同じ考え）。 */
function readingOf(text, pinyin) {
  const syl = pinyin.trim().split(/\s+/);
  let k = 0;
  return [...text].map((ch) => (/\p{Script=Han}/u.test(ch) ? (syl[k++] ?? "") : ""));
}

/** 語のまとまり（pl_sentence_parts）：文ごとに、順に。 */
async function partsOf(ids) {
  const out = new Map();
  if (ids.length === 0) return out;
  const found = await read(`pl_sentence_parts?select=sentence_id,idx,start_index,end_index,base,kind,meaning,gloss&lang=eq.ko&sentence_id=in.(${ids.join(",")})&order=idx&limit=5000`);
  for (const p of found) out.set(p.sentence_id, [...(out.get(p.sentence_id) ?? []), p]);
  return out;
}

/** その語（元の形）を含む公開済みの文（sentencesWith と同じ：語のまとまりから探す）。押した文は除く。 */
async function withBase(base, exceptId) {
  const found = await read(`pl_sentence_parts?select=sentence_id,start_index,end_index,gloss,pl_sentences!inner(ko,ja)&lang=eq.ko&base=eq.${encodeURIComponent(base)}&limit=40`);
  return found.filter((p) => p.sentence_id !== exceptId);
}

/**
 * 語を押したときのシート：文の語（語のまとまり。助詞などの部品は kind が function）と、選んだ語の「ほかの文」（その語の元の形で
 * 探して、5つまで。光るところはその語のところ）。予想できなかった語（stuck）のほかの文も。
 */
async function lookUp(text, word, stuck) {
  const id = byKo.get(text).id;
  const parts = (await partsOf([id])).get(id) ?? [];
  const chips = parts.map((p) => ({ text: text.slice(p.start_index, p.end_index), base: p.base, kind: p.kind, meaning: p.meaning?.ja ?? "" }));
  const others = async (base) => {
    if (!chips.some((c) => c.base === base)) throw new Error(`${text} の語に ${base} が無い（${chips.map((c) => c.text).join("・")}）`);
    const found = (await withBase(base, id)).slice(0, 5);
    if (found.length === 0) throw new Error(`${base} の入ったほかの文が無い`);
    return found.map((p) => ({ text: p.pl_sentences.ko, gloss: p.pl_sentences.ja, hits: [[p.start_index, p.end_index]] }));
  };
  return { sentence: text, chips, word, others: await others(word), stuck, stuckOthers: await others(stuck), stuckMeaning: chips.find((c) => c.base === stuck)?.meaning ?? "" };
}

/** ことばの雨の一文：文・訳・その語のところ（文と訳）・声。 */
async function wordSentence(key, ko, base) {
  const [r] = await read(`pl_sentences?select=id,ja,ko&ko=eq.${encodeURIComponent(ko)}`);
  if (!r) throw new Error(`ライブラリに無い（公開されていない）：${ko}`);
  const part = ((await partsOf([r.id])).get(r.id) ?? []).find((p) => p.base === base);
  if (!part) throw new Error(`${ko} に ${base} が無い`);
  const g = part.gloss?.ja;
  return { key, lang: "ko", text: r.ko, gloss: r.ja, mark: [part.start_index, part.end_index], glossMark: Array.isArray(g) ? g : null, reading: null, audio: await voice(key, r.ko, "ko") };
}

const library = {
  label: fn?.label?.ja ?? "",
  rain: await Promise.all(RAIN.map((ko, i) => sentence(`rain${i + 1}`, ko))),
  look: { ...(await lookUp(LOOK.sentence, LOOK.word, LOOK.stuck)), guess: LOOK.guess },
  word: { base: WORD.base, sentences: await Promise.all(WORD.sentences.map((ko, i) => wordSentence(`word${i + 1}`, ko, WORD.base))) },
  karaoke: {
    ko: await sentence("karaoke-ko", KARAOKE, "ko"),
    en: await sentence("karaoke-en", KARAOKE, "en"),
    zh: await sentence("karaoke-zh", KARAOKE, "zh"),
  },
};

// 言ってみるの例：直したところ（アプリの diff）と、詳しく解説の語（使い方と同じ置き方）。
const { removed, added } = diffRanges(SAY.attempt, SAY.corrected, "ko");
let from = 0;
const parts = SAY.parts.map(([word, sense, gloss]) => {
  const at = SAY.corrected.indexOf(word, from);
  from = at + word.length;
  const g = SAY.meaning.indexOf(gloss);
  return { start: at, end: at + word.length, meaning: sense, gloss: g >= 0 ? [g, g + gloss.length] : null };
});
library.say = { ...SAY, removed, added, parts };
library.free = { ...FREE, ...diffRanges(FREE.attempt, FREE.corrected, "ko") };

// ---- ことばの網：浴びたことにする文（はじめのほうのかたちから何文かずつと、映像の雨・ことばの雨の文）と、言った文（言ってみるの
// 例と、自由に添削の例）から、アプリと同じ組み立てで。点の置き場も、アプリと同じ力の計算を落ち着くまで回して決める。 ------------
{
  const now = Date.now();
  const DAY = 86_400_000;
  const ids = new Map();
  for (const pattern of NET.patterns) {
    const found = await read(`pl_sentence_patterns?select=sentence_id,pl_sentences!inner(status)&lang=eq.ko&pattern_id=eq.${pattern}&pl_sentences.status=eq.approved&order=sentence_id&limit=${NET.each}`);
    for (const m of found) ids.set(m.sentence_id, 2);
  }
  // 点を押して見せる語（같이）の入った文も、何文か浴びたことにする。
  for (const base of NET.words) for (const p of (await withBase(base, null)).slice(0, 8)) ids.set(p.sentence_id, 2);
  // 映像で降った文は、今日はじめて浴びた文（線が「今日つながった」になる）。
  const today = [...library.rain, ...library.word.sentences].map((x) => x.text);
  for (const r of await read(`pl_sentences?select=id&ko=in.${list(today)}`)) ids.set(r.id, 1);
  const all = [...ids.keys()];
  const [texts, netMarks, netParts, fns, pats] = await Promise.all([
    read(`pl_sentences?select=id,ko,ja&id=in.(${all.join(",")})`),
    read(`pl_sentence_patterns?select=sentence_id,pattern_id,start_index,end_index&lang=eq.ko&sentence_id=in.(${all.join(",")})`),
    partsOf(all),
    read("pl_functions?select=id,label"),
    read("pl_patterns?select=id,function_id&lang=eq.ko"),
  ]);
  const seen = texts.map((r, i) => ({
    id: r.id,
    text: r.ko,
    gloss: r.ja,
    pieces: (netParts.get(r.id) ?? []).map((p) => ({ start: p.start_index, end: p.end_index, base: p.base, kind: p.kind, meaning: p.meaning?.ja ?? null })),
    marks: netMarks.filter((m) => m.sentence_id === r.id).map((m) => ({ patternId: m.pattern_id, start: m.start_index, end: m.end_index })),
    times: ids.get(r.id),
    lastAt: ids.get(r.id) === 1 ? now - 60_000 : now - (1 + (i % 9)) * DAY,
  }));
  // かたちの点になるもの：前の日までのかたちと、今日の雨のかたち。
  const forms = new Map(pats.filter((p) => [...NET.patterns, PATTERN].includes(p.id)).map((p) => [p.id, fns.find((x) => x.id === p.function_id)?.label?.ja ?? null]));
  const pieces = (text, list) => {
    let at = 0;
    return list.map(([word, base, kind]) => {
      const start = text.indexOf(word, at);
      at = start + word.length;
      return { start, end: at, base, kind };
    });
  };
  const want = SAY.corrected.indexOf("고 싶어");
  // 直した文の中の、練習したかたちのところ（アプリの添削が patterns で返すところ：直した文の頁で光り、網ではかたちの点になる）。
  library.say.pattern = { start: want, end: want + 4 };
  const said = [
    { text: SAY.corrected, gloss: SAY.meaning, marks: [{ patternId: PATTERN, start: want, end: want + 4 }], pieces: pieces(SAY.corrected, SAY.pieces), at: now },
    { text: FREE.corrected, gloss: FREE.meaning, marks: [], pieces: pieces(FREE.corrected, FREE.pieces), at: now },
  ];

  // 浴びるの最初の画面（_shower/RainHome.tsx）の、自分の成長のところ。アプリと同じ計算（../src/lib/home.ts の loadHome：
  // nearlySaid・oftenHeard・latelySaid）を、その時までの網に：一つ目の雨の前は、前の日までに浴びた文だけで、まだ何も言って
  // いない。ことばの雨の前は、今日の雨の4文を浴びて、言ってみるの例を言ったあと。
  {
    const rainTexts = new Set(library.rain.map((x) => x.text));
    const todayTexts = new Set(today);
    const before = seen.filter((s) => !todayTexts.has(s.text));
    const homeOf = (net) => {
      const step = nearlySaid(net);
      const heard = step ? null : oftenHeard(net);
      const pick = step ?? heard;
      const href = pick ? lineHref(net, pick.a, pick.b, pick.phrase) : null;
      return {
        early: net.sentences.length < HOME.earlySentences,
        next: pick && href ? { kind: step ? "step" : "heard", text: pick.sentence.text, gloss: pick.sentence.gloss, phrase: pick.phrase, times: heard?.times ?? 0 } : null,
        recent: latelySaid(net, { now, days: HOME.latelyDays }).map((r) => r.phrase),
      };
    };
    library.home = {
      first: homeOf(buildNetwork(before, [], forms, { now, ...APP_NET })),
      second: homeOf(buildNetwork([...before, ...seen.filter((s) => rainTexts.has(s.text))], said.slice(0, 1), forms, { now, ...APP_NET })),
    };
    const say = (h) => `${h.next ? `${h.next.kind === "step" ? "あと一歩" : `何度も浴びて（${h.next.times}）`} ${h.next.text}［${h.next.phrase}］` : "なし"}、さいきん ${h.recent.join("・") || "なし"}${h.early ? "、はじめのころ" : ""}`;
    console.log(`  浴びるの最初の画面：一つ目の雨の前 ${say(library.home.first)}\n                      ことばの雨の前 ${say(library.home.second)}`);
  }

  const net = buildNetwork(seen, said, forms, { now, maxNodes: NET.nodes, keepSaid: 2 });
  const index = new Map(net.nodes.map((n, i) => [n.id, i]));
  const links = net.edges.map((e) => ({ i: index.get(e.a), j: index.get(e.b), w: e.weight }));
  const maxWeight = Math.max(...net.nodes.map((n) => n.weight));
  const sim = seedNodes(net.nodes.map((n) => 3.5 + 6 * Math.sqrt(n.weight / maxWeight)));
  for (let a = 1; a > 0.003; a *= 1 - 0.0228) simulate(sim, links, a);
  const round = (v) => Math.round(v * 10) / 10;
  // 点を押したときの図（語を真ん中に、前に来る言い方を左、後ろに続く言い方を右。WordNetwork と同じ並べ方）。
  const ego = (label) => {
    const i = net.nodes.findIndex((n) => n.label === label);
    if (i === -1) throw new Error(`網に ${label} が無い`);
    const self = net.nodes[i].id;
    const around = net.edges
      .filter((e) => e.a === self || e.b === self)
      .sort((a, b) => Number(b.said) - Number(a.said) || b.weight - a.weight)
      .map((e) => ({ phrase: e.phrase ?? net.nodes[index.get(e.a === self ? e.b : e.a)].label, said: e.said, before: e.first !== self }));
    // 網の下に出る「出てきた文」：その点を通る、浴びた文を3つまで（WordNetwork の shown）。
    const shown = net.sentences.filter((s) => s.path.includes(self)).slice(0, 3).map((s) => ({ text: s.text, gloss: s.gloss }));
    return { node: i, label, meaning: net.nodes[i].meaning, left: around.filter((x) => x.before).slice(0, 5), right: around.filter((x) => !x.before).slice(0, 5), shown };
  };
  library.net = {
    nodes: net.nodes.map((n, i) => ({ label: n.label, kind: n.kind, said: n.said, weight: n.weight, x: round(sim[i].x), y: round(sim[i].y), r: round(sim[i].r) })),
    edges: net.edges.map((e) => ({ a: index.get(e.a), b: index.get(e.b), said: e.said, fresh: e.fresh })),
    // 言ってみるの例（直した文）が通る道。
    walk: net.said[0].path.map((id) => index.get(id)),
    ego: ego("먹다"),
  };
  console.log(`  ことばの網：点 ${net.nodes.length}、線 ${net.edges.length}、道 ${library.net.walk.map((i) => net.nodes[i].label).join(" → ")}、${library.net.ego.label} の前 ${library.net.ego.left.map((x) => x.phrase).join("・")}／後ろ ${library.net.ego.right.map((x) => (x.said ? "●" : "＋") + x.phrase).join("・")}`);
}

writeFileSync("src/library.json", `${JSON.stringify(library, null, 1)}\n`);
writeFileSync("src/clips.json", `${JSON.stringify(clips, null, 1)}\n`);
console.log(`  例文 ${RAIN.length}、「${LOOK.word}」のほかの文 ${library.look.others.length}、ことばの雨 ${library.word.sentences.length}、3つの言葉、声 ${Object.keys(clips).length}（${library.label}）`);

// ---- 字 -------------------------------------------------------------------------------------------------------------

/** 字の元：Google Fonts の倉庫（OFL）。取れなければ、姉妹の映像が取ってあるもの、この PC の Noto Sans SC。 */
const FONTS = {
  "IBMPlexSansJP-Regular.ttf": "ibmplexsansjp/IBMPlexSansJP-Regular.ttf",
  "IBMPlexSansJP-Medium.ttf": "ibmplexsansjp/IBMPlexSansJP-Medium.ttf",
  "IBMPlexSansJP-SemiBold.ttf": "ibmplexsansjp/IBMPlexSansJP-SemiBold.ttf",
  "IBMPlexSansKR-Regular.ttf": "ibmplexsanskr/IBMPlexSansKR-Regular.ttf",
  "IBMPlexSansKR-Medium.ttf": "ibmplexsanskr/IBMPlexSansKR-Medium.ttf",
  "IBMPlexSansKR-SemiBold.ttf": "ibmplexsanskr/IBMPlexSansKR-SemiBold.ttf",
  "ShipporiMincho-Bold.ttf": "shipporimincho/ShipporiMincho-Bold.ttf",
  "NotoSansSC-VF.ttf": "notosanssc/NotoSansSC%5Bwght%5D.ttf",
};
const ELSEWHERE = ["../../hangul/promo/node_modules/.cache/fonts", "../../english/promo/node_modules/.cache/fonts", "C:/Windows/Fonts"];

async function whole(file, path) {
  const to = `${WHOLE}/${file}`;
  if (existsSync(to)) return;
  try {
    const res = await fetch(`https://raw.githubusercontent.com/google/fonts/main/ofl/${path}`);
    if (!res.ok) throw new Error(String(res.status));
    writeFileSync(to, Buffer.from(await res.arrayBuffer()));
    console.log(`  font ${file}`);
  } catch (e) {
    const there = ELSEWHERE.map((d) => `${d}/${file}`).find((p) => existsSync(p));
    if (!there) throw new Error(`${file} が取れない（${e.message}）`);
    copyFileSync(there, to);
    console.log(`  font ${file}（${there} から）`);
  }
}

// 映像の元と、例文に出てくる字（と、印字できる ASCII すべて）。
const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
const chars = new Set(Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)));
for (const file of walk("src")) for (const ch of readFileSync(file, "utf8")) if (ch > "\u007f") chars.add(ch);
writeFileSync(`${WHOLE}/chars.txt`, [...chars].join(""));

for (const [file, path] of Object.entries(FONTS)) {
  await whole(file, path);
  const cut = spawnSync(
    "python",
    ["-m", "fontTools.subset", `${WHOLE}/${file}`, `--text-file=${WHOLE}/chars.txt`, `--output-file=public/fonts/${file}`, "--layout-features=*", "--no-hinting"],
    { encoding: "utf8" },
  );
  if (cut.status !== 0) throw new Error(`cutting ${file} (pip install fonttools): ${cut.stderr}`);
}
console.log(`  fonts cut to ${chars.size} characters`);
