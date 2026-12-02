import type { Lang } from "@/lib/langs";

// The words of ことのせかい and how they make a sentence. Whatever the learner does, wherever and whenever, the world
// says it in one plain sentence built from these: what was done (eat, drink, buy, watch, go, sleep), with what, where
// and when. So the same thing eaten at home and in the park, or in the morning and at night, gives two sentences that
// differ in one place, and the learner can find out for themselves what that place means. Nothing is translated on
// screen; each piece carries its meaning for 答え合わせ only.
//
// Each piece keeps its dictionary form as 語のまとまり does (먹다, 吃, eat, essen; a German noun with its article), so a
// word picked from a world sentence opens the same ことばの雨 as in the app.

export type WorldLang = "ko" | "zh" | "en" | "de";
export const WORLD_LANGS: readonly WorldLang[] = ["ko", "zh", "en", "de"];
export const isWorldLang = (l: Lang): l is WorldLang => (WORLD_LANGS as readonly string[]).includes(l);

export type Phase = "morning" | "noon" | "evening" | "night";
export const PHASES: readonly Phase[] = ["morning", "noon", "evening", "night"];

export type Verb = "eat" | "drink" | "buy" | "watch" | "go" | "sleep";
export type Food =
  | "bread"
  | "coffee"
  | "juice"
  | "milk"
  | "water"
  | "banana"
  | "apple"
  | "kimbap"
  | "sandwich"
  | "ramen"
  | "iceCream"
  | "snack"
  | "tofu";
export type Color = "red" | "green";
/** Where something is done. */
export type At = "home" | "store" | "park" | "street" | "bed" | "sofa";
/** Where one goes. */
export type To = "home" | "store" | "park" | "gym" | "cafeteria";
export type Program = "news" | "cooking" | "drama";

/** What the learner did: the world says it. */
export type Deed =
  | { verb: "eat" | "drink" | "buy"; food: Food; color?: Color; at: At; time: Phase }
  | { verb: "watch"; program: Program; time: Phase }
  | { verb: "go"; to: To; time: Phase }
  | { verb: "sleep"; at: "bed" | "sofa"; time: Phase };

/** A piece of a sentence: as written, its dictionary form, a word or a small grammar piece, its meaning, its pinyin. */
type W = { t: string; b?: string; f?: boolean; m: string; p?: string };
const w = (t: string, m: string, b?: string, p?: string): W => ({ t, m, b, p });
const f = (t: string, m: string, p?: string): W => ({ t, m, f: true, p });

/** Things one can eat or drink, and how. */
export const FOOD_VERB: Record<Food, "eat" | "drink"> = {
  bread: "eat",
  coffee: "drink",
  juice: "drink",
  milk: "drink",
  water: "drink",
  banana: "eat",
  apple: "eat",
  kimbap: "eat",
  sandwich: "eat",
  ramen: "eat",
  iceCream: "eat",
  snack: "eat",
  tofu: "eat",
};

// ---------------------------------------------------------------------------
// Korean
// ---------------------------------------------------------------------------

const KO = {
  verb: { eat: w("먹어", "食べる", "먹다"), drink: w("마셔", "飲む", "마시다"), buy: w("사", "買う", "사다"), watch: w("봐", "見る", "보다"), go: w("가", "行く", "가다"), sleep: w("자", "寝る", "자다") },
  time: { morning: w("아침", "朝"), noon: w("점심", "昼"), evening: w("저녁", "夕方"), night: w("밤", "夜") },
  at: { home: w("집", "家"), store: w("편의점", "コンビニ"), park: w("공원", "公園"), street: w("길", "道"), bed: w("침대", "ベッド"), sofa: w("소파", "ソファ") },
  to: { home: w("집", "家"), store: w("편의점", "コンビニ"), park: w("공원", "公園"), gym: w("헬스장", "ジム"), cafeteria: w("식당", "食堂") },
  food: {
    bread: w("빵", "パン"),
    coffee: w("커피", "コーヒー"),
    juice: w("주스", "ジュース"),
    milk: w("우유", "牛乳"),
    water: w("물", "水"),
    banana: w("바나나", "バナナ"),
    apple: w("사과", "りんご"),
    kimbap: w("김밥", "キンパ"),
    sandwich: w("샌드위치", "サンドイッチ"),
    ramen: w("라면", "ラーメン"),
    iceCream: w("아이스크림", "アイスクリーム"),
    snack: w("과자", "お菓子"),
    tofu: w("두부", "豆腐"),
  },
  color: { red: w("빨간", "赤い", "빨갛다"), green: w("초록", "緑") },
  program: { news: [w("뉴스", "ニュース")], cooking: [w("요리", "料理"), w("영상", "動画")], drama: [w("드라마", "ドラマ")] },
};

function ko(d: Deed): W[][] {
  const time = [KO.time[d.time], f("에", "〜に")];
  switch (d.verb) {
    case "go":
      return [time, [KO.to[d.to], f("에", "〜へ")], [KO.verb.go]];
    case "sleep":
      return [time, [KO.at[d.at], f("에서", "〜で")], [KO.verb.sleep]];
    case "watch":
      return [time, [KO.at.home, f("에서", "〜で")], KO.program[d.program], [KO.verb.watch]];
    default:
      return [time, [KO.at[d.at], f("에서", "〜で")], ...(d.color ? [[KO.color[d.color]]] : []), [KO.food[d.food]], [KO.verb[d.verb]]];
  }
}

// ---------------------------------------------------------------------------
// Chinese (no spaces; pinyin per piece)
// ---------------------------------------------------------------------------

const ZH = {
  me: w("我", "私", undefined, "wǒ"),
  verb: {
    eat: w("吃", "食べる", undefined, "chī"),
    drink: w("喝", "飲む", undefined, "hē"),
    buy: w("买", "買う", undefined, "mǎi"),
    watch: w("看", "見る", undefined, "kàn"),
    go: w("去", "行く", undefined, "qù"),
    sleep: w("睡觉", "寝る", undefined, "shuì jiào"),
  },
  time: {
    morning: w("早上", "朝", undefined, "zǎo shang"),
    noon: w("中午", "昼", undefined, "zhōng wǔ"),
    evening: w("傍晚", "夕方", undefined, "bàng wǎn"),
    night: w("晚上", "夜", undefined, "wǎn shang"),
  },
  in: f("在", "〜で", "zài"),
  at: {
    home: [w("家", "家", undefined, "jiā")],
    store: [w("便利店", "コンビニ", undefined, "biàn lì diàn")],
    park: [w("公园", "公園", undefined, "gōng yuán")],
    street: [w("路", "道", undefined, "lù"), f("上", "〜の上", "shang")],
    bed: [w("床", "ベッド", undefined, "chuáng"), f("上", "〜の上", "shang")],
    sofa: [w("沙发", "ソファ", undefined, "shā fā"), f("上", "〜の上", "shang")],
  },
  to: {
    store: w("便利店", "コンビニ", undefined, "biàn lì diàn"),
    park: w("公园", "公園", undefined, "gōng yuán"),
    gym: w("健身房", "ジム", undefined, "jiàn shēn fáng"),
    cafeteria: w("食堂", "食堂", undefined, "shí táng"),
  },
  home: [w("回", "帰る", undefined, "huí"), w("家", "家", undefined, "jiā")],
  food: {
    bread: w("面包", "パン", undefined, "miàn bāo"),
    coffee: w("咖啡", "コーヒー", undefined, "kā fēi"),
    juice: w("果汁", "ジュース", undefined, "guǒ zhī"),
    milk: w("牛奶", "牛乳", undefined, "niú nǎi"),
    water: w("水", "水", undefined, "shuǐ"),
    banana: w("香蕉", "バナナ", undefined, "xiāng jiāo"),
    apple: w("苹果", "りんご", undefined, "píng guǒ"),
    kimbap: w("紫菜包饭", "キンパ", undefined, "zǐ cài bāo fàn"),
    sandwich: w("三明治", "サンドイッチ", undefined, "sān míng zhì"),
    ramen: w("拉面", "ラーメン", undefined, "lā miàn"),
    iceCream: w("冰淇淋", "アイスクリーム", undefined, "bīng qí lín"),
    snack: w("零食", "おやつ", undefined, "líng shí"),
    tofu: w("豆腐", "豆腐", undefined, "dòu fu"),
  },
  color: { red: w("红", "赤い", undefined, "hóng"), green: w("绿", "緑の", undefined, "lǜ") },
  program: {
    news: [w("新闻", "ニュース", undefined, "xīn wén")],
    cooking: [w("做菜", "料理", undefined, "zuò cài"), w("视频", "動画", undefined, "shì pín")],
    drama: [w("电视剧", "ドラマ", undefined, "diàn shì jù")],
  },
};

function zh(d: Deed): W[][] {
  const time = [ZH.time[d.time]];
  switch (d.verb) {
    case "go":
      return d.to === "home" ? [[ZH.me], time, ZH.home] : [[ZH.me], time, [ZH.verb.go], [ZH.to[d.to]]];
    case "sleep":
      return [[ZH.me], time, [ZH.in, ...ZH.at[d.at]], [ZH.verb.sleep]];
    case "watch":
      return [[ZH.me], time, [ZH.in, ...ZH.at.home], [ZH.verb.watch], ZH.program[d.program]];
    default:
      return [[ZH.me], time, [ZH.in, ...ZH.at[d.at]], [ZH.verb[d.verb]], [...(d.color ? [ZH.color[d.color]] : []), ZH.food[d.food]]];
  }
}

// ---------------------------------------------------------------------------
// English
// ---------------------------------------------------------------------------

const EN = {
  me: w("I", "私"),
  verb: { eat: w("eat", "食べる"), drink: w("drink", "飲む"), buy: w("buy", "買う"), watch: w("watch", "見る"), go: w("go", "行く"), sleep: w("sleep", "寝る") },
  time: {
    morning: [f("in", "〜に"), f("the", "その"), w("morning", "朝")],
    noon: [f("at", "〜に"), w("noon", "昼")],
    evening: [f("in", "〜に"), f("the", "その"), w("evening", "夕方")],
    night: [f("at", "〜に"), w("night", "夜")],
  },
  at: {
    home: [f("at", "〜で"), w("home", "家")],
    store: [f("at", "〜で"), f("the", "その"), w("convenience store", "コンビニ")],
    park: [f("in", "〜で"), f("the", "その"), w("park", "公園")],
    street: [f("on", "〜で"), f("the", "その"), w("street", "道")],
    bed: [f("in", "〜で"), w("bed", "ベッド")],
    sofa: [f("on", "〜の上で"), f("the", "その"), w("sofa", "ソファ")],
  },
  to: {
    home: [w("home", "家へ")],
    store: [f("to", "〜へ"), f("the", "その"), w("convenience store", "コンビニ")],
    park: [f("to", "〜へ"), f("the", "その"), w("park", "公園")],
    gym: [f("to", "〜へ"), f("the", "その"), w("gym", "ジム")],
    cafeteria: [f("to", "〜へ"), f("the", "その"), w("cafeteria", "食堂")],
  },
  // The thing as said: with "a" where it is one of them, and the colour before it.
  food: {
    bread: [w("bread", "パン")],
    coffee: [w("coffee", "コーヒー")],
    juice: [w("juice", "ジュース")],
    milk: [w("milk", "牛乳")],
    water: [w("water", "水")],
    banana: [f("a", "ひとつの"), w("banana", "バナナ")],
    apple: [f("an", "ひとつの"), w("apple", "りんご")],
    kimbap: [w("gimbap", "キンパ")],
    sandwich: [f("a", "ひとつの"), w("sandwich", "サンドイッチ")],
    ramen: [w("ramen", "ラーメン")],
    iceCream: [w("ice cream", "アイスクリーム")],
    snack: [w("snacks", "お菓子", "snack")],
    tofu: [w("tofu", "豆腐")],
  } as Record<Food, W[]>,
  color: { red: w("red", "赤い"), green: w("green", "緑の") },
  program: { news: [f("the", "その"), w("news", "ニュース")], cooking: [f("a", "ひとつの"), w("cooking", "料理"), w("video", "動画")], drama: [f("a", "ひとつの"), w("drama", "ドラマ")] },
};

function en(d: Deed): W[][] {
  const time = EN.time[d.time];
  switch (d.verb) {
    case "go":
      return [[EN.me], [EN.verb.go], EN.to[d.to], time];
    case "sleep":
      return [[EN.me], [EN.verb.sleep], EN.at[d.at], time];
    case "watch":
      return [[EN.me], [EN.verb.watch], EN.program[d.program], EN.at.home, time];
    default: {
      let thing = EN.food[d.food];
      // "an apple", but "a red apple".
      if (d.color) thing = [f("a", "ひとつの"), EN.color[d.color], ...thing.filter((x) => !x.f)];
      return [[EN.me], [EN.verb[d.verb]], thing, EN.at[d.at], time];
    }
  }
}

// ---------------------------------------------------------------------------
// German (time, then place, then the thing; the thing in the accusative)
// ---------------------------------------------------------------------------

const DE = {
  me: w("Ich", "私", "ich"),
  verb: {
    eat: w("esse", "食べる", "essen"),
    drink: w("trinke", "飲む", "trinken"),
    buy: w("kaufe", "買う", "kaufen"),
    watch: w("schaue", "見る", "schauen"),
    go: w("gehe", "行く", "gehen"),
    sleep: w("schlafe", "寝る", "schlafen"),
  },
  time: { morning: w("morgens", "朝に"), noon: w("mittags", "昼に"), evening: w("abends", "夕方に"), night: w("nachts", "夜に") },
  at: {
    home: [w("zu Hause", "家で")],
    store: [f("am", "〜で"), w("Kiosk", "コンビニ", "der Kiosk")],
    park: [f("im", "〜で"), w("Park", "公園", "der Park")],
    street: [f("auf", "〜の上で"), f("der", "その"), w("Straße", "道", "die Straße")],
    bed: [f("im", "〜で"), w("Bett", "ベッド", "das Bett")],
    sofa: [f("auf", "〜の上で"), f("dem", "その"), w("Sofa", "ソファ", "das Sofa")],
  },
  to: {
    home: [w("nach Hause", "家へ")],
    store: [f("zum", "〜へ"), w("Kiosk", "コンビニ", "der Kiosk")],
    park: [f("in", "〜へ"), f("den", "その"), w("Park", "公園", "der Park")],
    gym: [f("ins", "〜へ"), w("Fitnessstudio", "ジム", "das Fitnessstudio")],
    cafeteria: [f("in", "〜へ"), f("die", "その"), w("Kantine", "食堂", "die Kantine")],
  },
  food: {
    bread: [w("Brot", "パン", "das Brot")],
    coffee: [w("Kaffee", "コーヒー", "der Kaffee")],
    juice: [w("Saft", "ジュース", "der Saft")],
    milk: [w("Milch", "牛乳", "die Milch")],
    water: [w("Wasser", "水", "das Wasser")],
    banana: [f("eine", "ひとつの"), w("Banane", "バナナ", "die Banane")],
    apple: [f("einen", "ひとつの"), w("Apfel", "りんご", "der Apfel")],
    kimbap: [w("Gimbap", "キンパ", "das Gimbap")],
    sandwich: [f("ein", "ひとつの"), w("Sandwich", "サンドイッチ", "das Sandwich")],
    ramen: [w("Ramen", "ラーメン", "die Ramen")],
    iceCream: [w("Eis", "アイスクリーム", "das Eis")],
    snack: [w("Süßigkeiten", "お菓子", "die Süßigkeit")],
    tofu: [w("Tofu", "豆腐", "der Tofu")],
  } as Record<Food, W[]>,
  // Before a masculine noun in the accusative after "einen": roten, grünen.
  color: { red: w("roten", "赤い", "rot"), green: w("grünen", "緑の", "grün") },
  program: {
    news: [f("die", "その"), w("Nachrichten", "ニュース", "die Nachricht")],
    cooking: [f("ein", "ひとつの"), w("Kochvideo", "料理動画", "das Kochvideo")],
    drama: [f("eine", "ひとつの"), w("Serie", "ドラマ", "die Serie")],
  },
};

function de(d: Deed): W[][] {
  const time = [DE.time[d.time]];
  switch (d.verb) {
    case "go":
      return [[DE.me], [DE.verb.go], time, DE.to[d.to]];
    case "sleep":
      return [[DE.me], [DE.verb.sleep], time, DE.at[d.at]];
    case "watch":
      return [[DE.me], [DE.verb.watch], time, DE.at.home, DE.program[d.program]];
    default: {
      let thing = DE.food[d.food];
      if (d.color) thing = [thing[0], DE.color[d.color], ...thing.slice(1)];
      return [[DE.me], [DE.verb[d.verb]], time, DE.at[d.at], thing];
    }
  }
}

// ---------------------------------------------------------------------------
// Putting a sentence together
// ---------------------------------------------------------------------------

/** A piece's place in the sentence, as 語のまとまり has it (`SentencePart`). */
export type SaidPart = { start: number; end: number; base: string; kind: "word" | "function"; meaning: string | null; gloss: null };
export type Said = { text: string; parts: SaidPart[]; reading: string[] | null };

/** The sentence for a deed, with its pieces (and pinyin over Chinese, one per character). */
export function say(d: Deed, lang: WorldLang): Said {
  const chunks = { ko, zh, en, de }[lang](d);
  const spaced = lang !== "zh";
  let text = "";
  const parts: SaidPart[] = [];
  const reading: string[] = [];
  chunks.forEach((chunk, ci) => {
    chunk.forEach((piece, pi) => {
      // Korean: a particle sticks to its word; elsewhere a space between words.
      const glue = lang === "ko" && piece.f && pi > 0;
      if (spaced && text && !glue) text += " ";
      const start = text.length;
      // English and German capitalise only the first word ("I" is already capital).
      let t = piece.t;
      if ((lang === "de" || lang === "en") && ci === 0 && pi === 0) t = t[0].toUpperCase() + t.slice(1);
      text += t;
      parts.push({ start, end: text.length, base: piece.b ?? piece.t, kind: piece.f ? "function" : "word", meaning: piece.m, gloss: null });
      if (lang === "zh") {
        const syllables = (piece.p ?? "").split(" ");
        for (let i = 0; i < t.length; i++) reading.push(syllables[i] ?? "");
      }
    });
  });
  text += lang === "zh" ? "。" : ".";
  if (lang === "zh") reading.push("");
  return { text, parts, reading: lang === "zh" ? reading : null };
}

/** A short key for a deed (it names the sentence, for its sound). */
export function deedKey(d: Deed): string {
  switch (d.verb) {
    case "go":
      return `go.${d.to}.${d.time}`;
    case "sleep":
      return `sleep.${d.at}.${d.time}`;
    case "watch":
      return `watch.${d.program}.${d.time}`;
    default:
      return `${d.verb}.${d.food}${d.color ? `-${d.color}` : ""}.${d.at}.${d.time}`;
  }
}

/** The deed a key names, if it is one (a server reads only deeds, never text). */
export function deedOf(key: string): Deed | null {
  const [verb, a, b, c] = key.split(".");
  const time = (PHASES as readonly string[]).includes(b) ? (b as Phase) : (PHASES as readonly string[]).includes(c) ? (c as Phase) : null;
  if (!time) return null;
  if (verb === "go" && ["home", "store", "park", "gym", "cafeteria"].includes(a) && c === undefined) return { verb, to: a as To, time };
  if (verb === "sleep" && (a === "bed" || a === "sofa") && c === undefined) return { verb, at: a, time };
  if (verb === "watch" && ["news", "cooking", "drama"].includes(a) && c === undefined) return { verb, program: a as Program, time };
  if ((verb === "eat" || verb === "drink" || verb === "buy") && c !== undefined) {
    const [food, color] = a.split("-");
    if (!(food in FOOD_VERB)) return null;
    if (color && !(color === "red" || color === "green")) return null;
    if (color && food !== "apple") return null;
    if (!["home", "store", "park", "street", "bed", "sofa"].includes(b)) return null;
    if (verb !== "buy" && FOOD_VERB[food as Food] !== verb) return null;
    return { verb, food: food as Food, color: (color as Color) || undefined, at: b as At, time };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Names of everything in the world (touching anything tells its name)
// ---------------------------------------------------------------------------

export type NounId =
  | Food
  | "bed"
  | "sofa"
  | "table"
  | "chair"
  | "window"
  | "door"
  | "clock"
  | "tv"
  | "plant"
  | "lamp"
  | "book"
  | "picture"
  | "tree"
  | "flower"
  | "car"
  | "bench"
  | "road"
  | "sky"
  | "cloud"
  | "counter"
  | "shelf"
  | "fridge"
  | "pond"
  | "home"
  | "store"
  | "park"
  | "gym"
  | "cafeteria"
  | Program;

const N = (ko: string, zh: string, zhP: string, en: string, de: string, ja: string) => ({ ko, zh, zhP, en, de, ja });

/** Each name in each language (a German noun with its article, as the memo keeps it). */
export const NOUNS: Record<NounId, { ko: string; zh: string; zhP: string; en: string; de: string; ja: string }> = {
  bread: N("빵", "面包", "miàn bāo", "bread", "das Brot", "パン"),
  coffee: N("커피", "咖啡", "kā fēi", "coffee", "der Kaffee", "コーヒー"),
  juice: N("주스", "果汁", "guǒ zhī", "juice", "der Saft", "ジュース"),
  milk: N("우유", "牛奶", "niú nǎi", "milk", "die Milch", "牛乳"),
  water: N("물", "水", "shuǐ", "water", "das Wasser", "水"),
  banana: N("바나나", "香蕉", "xiāng jiāo", "banana", "die Banane", "バナナ"),
  apple: N("사과", "苹果", "píng guǒ", "apple", "der Apfel", "りんご"),
  kimbap: N("김밥", "紫菜包饭", "zǐ cài bāo fàn", "gimbap", "das Gimbap", "キンパ"),
  sandwich: N("샌드위치", "三明治", "sān míng zhì", "sandwich", "das Sandwich", "サンドイッチ"),
  ramen: N("라면", "拉面", "lā miàn", "ramen", "die Ramen", "ラーメン"),
  iceCream: N("아이스크림", "冰淇淋", "bīng qí lín", "ice cream", "das Eis", "アイスクリーム"),
  snack: N("과자", "零食", "líng shí", "snack", "die Süßigkeit", "お菓子"),
  tofu: N("두부", "豆腐", "dòu fu", "tofu", "der Tofu", "豆腐"),
  bed: N("침대", "床", "chuáng", "bed", "das Bett", "ベッド"),
  sofa: N("소파", "沙发", "shā fā", "sofa", "das Sofa", "ソファ"),
  table: N("식탁", "桌子", "zhuō zi", "table", "der Tisch", "テーブル"),
  chair: N("의자", "椅子", "yǐ zi", "chair", "der Stuhl", "椅子"),
  window: N("창문", "窗户", "chuāng hu", "window", "das Fenster", "窓"),
  door: N("문", "门", "mén", "door", "die Tür", "ドア"),
  clock: N("시계", "钟", "zhōng", "clock", "die Uhr", "時計"),
  tv: N("텔레비전", "电视", "diàn shì", "TV", "der Fernseher", "テレビ"),
  plant: N("화분", "盆栽", "pén zāi", "plant", "die Pflanze", "鉢植え"),
  lamp: N("스탠드", "台灯", "tái dēng", "lamp", "die Lampe", "電気スタンド"),
  book: N("책", "书", "shū", "book", "das Buch", "本"),
  picture: N("그림", "画", "huà", "picture", "das Bild", "絵"),
  tree: N("나무", "树", "shù", "tree", "der Baum", "木"),
  flower: N("꽃", "花", "huā", "flower", "die Blume", "花"),
  car: N("차", "车", "chē", "car", "das Auto", "車"),
  bench: N("벤치", "长椅", "cháng yǐ", "bench", "die Bank", "ベンチ"),
  road: N("길", "路", "lù", "road", "die Straße", "道"),
  sky: N("하늘", "天空", "tiān kōng", "sky", "der Himmel", "空"),
  cloud: N("구름", "云", "yún", "cloud", "die Wolke", "雲"),
  counter: N("계산대", "收银台", "shōu yín tái", "counter", "die Kasse", "レジ"),
  shelf: N("선반", "货架", "huò jià", "shelf", "das Regal", "棚"),
  fridge: N("냉장고", "冰箱", "bīng xiāng", "fridge", "der Kühlschrank", "冷蔵庫"),
  pond: N("연못", "池塘", "chí táng", "pond", "der Teich", "池"),
  home: N("집", "家", "jiā", "home", "das Haus", "家"),
  store: N("편의점", "便利店", "biàn lì diàn", "convenience store", "der Kiosk", "コンビニ"),
  park: N("공원", "公园", "gōng yuán", "park", "der Park", "公園"),
  gym: N("헬스장", "健身房", "jiàn shēn fáng", "gym", "das Fitnessstudio", "ジム"),
  cafeteria: N("식당", "食堂", "shí táng", "cafeteria", "die Kantine", "食堂"),
  news: N("뉴스", "新闻", "xīn wén", "news", "die Nachricht", "ニュース"),
  cooking: N("요리 영상", "做菜视频", "zuò cài shì pín", "cooking video", "das Kochvideo", "料理動画"),
  drama: N("드라마", "电视剧", "diàn shì jù", "drama", "die Serie", "ドラマ"),
};

/** A name in the language learned, with pinyin over Chinese (one per character). */
export function nameOf(id: NounId, lang: WorldLang, color?: Color): { text: string; reading: string[] | null; base: string } {
  const n = NOUNS[id];
  if (color && id === "apple") {
    const adj = { ko: { red: "빨간", green: "초록" }, zh: { red: "红", green: "绿" }, en: { red: "red", green: "green" }, de: { red: "roter", green: "grüner" } }[lang][color];
    const noun = lang === "de" ? "Apfel" : n[lang];
    const text = lang === "zh" ? `${adj}${noun}` : `${adj} ${noun}`;
    const reading = lang === "zh" ? [color === "red" ? "hóng" : "lǜ", ...n.zhP.split(" ")] : null;
    return { text, reading, base: n[lang] };
  }
  return { text: n[lang], reading: lang === "zh" ? n.zhP.split(" ") : null, base: n[lang] };
}
