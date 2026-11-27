// Write work files for adding a language learned (German, French, Russian) to sentence sets the library already has:
// for each function, its sentence sets in Japanese and English, the forms the other languages use, and the forms this
// language already uses for other functions. The writer (Claude) answers in
// scripts/library/work/lang/<lang>/<function>.out.json with the function's way of saying in that language and each
// set's sentence with it; scripts/apply-lang.mjs checks and stores them.
//   node --env-file=.env.local scripts/prepare-lang.mjs --lang=de --steps=first        # the opening ways of saying
//   node --env-file=.env.local scripts/prepare-lang.mjs --lang=de --steps=basic        # the everyday ones after them
//   node --env-file=.env.local scripts/prepare-lang.mjs --lang=de want invite          # these functions
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { fetchAll } from "./lib/library.mjs";
import { arg } from "./lib/usage.mjs";

const NAMES = { de: "German", fr: "French", ru: "Russian" };
const lang = arg("lang", "");
if (!NAMES[lang]) {
  console.error("usage: prepare-lang.mjs --lang=de|fr|ru [--steps=first,basic] [function ids]");
  process.exit(1);
}
const name = NAMES[lang];
const stepLists = arg("steps", "")
  .split(",")
  .filter(Boolean);
const named = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const steps = JSON.parse(readFileSync(new URL("./library/steps.json", import.meta.url), "utf8"));
const ids = [...new Set([...stepLists.flatMap((list) => steps[lang]?.[list] ?? []), ...named])];
if (!ids.length) {
  console.error(`no functions: name them, or list them in steps.json under "${lang}" and pass --steps`);
  process.exit(1);
}

const DIR = new URL(`./library/work/lang/${lang}/`, import.meta.url);
mkdirSync(DIR, { recursive: true });

const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

const [functions, patterns, sentences, marks] = await Promise.all([
  fetchAll((a, b) => supabase.from("pl_functions").select("id, label, position").order("id").range(a, b)),
  fetchAll((a, b) =>
    supabase.from("pl_patterns").select("id, lang, function_id, form, meaning, status").neq("status", "rejected").order("id").range(a, b),
  ),
  fetchAll((a, b) =>
    supabase.from("pl_sentences").select(`id, key, topic, ja, en, ko, zh, ${lang}`).eq("status", "approved").order("key").range(a, b),
  ),
  fetchAll((a, b) =>
    supabase.from("pl_sentence_patterns").select("sentence_id, lang, start_index, end_index").eq("lang", "en").order("sentence_id").range(a, b),
  ),
]);
const listed = JSON.parse(readFileSync(new URL("./library/functions.json", import.meta.url), "utf8"));
const briefOf = new Map(listed.map((f) => [f.id, f.brief]));
const enMark = new Map(marks.map((m) => [m.sentence_id, m]));

// Forms this language already has (published, or answered in a work file not applied yet), so each function gets
// its own construction.
const taken = patterns.filter((p) => p.lang === lang).map((p) => ({ function: p.function_id, form: p.form }));
for (const f of functions) {
  const out = new URL(`${f.id}.out.json`, DIR);
  if (!existsSync(out) || taken.some((t) => t.function === f.id)) continue;
  const form = JSON.parse(readFileSync(out, "utf8")).pattern?.form;
  if (form) taken.push({ function: f.id, form });
}

const RULES = [
  `You are adding ${name} to a language app's library for Japanese speakers. Each function (a thing people want to say, like inviting or asking the way) has one way of saying per language, and each sentence set is one everyday situation said in every language with that language's way of saying. Learners see four sentences of one way of saying at once and notice the shared part.`,
  `Choose this function's ${name} way of saying: the single most common everyday construction for it in casual speech between friends, and different from the forms other functions already use in ${name} (otherForms). "form" is a compact reusable formula with V (verb), N (noun) or A (adjective), like the forms of the other languages shown. "examples" gives 2 or 3 "base → form" pairs in ${name} separated by " · ". "meaning" explains it to a learner whose own language is ja, en, ko and zh respectively: one or two short sentences in that language saying what it expresses and any formation rule the learner needs.`,
  `For every sentence set, write the ${name} sentence: the same situation as the Japanese (the English helps), said naturally the way a native speaker would text a friend, using the way of saying. Casual register (${lang === "fr" ? "tu" : lang === "de" ? "du" : "ты"}), correct spelling${lang === "de" ? " (capitalised nouns, ä ö ü ß)" : lang === "fr" ? " (accents, elision, and a space before ? and ! as French writes it: Tu viens ?)" : " (е for ё is fine; no stress marks)"}, at most 14 words. Keep the rest of the sentence as plain as the set allows: these rain on beginners.`,
  `"mark" is the exact substring of your sentence that shows the way of saying's fixed part, copied character for character, minimal (like the English marks shown: Wanna, want to, Have you ever). It must occur exactly once in the sentence (the app finds it by searching, so not also inside another word) and never be the whole sentence.`,
  `If a set's situation cannot take the way of saying naturally, change its wording within the same situation; only if that is impossible, answer { "n": <n>, "skip": "<why>" } for it. Never write a sentence a native speaker would not say.`,
];

let written = 0;
let sets = 0;
for (const id of ids) {
  const fn = functions.find((f) => f.id === id);
  if (!fn) {
    console.log(`no function ${id}`);
    continue;
  }
  const mine = sentences.filter((s) => s.topic === id);
  const other = (l) => patterns.find((p) => p.function_id === id && p.lang === l);
  const work = {
    lang,
    function: { id, label: fn.label, brief: briefOf.get(id) ?? null },
    rules: RULES,
    answer: `{ "function": "${id}", "pattern": { "form": "", "examples": "", "meaning": { "ja": "", "en": "", "ko": "", "zh": "" } }, "sentences": [{ "n": 0, "text": "", "mark": "" } | { "n": 0, "skip": "" }] }`,
    otherLanguages: Object.fromEntries(["en", "ko", "zh"].map((l) => [l, other(l)?.form ?? null])),
    existing: other(lang) ? { form: other(lang).form, meaning: other(lang).meaning } : null,
    otherForms: taken.filter((t) => t.function !== id).map((t) => t.form),
    sentences: mine.map((s, n) => {
      const m = enMark.get(s.id);
      return {
        n,
        id: s.id,
        ja: s.ja,
        en: s.en,
        enMark: m ? s.en.slice(m.start_index, m.end_index) : null,
        ...(s[lang] ? { current: s[lang] } : {}),
      };
    }),
  };
  writeFileSync(new URL(`${id}.json`, DIR), JSON.stringify(work, null, 1) + "\n");
  written++;
  sets += mine.length;
}
console.log(`wrote ${written} work files to scripts/library/work/lang/${lang}/ · ${sets} sentence sets`);
