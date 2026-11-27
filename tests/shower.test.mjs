import assert from "node:assert/strict";
import { test } from "node:test";
import {
  findMemoHits,
  isDue,
  memoSpans,
  nextReturn,
  rainOrder,
  returnAfterRain,
  sentenceLength,
  wordRainTurn,
  wordStage,
  spreadForms,
  wordBefore,
  articleBefore,
  withArticle,
  isArticleNoun,
  memoName,
  fixedWords,
  gatherForm,
} from "../src/lib/shower-core.ts";

const DAY = 86_400_000;
const now = new Date("2026-10-09T00:00:00Z");
const daysUntil = (iso) => Math.round((new Date(iso).getTime() - now.getTime()) / DAY);

test("a pattern comes back after 1, 3, 7 ... days, capped at 60", () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 20].map((times) => daysUntil(nextReturn(times, now))), [1, 3, 7, 14, 30, 60, 60, 60]);
});

test("memo words are found wherever they occur", () => {
  const text = "같이 밥 먹을래? 아니면 같이 산책할래?";
  assert.deepEqual(
    findMemoHits(text, ["같이"]).map((h) => text.slice(h.start, h.end)),
    ["같이", "같이"],
  );
});

test("Latin-script memo words match regardless of case", () => {
  const text = "Wanna grab lunch? I wanna go.";
  assert.equal(findMemoHits(text, ["wanna"]).length, 2);
});

test("blank memo words never match", () => {
  assert.deepEqual(findMemoHits("明天要不要去咖啡厅？", ["", "  "]), []);
});

test("memo stage: はじめて → 前に見た → 使った", () => {
  assert.equal(wordStage({ encounters: 1, uses: 0 }), "new");
  assert.equal(wordStage({ encounters: 3, uses: 0 }), "seen");
  assert.equal(wordStage({ encounters: 1, uses: 1 }), "used");
});

test("a memo word picked from one inflection is met in another by its dictionary form", () => {
  const text = "어제 친구랑 밥 먹었어.";
  const parts = [{ start: 9, end: 12, base: "먹다" }];
  const words = [{ text: "먹을래", base: "먹다" }];
  assert.deepEqual(memoSpans(text, parts, words).map((h) => text.slice(h.start, h.end)), ["먹었어"]);
  assert.deepEqual(memoSpans(text, null, words), []);
});

test("memo words typed in and found by form never light the same place twice", () => {
  const text = "같이 밥 먹자";
  const spans = memoSpans(text, [{ start: 0, end: 2, base: "같이" }], [{ text: "같이", base: "같이" }]);
  assert.deepEqual(spans, [{ start: 0, end: 2 }]);
});

test("among equally plain unseen sentences, one with a memo word rains first", () => {
  const order = rainOrder(
    [
      { id: "plain-short", extra: 0, length: 2, lastSeen: null },
      { id: "plain-memo", extra: 0, length: 5, lastSeen: null, memo: true },
      { id: "rich-memo", extra: 2, length: 2, lastSeen: null, memo: true },
    ],
    () => 0,
  );
  assert.deepEqual(order.map((c) => c.id), ["plain-memo", "plain-short", "rich-memo"]);
});

test("every third rain is ことばの雨", () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(wordRainTurn), [false, false, true, false, false, true]);
});

test("a pattern also comes back after 3, 8, 20, 50 ... other rains, capped at 120", () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6, 9].map((times) => returnAfterRain(times, 10) - 10), [3, 8, 20, 50, 120, 120, 120]);
});

test("due when enough rains have fallen or its day has come, whichever first", () => {
  const later = new Date(now.getTime() + DAY).toISOString(), earlier = new Date(now.getTime() - DAY).toISOString();
  assert.equal(isDue({ next_at: later, return_after: 5 }, 4, now.getTime()), false);
  assert.equal(isDue({ next_at: later, return_after: 5 }, 5, now.getTime()), true);
  assert.equal(isDue({ next_at: earlier, return_after: 50 }, 4, now.getTime()), true);
  assert.equal(isDue({ next_at: later, return_after: null }, 999, now.getTime()), false);
});

test("a sentence's length is its words, or its characters in Chinese", () => {
  assert.equal(sentenceLength("내일 카페 갈래?", "ko"), 3);
  assert.equal(sentenceLength("Wanna grab ramen tonight?", "en"), 4);
  assert.equal(sentenceLength("明天要不要去咖啡厅？", "zh"), 9);
  assert.equal(sentenceLength("캠핑장에 있어. 신호가 약해", "ko"), 4);
});

test("unseen sentences rain first, the plainest and shortest of them first", () => {
  const s = (id, extra, length, lastSeen = null) => ({ id, extra, length, lastSeen });
  const order = rainOrder(
    [s("seen-long-ago", 0, 2, 100), s("two-more", 2, 3), s("plain-long", 0, 5), s("one-more", 1, 2), s("plain", 0, 3), s("seen", 0, 2, 200)],
    () => 0,
  );
  assert.deepEqual(
    order.map((c) => c.id),
    ["plain", "plain-long", "one-more", "two-more", "seen-long-ago", "seen"],
  );
});

test("an unjudged sentence counts as carrying one other thing", () => {
  const order = rainOrder(
    [
      { id: "two", extra: 2, length: 2, lastSeen: null },
      { id: "unjudged", extra: null, length: 9, lastSeen: null },
      { id: "plain", extra: 0, length: 9, lastSeen: null },
    ],
    () => 0,
  );
  assert.deepEqual(order.map((c) => c.id), ["plain", "unjudged", "two"]);
});

test("sentences alike in every way rain in a different order by chance", () => {
  const alike = ["a", "b", "c"].map((id) => ({ id, extra: 0, length: 3, lastSeen: null }));
  const draws = [0.9, 0.1, 0.5];
  let i = 0;
  assert.deepEqual(rainOrder(alike, () => draws[i++]).map((c) => c.id), ["b", "c", "a"]);
});

test("ことばの雨 takes one sentence per form first, then per form with the word before it, shown in rain order", () => {
  const c = (id, form, before) => ({ id, form, before });
  const ordered = [c(1, "esse", "ich"), c(2, "esse", "ich"), c(3, "essen", "wir"), c(4, "esse", "ich"), c(5, "isst", "du"), c(6, "gegessen", "habe")];
  const form = (x) => x.form;
  const withBefore = (x) => `${x.before} ${x.form}`;
  assert.deepEqual(spreadForms(ordered, [form, withBefore], 4).map((x) => x.id), [1, 3, 5, 6]);
  // One form only (heute): the plain rain order, as before.
  const same = [c(1, "heute", "a"), c(2, "heute", "b"), c(3, "heute", "c"), c(4, "heute", "d"), c(5, "heute", "e")];
  assert.deepEqual(spreadForms(same, [form], 4).map((x) => x.id), [1, 2, 3, 4]);
  // A noun always the same: different articles before it come first (den Film, der Film).
  const film = [c(1, "film", "den"), c(2, "film", "den"), c(3, "film", "der"), c(4, "film", "den"), c(5, "film", "dem")];
  assert.deepEqual(spreadForms(film, [form, withBefore], 4).map((x) => x.id), [1, 2, 3, 5]);
  assert.deepEqual(spreadForms(film.slice(0, 2), [form, withBefore], 4).map((x) => x.id), [1, 2]);
});

test("the word before a place in a sentence", () => {
  assert.equal(wordBefore("Ich habe den Film gesehen.", 13), "den");
  assert.equal(wordBefore("Isst du?", 0), "");
  assert.equal(wordBefore("Na, isst du?", 4), ""); // a comma in between: not said with it
});

const part = (text, sentence, base, kind = "word") => {
  const start = sentence.indexOf(text);
  return { start, end: start + text.length, base, kind };
};

test("a German noun goes with the article right before it, as its partner", () => {
  const s = "Ich habe den Film zum Bahnhof gebracht.";
  const parts = [
    part("Ich", s, "ich"),
    part("habe", s, "haben", "function"),
    part("den", s, "der", "function"),
    part("Film", s, "der Film"),
    part("zum", s, "zu dem", "function"),
    part("Bahnhof", s, "der Bahnhof"),
    part("gebracht", s, "bringen"),
  ];
  assert.equal(articleBefore(s, parts, 3, "de"), s.indexOf("den"));
  assert.equal(articleBefore(s, parts, 5, "de"), s.indexOf("zum"));
  assert.equal(articleBefore(s, parts, 6, "de"), null); // a verb
  assert.equal(articleBefore(s, parts, 3, "en"), null); // only where nouns are named with their article
  assert.deepEqual(withArticle(s, parts, { start: parts[3].start, end: parts[3].end }, "de"), { start: s.indexOf("den"), end: parts[3].end });
  const adj = "Ich sehe den neuen Film.";
  const adjParts = [part("Ich", adj, "ich"), part("sehe", adj, "sehen"), part("den", adj, "der", "function"), part("neuen", adj, "neu"), part("Film", adj, "der Film")];
  assert.equal(articleBefore(adj, adjParts, 4, "de"), null); // not across a word in between
  assert.equal(isArticleNoun("der Hund", "de"), true);
  assert.equal(isArticleNoun("heute Abend", "de"), false);
});

test("a memo noun typed bare is named with its article", () => {
  assert.equal(memoName("Hund", "der Hund", "de"), "der Hund");
  assert.equal(memoName("hund", "der Hund", "de"), "der Hund");
  assert.equal(memoName("den Hund", "der Hund", "de"), "den Hund"); // typed with one: as typed
  assert.equal(memoName("isst", "essen", "de"), "isst");
  assert.equal(memoName("Hund", null, "de"), "Hund");
  assert.equal(memoName("먹어", "먹다", "ko"), "먹어");
});

test("the words a correction fixed, a small piece by the word it goes with, speakers left out", () => {
  const s = "Ich habe den Film gesehen.";
  const parts = [part("Ich", s, "ich"), part("habe", s, "haben", "function"), part("den", s, "der", "function"), part("Film", s, "der Film"), part("gesehen", s, "sehen")];
  const at = (t) => ({ start: s.indexOf(t), end: s.indexOf(t) + t.length });
  assert.deepEqual(fixedWords([at("den")], parts, "de"), ["der Film"]);
  assert.deepEqual(fixedWords([at("gesehen")], parts, "de"), ["sehen"]);
  assert.deepEqual(fixedWords([at("Ich"), at("habe")], parts, "de"), []); // ich; habe is followed by another small piece
  assert.deepEqual(fixedWords([at("Film"), at("den")], parts, "de"), ["der Film"]); // once
  const k = "친구를 만났어";
  const kParts = [part("친구", k, "친구"), part("를", k, "를", "function"), part("만났어", k, "만나다")];
  assert.deepEqual(fixedWords([{ start: 2, end: 3 }], kParts, "ko"), ["친구"]); // the particle goes with the word before it
});

test("a word's first ことばの雨 keeps it in one form with its usual partner", () => {
  const c = (id, k) => ({ id, k });
  const key = (x) => x.k;
  const verb = [c(1, "lass essen"), c(2, "ich esse"), c(3, "du isst"), c(4, "ich esse"), c(5, "ich esse"), c(6, "habe gegessen"), c(7, "ich esse")];
  assert.deepEqual(gatherForm(verb, key, 4).map((x) => x.id), [2, 4, 5, 7]);
  // Too few in that form: the rest fill up in rain order.
  assert.deepEqual(gatherForm(verb.slice(0, 5), key, 4).map((x) => x.id), [1, 2, 4, 5]);
  // A noun meets its name first (der Hund) when two or more sentences have it, even if another form is commoner.
  const noun = [c(1, "einen hund"), c(2, "der hund"), c(3, "einen hund"), c(4, "mein hund"), c(5, "der hund"), c(6, "einen hund")];
  assert.deepEqual(gatherForm(noun, key, 4, "der hund").map((x) => x.id), [1, 2, 3, 5]);
  assert.deepEqual(gatherForm(noun.filter((x) => x.id !== 5), key, 4, "der hund").map((x) => x.id), [1, 2, 3, 6]);
});
