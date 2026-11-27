import assert from "node:assert/strict";
import { test } from "node:test";
import { buildNetwork, fitView, latelySaid, lineHref, nearlySaid, oftenHeard, seedNodes, simulate } from "../src/lib/network-core.ts";

const now = Date.parse("2026-11-12T03:00:00Z");
const DAY = 86_400_000;
const piece = (text, sub, base, kind = "word", meaning = null) => {
  const start = text.indexOf(sub);
  return { start, end: start + sub.length, base, kind, meaning };
};
const sentence = (id, text, pieces, marks, extra = {}) => ({ id, text, gloss: "", pieces, marks, times: 2, lastAt: now - 3 * DAY, ...extra });

const a = "밥 먹고 싶어";
const b = "같이 영화 보고 싶어";
const seen = [
  sentence("a", a, [piece(a, "밥", "밥", "word", "ごはん"), piece(a, "먹고", "먹다", "word", "食べ"), piece(a, "싶어", "싶다")], [
    { patternId: "ko-want", start: a.indexOf("고 싶어"), end: a.length },
  ]),
  sentence("b", b, [piece(b, "같이", "같이"), piece(b, "영화", "영화"), piece(b, "보고", "보다"), piece(b, "싶어", "싶다")], [
    { patternId: "ko-want", start: b.indexOf("고 싶어"), end: b.length },
  ], { times: 1, lastAt: now - 60_000 }),
];
const forms = new Map([["ko-want", "したいことを言う"]]);

test("a line joins what is said one after the other: the steps of the sentences", () => {
  const net = buildNetwork(seen, [], forms, { now, maxNodes: 50 });
  const ids = net.nodes.map((n) => n.id).sort();
  // 싶어 lies inside the way of saying's part, so it is not a word of its own.
  assert.deepEqual(ids, ["form:ko-want", "word:같이", "word:먹다", "word:밥", "word:보다", "word:영화"]);
  assert.equal(net.nodes.find((n) => n.id === "form:ko-want").label, "고 싶어");
  assert.equal(net.nodes.find((n) => n.id === "form:ko-want").weight, 2);
  const has = (x, y) => net.edges.some((e) => (e.a === x && e.b === y) || (e.a === y && e.b === x));
  assert.ok(has("word:밥", "word:먹다"));
  assert.ok(has("word:먹다", "form:ko-want"));
  assert.ok(!has("form:ko-want", "word:밥"));
  assert.ok(!has("word:밥", "word:영화"));
  assert.equal(net.edges.length, 5);
});

test("a line first met today lights up; an older one does not", () => {
  const net = buildNetwork(seen, [], forms, { now, maxNodes: 50 });
  const edge = (x, y) => net.edges.find((e) => (e.a === x && e.b === y) || (e.a === y && e.b === x));
  assert.equal(edge("word:같이", "word:영화").fresh, true);
  assert.equal(edge("word:밥", "word:먹다").fresh, false);
  assert.equal(edge("word:밥", "word:먹다").daysAgo, 3);
});

test("the learner's own sentence makes its words and lines solid, found by how they were written in the rain", () => {
  const net = buildNetwork(seen, [{ text: "영화 보고 싶어", gloss: "映画見たい", marks: [{ patternId: "ko-want", start: 4, end: 8 }] }], forms, { now, maxNodes: 50 });
  const edge = (x, y) => net.edges.find((e) => (e.a === x && e.b === y) || (e.a === y && e.b === x));
  assert.equal(net.nodes.find((n) => n.id === "word:영화").said, true);
  assert.equal(net.nodes.find((n) => n.id === "word:밥").said, false);
  assert.equal(edge("form:ko-want", "word:보다").said, true);
  assert.equal(edge("word:영화", "word:보다").said, true);
  assert.equal(edge("word:밥", "word:먹다").said, false);
});

test("only the points met most are kept, with the lines among them", () => {
  const net = buildNetwork(seen, [], forms, { now, maxNodes: 1 });
  assert.deepEqual(net.nodes.map((n) => n.id), ["form:ko-want"]);
  assert.equal(net.edges.length, 0);
});

test("the web settles the same way every time, with no two points on top of each other", () => {
  const net = buildNetwork(seen, [], forms, { now, maxNodes: 50 });
  const index = new Map(net.nodes.map((n, i) => [n.id, i]));
  const links = net.edges.map((e) => ({ i: index.get(e.a), j: index.get(e.b), w: e.weight }));
  const run = () => {
    const nodes = seedNodes(net.nodes.map(() => 6));
    for (let alpha = 1; alpha > 0.01; alpha *= 0.98) simulate(nodes, links, alpha);
    return nodes;
  };
  const one = run();
  assert.deepEqual(one, run());
  for (let i = 0; i < one.length; i++) {
    for (let j = i + 1; j < one.length; j++) assert.ok(Math.hypot(one[i].x - one[j].x, one[i].y - one[j].y) >= 11.9);
  }
});

test("a point held by a finger stays where it is held", () => {
  const nodes = seedNodes([6, 6, 6]);
  nodes[0].fx = 40;
  nodes[0].fy = -20;
  for (let i = 0; i < 50; i++) simulate(nodes, [{ i: 0, j: 1, w: 1 }], 0.5);
  assert.deepEqual([nodes[0].x, nodes[0].y], [40, -20]);
});

test("fitting the view shows every point inside the frame", () => {
  const nodes = [{ x: -100, y: 0, r: 5 }, { x: 300, y: 50, r: 5 }];
  const v = fitView(nodes, 360, 400);
  for (const p of nodes) {
    const sx = p.x * v.k + v.x, sy = p.y * v.k + v.y;
    assert.ok(sx >= 0 && sx <= 360 && sy >= 0 && sy <= 400);
  }
});

test("a word written just like a way of saying's part is the same point (吃 of N + 吃)", () => {
  const x = "我吃苹果", y = "我想吃面";
  const net = buildNetwork(
    [
      sentence("x", x, [piece(x, "我", "我"), piece(x, "吃", "吃"), piece(x, "苹果", "苹果")], [{ patternId: "zh-eat", start: 1, end: 2 }]),
      sentence("y", y, [piece(y, "我", "我"), piece(y, "想", "想"), piece(y, "吃", "吃"), piece(y, "面", "面")], [{ patternId: "zh-want", start: 1, end: 2 }]),
    ],
    [],
    new Map([["zh-eat", "食べる"], ["zh-want", "したい"]]),
    { now, maxNodes: 50 },
  );
  assert.equal(net.nodes.filter((n) => n.label === "吃").length, 1);
  assert.ok(net.edges.some((e) => [e.a, e.b].includes("form:zh-want") && [e.a, e.b].includes("form:zh-eat")));
});

test("a sentence is a way through the web, in the order it is said; the learner's own too", () => {
  const net = buildNetwork(seen, [{ text: "영화 보고 싶어", gloss: "映画見たい", marks: [{ patternId: "ko-want", start: 4, end: 8 }] }], forms, { now, maxNodes: 50 });
  assert.deepEqual(net.sentences[1].path, ["word:같이", "word:영화", "word:보다", "form:ko-want"]);
  assert.deepEqual(net.said, [{ id: null, text: "영화 보고 싶어", gloss: "映画見たい", path: ["word:영화", "word:보다", "form:ko-want"], sayingId: null, at: null }]);
  assert.equal(net.sentences[1].id, "b");
});

test("a line keeps how its two points were said together, the shortest way", () => {
  const net = buildNetwork(seen, [], forms, { now, maxNodes: 50 });
  const edge = (x, y) => net.edges.find((e) => (e.a === x && e.b === y) || (e.a === y && e.b === x));
  assert.equal(edge("word:밥", "word:먹다").phrase, "밥 먹고");
  assert.equal(edge("form:ko-want", "word:먹다").phrase, "먹고 싶어");
  assert.equal(edge("form:ko-want", "word:보다").phrase, "보고 싶어");
});

test("the points of the learner's latest sentences stay in the web even when met least", () => {
  const mine = [{ text: "밥 먹고 싶어", gloss: "", marks: [{ patternId: "ko-want", start: 3, end: 7 }] }];
  const net = buildNetwork(seen, mine, forms, { now, maxNodes: 3, keepSaid: 1 });
  assert.deepEqual(net.nodes.map((n) => n.id).sort(), ["form:ko-want", "word:먹다", "word:밥"]);
  assert.deepEqual(net.said[0].path, ["word:밥", "word:먹다", "form:ko-want"]);
});

test("a line knows which of its two points is said first", () => {
  const net = buildNetwork(seen, [], forms, { now, maxNodes: 50 });
  const edge = (x, y) => net.edges.find((e) => (e.a === x && e.b === y) || (e.a === y && e.b === x));
  assert.equal(edge("word:밥", "word:먹다").first, "word:밥");
  assert.equal(edge("form:ko-want", "word:보다").first, "word:보다");
});

test("an ending joins the verb it is on, even where its part is the whole word (갈까)", () => {
  const texts = ["오늘 같이 공부할까?", "내일 갈까?", "영화 볼까?"];
  const net = buildNetwork(
    [
      sentence("p", texts[0], [piece(texts[0], "오늘", "오늘"), piece(texts[0], "같이", "같이"), piece(texts[0], "공부할까", "공부하다")], [{ patternId: "ko-shall", start: 8, end: 10 }]),
      sentence("q", texts[1], [piece(texts[1], "내일", "내일"), piece(texts[1], "갈까", "가다")], [{ patternId: "ko-shall", start: 3, end: 5 }]),
      sentence("r", texts[2], [piece(texts[2], "영화", "영화"), piece(texts[2], "볼까", "보다")], [{ patternId: "ko-shall", start: 3, end: 5 }]),
    ],
    [],
    new Map([["ko-shall", "〜しようか"]]),
    { now, maxNodes: 50 },
  );
  assert.deepEqual(net.sentences[0].path, ["word:오늘", "word:같이", "word:공부하다", "form:ko-shall"]);
  assert.deepEqual(net.sentences[1].path, ["word:내일", "word:가다", "form:ko-shall"]);
  const edge = (x, y) => net.edges.find((e) => (e.a === x && e.b === y) || (e.a === y && e.b === x));
  assert.equal(edge("word:공부하다", "form:ko-shall").phrase, "공부할까");
  assert.equal(edge("word:가다", "form:ko-shall").phrase, "갈까");
});

test("a way of saying made of one word is that word's point everywhere (N + 먹어 and 먹고 싶어)", () => {
  const eat = ["밥 먹어", "빵 먹어", "면 먹어"];
  const want = "피자 먹고 싶어";
  const net = buildNetwork(
    [
      ...eat.map((t, i) => sentence("e" + i, t, [piece(t, t[0], t[0]), piece(t, "먹어", "먹다")], [{ patternId: "ko-eat", start: 2, end: 4 }])),
      sentence("w", want, [piece(want, "피자", "피자"), piece(want, "먹고", "먹다"), piece(want, "싶어", "싶다")], [{ patternId: "ko-want", start: 4, end: 8 }]),
    ],
    [],
    new Map([["ko-eat", "食べる"], ["ko-want", "したい"]]),
    { now, maxNodes: 50 },
  );
  assert.ok(!net.nodes.some((n) => n.id === "word:먹다"));
  assert.deepEqual(net.sentences[3].path, ["word:피자", "form:ko-eat", "form:ko-want"]);
  // It is shown as the word, by its dictionary form: 피자 → 먹다 → 고 싶어.
  const eatPoint = net.nodes.find((n) => n.id === "form:ko-eat");
  assert.deepEqual([eatPoint.label, eatPoint.kind, eatPoint.patternId], ["먹다", "word", "ko-eat"]);
  assert.deepEqual(net.sentences[3].path.map((id) => net.nodes.find((n) => n.id === id).label), ["피자", "먹다", "고 싶어"]);
});

test("the learner's own sentence joins the web by dictionary form when the correction gave its pieces", () => {
  // 먹었어 never rained (only 먹고 did): by spelling it would be missed.
  const mine = "밥 먹었어";
  const pieces = [{ start: 0, end: 1, base: "밥", kind: "word" }, { start: 2, end: 5, base: "먹다", kind: "word" }];
  const edge = (net, x, y) => net.edges.find((e) => (e.a === x && e.b === y) || (e.a === y && e.b === x));
  const bySpelling = buildNetwork(seen, [{ text: mine, gloss: "", marks: [] }], forms, { now, maxNodes: 50 });
  assert.equal(edge(bySpelling, "word:밥", "word:먹다").said, false);
  const byForm = buildNetwork(seen, [{ text: mine, gloss: "", marks: [], pieces }], forms, { now, maxNodes: 50 });
  assert.equal(edge(byForm, "word:밥", "word:먹다").said, true);
  assert.deepEqual(byForm.said[0].path, ["word:밥", "word:먹다"]);
});

test("a sentence all said but one step is the one within reach; that step leads to 言ってみる", () => {
  // The learner said 영화 보고 싶어: of 같이 영화 보고 싶어 (b), only 같이 → 영화 is left.
  const mine = [{ text: "영화 보고 싶어", gloss: "", sayingId: "s1", marks: [{ patternId: "ko-want", start: 4, end: 8 }] }];
  const net = buildNetwork(seen, mine, forms, { now, maxNodes: 50 });
  const next = nearlySaid(net);
  assert.equal(next.sentence.id, "b");
  assert.deepEqual([next.a, next.b, next.phrase], ["word:같이", "word:영화", "같이 영화"]);
  assert.equal(lineHref(net, next.a, next.b, next.phrase), "/app/me/say?" + new URLSearchParams({ s: "b", p: "같이 영화", w: "영화" }));
  // Nothing said yet: nothing is one step away.
  assert.equal(nearlySaid(buildNetwork(seen, [], forms, { now, maxNodes: 50 })), null);
});

test("lately said: the lines a sentence of the last days said first, never ones said before", () => {
  const want = (text) => [{ patternId: "ko-want", start: text.indexOf("고 싶어"), end: text.length }];
  const old = { text: "영화 보고 싶어", gloss: "", sayingId: "s1", at: now - 30 * DAY, marks: want("영화 보고 싶어") };
  const fresh = { text: "같이 영화 보고 싶어", gloss: "", sayingId: "s2", at: now - DAY, marks: want("같이 영화 보고 싶어") };
  // Newest first, as the loader gives them. 영화 보고 and 보고 싶어 were said a month ago: only 같이 영화 is new.
  const net = buildNetwork(seen, [fresh, old], forms, { now, maxNodes: 50 });
  assert.deepEqual(latelySaid(net, { now }), [{ phrase: "같이 영화", sayingId: "s2" }]);
  // The older sentence alone is too long ago to be lately; within its days, its lines are in the order said.
  const before = buildNetwork(seen, [old], forms, { now, maxNodes: 50 });
  assert.deepEqual(latelySaid(before, { now }), []);
  assert.deepEqual(latelySaid(before, { now, days: 60 }), [{ phrase: "영화 보고", sayingId: "s1" }, { phrase: "보고 싶어", sayingId: "s1" }]);
});

test("often heard: the line bathed in most and not said yet, when no sentence is one step away", () => {
  // 보다 → 고 싶어 is in one sentence, 먹다 → 고 싶어 in two once 피자 먹고 싶어 has rained too.
  const c = "피자 먹고 싶어";
  const more = [...seen, sentence("c", c, [piece(c, "피자", "피자"), piece(c, "먹고", "먹다"), piece(c, "싶어", "싶다")], [{ patternId: "ko-want", start: c.indexOf("고 싶어"), end: c.length }])];
  const net = buildNetwork(more, [], forms, { now, maxNodes: 50 });
  const heard = oftenHeard(net);
  assert.deepEqual([heard.a, heard.b, heard.phrase, heard.times], ["word:먹다", "form:ko-want", "먹고 싶어", 2]);
  assert.ok(["a", "c"].includes(heard.sentence.id));
  // Once said, it is no longer waiting; nothing else was heard twice.
  const mine = [{ text: "밥 먹고 싶어", gloss: "", marks: [{ patternId: "ko-want", start: 3, end: 7 }] }];
  assert.equal(oftenHeard(buildNetwork(more, mine, forms, { now, maxNodes: 50 })), null);
});
