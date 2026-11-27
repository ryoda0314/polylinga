// ことばの網: the learner's own web of words and ways of saying, as the rain has grown it. Pure helpers, kept free of
// imports so tests can load them directly (the loader is network.ts, the drawing WordNetwork.tsx).
//
// What a native speaker has and a learner grows here is not rules but company: which words come with which ways of
// saying, and with which other words (먹고 싶어, 같이 가자). So a point is a word (by its dictionary form) or a way of
// saying (by its part as it appears in sentences), and a line joins two that came together in a sentence the learner
// bathed in. Everything is in the language learned; meanings are there only for when a point is pressed.
//
// What a line is worth: two points joined can be said together (같이 먹어), and a sentence is a way along the lines
// (오늘 → 같이 → 영화 → 보다 → 고 싶어). So every line keeps how it was said, and every sentence its path; the more
// lines, the more ways through, the more the learner can say.

const DAY = 86_400_000;

/** A piece of a sentence the learner bathed in (語のまとまり, or the browser's split where there is none yet). */
export type NetPiece = { start: number; end: number; base: string; kind: "word" | "function"; meaning: string | null };
/** Where a way of saying is in that sentence. */
export type NetMark = { patternId: string; start: number; end: number };
export type SeenSentence = {
  id: string;
  text: string;
  gloss: string;
  pieces: NetPiece[];
  marks: NetMark[];
  /** How often the learner has had it, and when last (ms). */
  times: number;
  lastAt: number;
};
/** One of the learner's own corrected sentences: its text, what it means, and where the correction found ways of saying. */
export type SaidSentence = {
  text: string;
  gloss: string;
  marks: NetMark[];
  /** The saying it belongs to (its page), and when it was said (ms). */
  sayingId?: string | null;
  at?: number | null;
  /** Its pieces with their dictionary forms, when the correction gave them; without, words are found by spelling. */
  pieces?: Pick<NetPiece, "start" | "end" | "base" | "kind">[];
};

export type NetNode = {
  id: string;
  kind: "form" | "word";
  /** As it appears in the language learned: a word's dictionary form, a way of saying's usual part (고 싶어). */
  label: string;
  /** For when it is pressed: what the word means, or what the way of saying does, in the learner's language. */
  meaning: string | null;
  /** The sentences it was in. */
  weight: number;
  /** The learner has used it in a sentence of their own. */
  said: boolean;
  /**
   * For a way of saying, its pattern (its page in 自分). A way of saying made of one word (N + 먹어) is a word point,
   * named by the word's dictionary form (먹다), and keeps its pattern here.
   */
  patternId: string | null;
};
export type NetEdge = {
  a: string;
  b: string;
  /** Sentences they were in together. */
  weight: number;
  /** Together in a sentence of the learner's own: the line is solid. */
  said: boolean;
  /** First came together today: the line lights up. */
  fresh: boolean;
  /** Whole days since they last came together, so a line not met for a while is fainter (never gone). */
  daysAgo: number;
  /** How the two were said together: the shortest stretch of a sentence holding both (같이 먹어); null if only long ones. */
  phrase: string | null;
  /** Which of the two is usually said first (a or b). */
  first: string;
};
/**
 * A sentence as a way through the web: its points in the order they are said. id: the library sentence's, null for the
 * learner's own, which has sayingId instead (its page, /app/s/<id>) and when it was said (ms), where they are known.
 */
export type NetSentence = { id: string | null; text: string; gloss: string; path: string[]; sayingId?: string | null; at?: number | null };
/**
 * sentences: the ones bathed in; said: the learner's own, newest first (those that pass through two points or more).
 * pending: sentences bathed in whose words are not in the web yet (not split into 語のまとまり so far).
 */
export type Network = { nodes: NetNode[]; edges: NetEdge[]; sentences: NetSentence[]; said: NetSentence[]; pending: number };

/** The longest stretch of a sentence shown on a line as how its two points were said together. */
const PHRASE_MAX = 16;

/** Sentences of a one-word way of saying needed before that word is taken to be it everywhere. */
const ONE_WORD_FROM = 3;

/** Each point once in a row: a way through never stays on one point. */
function withoutRepeats(ids: string[]): string[] {
  return ids.filter((id, i) => id !== ids[i - 1]);
}

const formId = (patternId: string) => `form:${patternId}`;
const wordId = (base: string) => `word:${base.toLowerCase()}`;
const edgeKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

function sameDay(a: number, b: number) {
  // Days are the learner's days in Japan, as everywhere in 自分.
  const day = (ms: number) => new Date(ms + 9 * 3_600_000).toISOString().slice(0, 10);
  return day(a) === day(b);
}

/** The most common of some values, the first one met on a tie. */
function mostCommon(values: string[]): string | null {
  const count = new Map<string, number>();
  for (const v of values) count.set(v, (count.get(v) ?? 0) + 1);
  let best: string | null = null;
  for (const [v, n] of count) if (best === null || n > count.get(best)!) best = v;
  return best;
}

/**
 * Build the web from the sentences the learner bathed in and the ones they said. A line joins two points said one
 * after the other (words, and ways of saying where their part begins; the small grammar pieces between are left to the
 * ways of saying), so the lines are exactly the steps of the sentences. Only the `maxNodes` points met most are kept,
 * with the lines among them; the points of the learner's `keepSaid` latest sentences always are, so those can be
 * walked whole.
 */
export function buildNetwork(
  seen: SeenSentence[],
  said: SaidSentence[],
  forms: Map<string, string | null>,
  opts: { now: number; maxNodes: number; keepSaid?: number },
): Network {
  const labels = new Map<string, string[]>();
  const meanings = new Map<string, string[]>();
  const weight = new Map<string, number>();
  type Span = { id: string; start: number; end: number };
  const edges = new Map<string, { a: string; b: string; weight: number; aFirst: number; lastAt: number; allFirst: boolean; phrase: string | null }>();
  const surfaces = new Map<string, string>(); // a word as written in a sentence → its point
  const sentences: NetSentence[] = [];

  const join = (x: Span, y: Span, s: SeenSentence) => {
    if (x.id === y.id) return;
    const k = edgeKey(x.id, y.id);
    const e = edges.get(k) ?? { a: x.id, b: y.id, weight: 0, aFirst: 0, lastAt: 0, allFirst: true, phrase: null };
    e.weight++;
    if ((x.start <= y.start ? x.id : y.id) === e.a) e.aFirst++;
    e.lastAt = Math.max(e.lastAt, s.lastAt);
    e.allFirst = e.allFirst && s.times === 1 && sameDay(s.lastAt, opts.now);
    const phrase = s.text.slice(Math.min(x.start, y.start), Math.max(x.end, y.end)).trim();
    if (phrase.length <= PHRASE_MAX && (e.phrase === null || phrase.length < e.phrase.length)) e.phrase = phrase;
    edges.set(k, e);
  };

  // What each way of saying is called: its usual part. A word written just like one (吃 of N + 吃, 去 of N + 去) is the
  // same point, not a second one beside it.
  const known = (s: SeenSentence) => s.marks.filter((m) => forms.has(m.patternId));
  for (const s of seen) {
    for (const m of known(s)) labels.set(formId(m.patternId), [...(labels.get(formId(m.patternId)) ?? []), s.text.slice(m.start, m.end).trim()]);
  }
  const formOf = new Map<string, string>();
  for (const [id, names] of labels) formOf.set((mostCommon(names) ?? "").toLowerCase(), id);

  // Which words are a way of saying itself: those inside its part in every sentence of it (싶다 in 고 싶어, 먹다 in
  // N + 먹어). A word inside the part that changes from sentence to sentence (가다 in 갈까, 보다 in 볼까) is what the way
  // of saying is said with: it stays a point of its own, just before it. A way of saying made of one word, seen in
  // enough sentences to tell, is that word's point wherever the word turns up (먹다 in 먹고 싶어), and is shown as the
  // word, by its dictionary form: 피자 → 먹다 → 고 싶어, not 먹어.
  const within = (p: NetPiece, m: NetMark) => p.kind === "word" && p.start >= m.start && p.end <= m.end;
  const sentencesOf = new Map<string, number>();
  const insideOf = new Map<string, Map<string, number>>();
  for (const s of seen) {
    if (s.pieces.length === 0) continue;
    for (const m of known(s)) {
      const id = formId(m.patternId);
      sentencesOf.set(id, (sentencesOf.get(id) ?? 0) + 1);
      const count = insideOf.get(id) ?? new Map<string, number>();
      for (const b of new Set(s.pieces.filter((p) => within(p, m)).map((p) => p.base.toLowerCase()))) count.set(b, (count.get(b) ?? 0) + 1);
      insideOf.set(id, count);
    }
  }
  const itsOwn = new Map<string, Set<string>>();
  const oneWord = new Map<string, string[]>(); // a way of saying that is one word → that word as its pieces give it
  for (const [id, count] of insideOf) {
    const own = new Set([...count].filter(([, n]) => n === sentencesOf.get(id)).map(([b]) => b));
    itsOwn.set(id, own);
    if (own.size === 1 && (sentencesOf.get(id) ?? 0) >= ONE_WORD_FROM) {
      formOf.set([...own][0], id);
      oneWord.set(id, []);
    }
  }
  const pointOf = (base: string) => formOf.get(base.toLowerCase()) ?? wordId(base);

  for (const s of seen) {
    const marks = known(s);
    const ofForm = (p: NetPiece) => marks.some((m) => within(p, m) && itsOwn.get(formId(m.patternId))?.has(p.base.toLowerCase()));
    const words = s.pieces.filter((p) => p.kind === "word" && !ofForm(p)).sort((a, b) => a.start - b.start);
    const formSpans: Span[] = marks.map((m) => ({ id: formId(m.patternId), start: m.start, end: m.end })).sort((a, b) => a.start - b.start);
    const wordSpans: Span[] = words.map((p) => ({ id: pointOf(p.base), start: p.start, end: p.end }));
    for (const p of s.pieces) {
      const id = p.kind === "word" ? pointOf(p.base) : "";
      if (!oneWord.has(id)) continue;
      oneWord.get(id)!.push(p.base);
      if (p.meaning) meanings.set(id, [...(meanings.get(id) ?? []), p.meaning]);
    }
    for (const p of words) {
      const id = pointOf(p.base);
      if (id.startsWith("word:")) {
        labels.set(id, [...(labels.get(id) ?? []), p.base]);
        if (p.meaning) meanings.set(id, [...(meanings.get(id) ?? []), p.meaning]);
      }
      surfaces.set(s.text.slice(p.start, p.end).toLowerCase(), id);
    }
    // In the order said; where a word and a way of saying begin together (갈까), the word comes first.
    const inOrder = [...wordSpans, ...formSpans].sort((a, b) => a.start - b.start);
    for (const id of new Set(inOrder.map((x) => x.id))) weight.set(id, (weight.get(id) ?? 0) + 1);
    for (let i = 1; i < inOrder.length; i++) join(inOrder[i - 1], inOrder[i], s);
    sentences.push({ id: s.id, text: s.text, gloss: s.gloss, path: withoutRepeats(inOrder.map((x) => x.id)) });
  }

  // The learner's own sentences: which points and lines they have used. Words are found by their dictionary forms where
  // the correction gave the sentence's pieces (먹었어 is 먹다, though the rain only had 먹어); otherwise by how they were
  // written in the rain, longest first, each place once. Only points of the web count.
  const saidNodes = new Set<string>();
  const saidEdges = new Set<string>();
  const saidPaths: NetSentence[] = [];
  const written = [...surfaces.keys()].sort((a, b) => b.length - a.length);
  for (const s of said) {
    const lower = s.text.toLowerCase();
    const marks = s.marks.filter((m) => forms.has(m.patternId) && weight.has(formId(m.patternId)));
    const formSpans = marks.map((m) => ({ id: formId(m.patternId), start: m.start, end: m.end }));
    const taken: { start: number; end: number; id: string }[] = [];
    if (s.pieces?.length) {
      for (const p of s.pieces) {
        const ofForm = marks.some((m) => p.start >= m.start && p.end <= m.end && itsOwn.get(formId(m.patternId))?.has(p.base.toLowerCase()));
        const id = pointOf(p.base);
        if (p.kind === "word" && !ofForm && weight.has(id)) taken.push({ start: p.start, end: p.end, id });
      }
    } else {
      for (const w of written) {
        for (let at = lower.indexOf(w); at !== -1; at = lower.indexOf(w, at + 1)) {
          if (!taken.some((t) => at < t.end && at + w.length > t.start)) taken.push({ start: at, end: at + w.length, id: surfaces.get(w)! });
        }
      }
    }
    const words = taken.sort((a, b) => a.start - b.start).map((t) => t.id);
    const fs = formSpans.map((f) => f.id);
    for (const id of [...words, ...fs]) saidNodes.add(id);
    const path = withoutRepeats([...taken, ...formSpans].sort((a, b) => a.start - b.start).map((x) => x.id));
    for (let i = 1; i < path.length; i++) saidEdges.add(edgeKey(path[i - 1], path[i]));
    saidPaths.push({ id: null, text: s.text, gloss: s.gloss, path, sayingId: s.sayingId ?? null, at: s.at ?? null });
  }

  const latest = new Set(saidPaths.slice(0, opts.keepSaid ?? 0).flatMap((s) => s.path));
  const kept = [...weight.entries()]
    .sort((a, b) => Number(latest.has(b[0])) - Number(latest.has(a[0])) || b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, opts.maxNodes)
    .map(([id]) => id);
  const keep = new Set(kept);
  const onlyKept = (s: NetSentence): NetSentence => ({ ...s, path: withoutRepeats(s.path.filter((id) => keep.has(id))) });
  const nodes: NetNode[] = kept.map((id) => {
    const isForm = id.startsWith("form:");
    const patternId = isForm ? id.slice(5) : null;
    const word = mostCommon(oneWord.get(id) ?? []);
    return {
      id,
      kind: isForm && word === null ? "form" : "word",
      label: word ?? mostCommon(labels.get(id) ?? []) ?? id,
      meaning: (isForm && word === null ? null : mostCommon(meanings.get(id) ?? [])) ?? (isForm ? (forms.get(patternId!) ?? null) : null),
      weight: weight.get(id) ?? 0,
      said: saidNodes.has(id),
      patternId,
    };
  });
  return {
    nodes,
    edges: [...edges.entries()]
      .filter(([, e]) => keep.has(e.a) && keep.has(e.b))
      .map(([k, e]) => ({
        a: e.a,
        b: e.b,
        weight: e.weight,
        said: saidEdges.has(k),
        fresh: e.allFirst,
        daysAgo: Math.max(0, Math.floor((opts.now - e.lastAt) / DAY)),
        phrase: e.phrase,
        first: e.aFirst * 2 >= e.weight ? e.a : e.b,
      })),
    sentences: sentences.map(onlyKept),
    said: saidPaths.map(onlyKept).filter((s) => s.path.length >= 2),
    pending: 0,
  };
}

/** A point as the web settles: where it is, how it moves, its size; fx/fy hold it where a finger holds it. */
export type SimNode = { x: number; y: number; vx: number; vy: number; r: number; fx: number | null; fy: number | null };
export type SimLink = { i: number; j: number; w: number };

const CHARGE = 260; // how hard points push apart
const LINK_DISTANCE = 46; // the length a line pulls towards
const GRAVITY = 0.035; // the pull towards the middle, so the web stays together
const VELOCITY_DECAY = 0.4; // how much of its speed a point loses each step
const PADDING = 6; // room kept between two points

/** Where the points start: a spiral by their order (most met first, in the middle), so the same web starts the same. */
export function seedNodes(radii: number[]): SimNode[] {
  return radii.map((r, i) => {
    const d = 18 * Math.sqrt(i + 0.5);
    const a = i * 2.399963; // the golden angle
    return { x: d * Math.cos(a), y: d * Math.sin(a), vx: 0, vy: 0, r, fx: null, fy: null };
  });
}

/**
 * One step of the web settling, around (0, 0): points push apart, lines pull their ends to a length (weaker for a
 * point with many lines), everything drifts to the middle, and points never overlap. alpha (1 → 0) is how lively it
 * still is. The same model as d3-force, small enough to run here for a few dozen points.
 */
export function simulate(nodes: SimNode[], links: SimLink[], alpha: number): void {
  const n = nodes.length;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const a = nodes[i], b = nodes[j];
      const dx = b.x - a.x || 0.01 * (j - i);
      const dy = b.y - a.y || 0.01;
      const d2 = dx * dx + dy * dy;
      const f = (CHARGE * alpha) / d2;
      a.vx -= dx * f;
      a.vy -= dy * f;
      b.vx += dx * f;
      b.vy += dy * f;
    }
  }
  const degree = new Array<number>(n).fill(0);
  for (const l of links) {
    degree[l.i]++;
    degree[l.j]++;
  }
  for (const l of links) {
    const a = nodes[l.i], b = nodes[l.j];
    const dx = b.x + b.vx - a.x - a.vx;
    const dy = b.y + b.vy - a.y - a.vy;
    const d = Math.hypot(dx, dy) || 0.01;
    const strength = Math.min(1, 0.6 / Math.min(degree[l.i], degree[l.j])) * Math.min(1 + Math.log(l.w) * 0.3, 1.6);
    const f = ((d - LINK_DISTANCE) / d) * alpha * strength;
    const share = degree[l.i] / (degree[l.i] + degree[l.j]); // the point with more lines moves less
    b.vx -= dx * f * share;
    b.vy -= dy * f * share;
    a.vx += dx * f * (1 - share);
    a.vy += dy * f * (1 - share);
  }
  for (const p of nodes) {
    p.vx -= p.x * GRAVITY * alpha;
    p.vy -= p.y * GRAVITY * alpha;
  }
  for (const p of nodes) {
    if (p.fx !== null && p.fy !== null) {
      p.x = p.fx;
      p.y = p.fy;
      p.vx = 0;
      p.vy = 0;
    } else {
      p.vx *= 1 - VELOCITY_DECAY;
      p.vy *= 1 - VELOCITY_DECAY;
      p.x += p.vx;
      p.y += p.vy;
    }
  }
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const a = nodes[i], b = nodes[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy) || 0.01;
      const min = a.r + b.r + PADDING;
      if (d >= min) continue;
      const push = (min - d) / d / 2;
      const aHeld = a.fx !== null, bHeld = b.fx !== null;
      if (!aHeld) {
        a.x -= dx * push * (bHeld ? 2 : 1);
        a.y -= dy * push * (bHeld ? 2 : 1);
      }
      if (!bHeld) {
        b.x += dx * push * (aHeld ? 2 : 1);
        b.y += dy * push * (aHeld ? 2 : 1);
      }
    }
  }
}

/** The zoom and offset that show the whole web in a box of this size, with a margin, at most life size × 1.6. */
export function fitView(nodes: { x: number; y: number; r: number }[], width: number, height: number, margin = 36) {
  if (nodes.length === 0) return { k: 1, x: width / 2, y: height / 2 };
  const minX = Math.min(...nodes.map((p) => p.x - p.r)), maxX = Math.max(...nodes.map((p) => p.x + p.r));
  const minY = Math.min(...nodes.map((p) => p.y - p.r)), maxY = Math.max(...nodes.map((p) => p.y + p.r));
  const k = Math.min((width - 2 * margin) / Math.max(maxX - minX, 1), (height - 2 * margin) / Math.max(maxY - minY, 1), 1.6);
  return { k, x: width / 2 - ((minX + maxX) / 2) * k, y: height / 2 - ((minY + maxY) / 2) * k };
}

// ---- What the web says about the learner's own growth: nothing here is awarded, every item is something they said ----

const pairs = (path: string[]) => path.slice(1).map((b, i) => [path[i], b] as const);
const edgeOf = (net: Network) => {
  const byKey = new Map(net.edges.map((e) => [edgeKey(e.a, e.b), e]));
  return (a: string, b: string) => byKey.get(edgeKey(a, b)) ?? null;
};

/**
 * あと一歩で言える文: a sentence the learner bathed in whose steps they have all said themselves but one. That one line is
 * what is left between them and the whole sentence: something within reach, not a score. The longest such sentence
 * (most steps already theirs), the latest bathed among equals; null when there is none.
 */
export function nearlySaid(net: Network): { sentence: NetSentence; a: string; b: string; phrase: string } | null {
  const edge = edgeOf(net);
  const label = new Map(net.nodes.map((n) => [n.id, n.label]));
  let best: { sentence: NetSentence; a: string; b: string; phrase: string; steps: number } | null = null;
  for (const sentence of net.sentences) {
    const steps = pairs(sentence.path);
    if (steps.length < 2 || steps.some(([a, b]) => !edge(a, b))) continue;
    const left = steps.filter(([a, b]) => !edge(a, b)!.said);
    if (left.length !== 1) continue;
    const [a, b] = left[0];
    if (!best || steps.length > best.steps) best = { sentence, a, b, phrase: edge(a, b)!.phrase ?? `${label.get(a)} ${label.get(b)}`, steps: steps.length };
  }
  return best ? { sentence: best.sentence, a: best.a, b: best.b, phrase: best.phrase } : null;
}

/**
 * 何度も浴びて、まだ言っていない言い方: when no sentence is one step away, the line the learner has heard in the most
 * sentences (two or more) and not yet said, with one of those sentences. Null when there is none.
 */
export function oftenHeard(net: Network): { sentence: NetSentence; a: string; b: string; phrase: string; times: number } | null {
  const holds = (s: NetSentence, e: NetEdge) => pairs(s.path).some(([x, y]) => edgeKey(x, y) === edgeKey(e.a, e.b));
  let best: { sentence: NetSentence; a: string; b: string; phrase: string; times: number } | null = null;
  for (const e of net.edges) {
    if (e.said || !e.phrase || e.weight < 2 || (best && e.weight <= best.times)) continue;
    const sentence = net.sentences.find((s) => s.id && holds(s, e) && s.text.includes(e.phrase!));
    if (sentence) best = { sentence, a: e.first, b: e.first === e.a ? e.b : e.a, phrase: e.phrase, times: e.weight };
  }
  return best;
}

/**
 * さいきん言えるようになった: the lines the learner said for the first time, in a sentence of their own of the last `days`
 * days (how the two points are said together), newest first, each leading to that sentence. A line already said in an
 * older sentence is not new, however lately it was said again.
 */
export function latelySaid(net: Network, opts: { now: number; days?: number; max?: number }): { phrase: string; sayingId: string | null }[] {
  const edge = edgeOf(net);
  const since = opts.now - (opts.days ?? 14) * DAY;
  const known = new Set<string>();
  const firsts: { phrase: string; sayingId: string | null }[][] = [];
  // Oldest first, so each line is found in the sentence that said it first.
  for (const s of [...net.said].reverse()) {
    const mine: { phrase: string; sayingId: string | null }[] = [];
    for (const [a, b] of pairs(s.path)) {
      const k = edgeKey(a, b);
      if (known.has(k)) continue;
      known.add(k);
      const phrase = edge(a, b)?.phrase;
      if (phrase && (s.at ?? 0) >= since) mine.push({ phrase, sayingId: s.sayingId ?? null });
    }
    firsts.unshift(mine);
  }
  const out: { phrase: string; sayingId: string | null }[] = [];
  for (const x of firsts.flat()) if (!out.some((y) => y.phrase === x.phrase)) out.push(x);
  return out.slice(0, opts.max ?? 3);
}

/**
 * Where 言ってみる with a line leads (/app/me/say and its query): the bathed sentences the two points were said together
 * in, how the line is said, and what the correction is told is being tried (the line's way of saying, or between two
 * words the second one). Null when no such sentence is at hand.
 */
export function lineHref(net: Network, a: string, b: string, phrase: string): string | null {
  const together = (s: NetSentence) => pairs(s.path).some(([x, y]) => (x === a && y === b) || (x === b && y === a));
  const ids = net.sentences.flatMap((s) => (s.id && together(s) ? [s.id] : [])).slice(0, 4);
  const [first, second] = [a, b].map((id) => net.nodes.find((n) => n.id === id));
  if (ids.length === 0 || !first || !second) return null;
  const form = [first, second].find((n) => n.kind === "form") ?? [first, second].find((n) => n.patternId);
  const query = new URLSearchParams({ s: ids.join(","), p: phrase });
  if (form?.patternId) query.set("f", form.patternId);
  else query.set("w", second.label);
  return `/app/me/say?${query}`;
}
