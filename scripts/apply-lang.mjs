// Store a language learned that is being added to the library (see prepare-lang.mjs): each function's way of saying in
// that language as a published pattern (<lang>-<function>), each set's sentence in its pl_sentences column, and where
// the way of saying sits in it. A function whose answer fails the checks is skipped whole and reported; a sentence that
// fails is left out (the function still needs MIN_SETS). Applied answers are renamed to .done.json.
//   node --env-file=.env.local scripts/apply-lang.mjs --lang=de [function ids] [--dry-run]
import { existsSync, readdirSync, readFileSync, renameSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { fetchAll } from "./lib/library.mjs";
import { arg } from "./lib/usage.mjs";

const CORE = ["ja", "en", "ko", "zh"];
const MIN_SETS = 12; // three rains' worth
const MAX_WORDS = 14;
const lang = arg("lang", "");
if (!["de", "fr", "ru"].includes(lang)) {
  console.error("usage: apply-lang.mjs --lang=de|fr|ru [function ids] [--dry-run]");
  process.exit(1);
}
const dryRun = process.argv.includes("--dry-run");
const only = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const DIR = new URL(`./library/work/lang/${lang}/`, import.meta.url);
if (!existsSync(DIR)) {
  console.log(`nothing in scripts/library/work/lang/${lang}/`);
  process.exit(0);
}

const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

const files = readdirSync(DIR).filter((f) => f.endsWith(".out.json") && (!only.length || only.includes(f.replace(".out.json", ""))));
const [functions, patterns] = await Promise.all([
  fetchAll((a, b) => supabase.from("pl_functions").select("id").order("id").range(a, b)),
  fetchAll((a, b) => supabase.from("pl_patterns").select("id, lang, function_id, form").eq("lang", lang).order("id").range(a, b)),
]);
const fnIds = new Set(functions.map((f) => f.id));
const formsTaken = new Map(patterns.map((p) => [p.function_id, p.form.trim()]));

/** Problems with one sentence, or [] — where its mark is found by the app's own search (first occurrence). */
function check(text, mark) {
  const problems = [];
  if (!text) return ["empty"];
  if (text.split(/\s+/).filter(Boolean).length > MAX_WORDS) problems.push(`longer than ${MAX_WORDS} words`);
  if (!mark) return [...problems, "no mark"];
  const at = text.indexOf(mark);
  if (at === -1) problems.push(`mark "${mark}" not in it`);
  else if (text.indexOf(mark, at + 1) !== -1) problems.push(`mark "${mark}" appears more than once`);
  else if (mark.length >= text.length) problems.push("mark covers the whole sentence");
  return problems;
}

const report = { functions: 0, sentences: 0, left: 0, skipped: [] };
for (const file of files) {
  const fid = file.replace(".out.json", "");
  const work = JSON.parse(readFileSync(new URL(`${fid}.json`, DIR), "utf8"));
  const out = JSON.parse(readFileSync(new URL(file, DIR), "utf8"));
  const why = [];
  if (!fnIds.has(fid) || out.function !== fid) why.push("not this function");
  const p = out.pattern ?? {};
  if (!p.form?.trim()) why.push("no form");
  for (const l of CORE) if (!p.meaning?.[l]?.trim()) why.push(`no meaning.${l}`);
  const clash = [...formsTaken].find(([f, form]) => f !== fid && form === p.form?.trim());
  if (clash) why.push(`form "${p.form}" is already ${clash[0]}'s`);

  const seen = new Set();
  const good = [];
  for (const s of out.sentences ?? []) {
    const item = work.sentences[s.n];
    if (!item) {
      why.push(`#${s.n}: no such set`);
      continue;
    }
    if (s.skip) {
      report.left++;
      continue;
    }
    const text = String(s.text ?? "").trim();
    const problems = check(text, s.mark);
    if (seen.has(text)) problems.push("same sentence as another set");
    seen.add(text);
    if (problems.length) {
      report.skipped.push(`${fid} #${s.n} ${text}: ${problems.join("; ")}`);
      report.left++;
      continue;
    }
    const start = text.indexOf(s.mark);
    good.push({ id: item.id, text, start, end: start + s.mark.length });
  }
  const answered = new Set((out.sentences ?? []).map((s) => s.n));
  const unanswered = work.sentences.filter((s) => !answered.has(s.n)).length;
  if (unanswered) why.push(`${unanswered} sets not answered`);
  if (good.length < MIN_SETS) why.push(`only ${good.length} usable sentences (needs ${MIN_SETS})`);
  if (why.length) {
    report.skipped.push(`${fid}: ${why.join("; ")}`);
    continue;
  }

  const patternId = `${lang}-${fid}`;
  if (!dryRun) {
    let r = await supabase.from("pl_patterns").upsert({
      id: patternId,
      lang,
      function_id: fid,
      form: p.form.trim(),
      examples: p.examples?.trim() || null,
      meaning: Object.fromEntries(CORE.map((l) => [l, p.meaning[l].trim()])),
      status: "approved",
      source: "claude",
    });
    if (r.error) throw new Error(`${fid} pattern: ${r.error.message}`);
    for (const g of good) {
      r = await supabase.from("pl_sentences").update({ [lang]: g.text }).eq("id", g.id);
      if (r.error) throw new Error(`${fid} sentence: ${r.error.message}`);
    }
    r = await supabase.from("pl_sentence_patterns").delete().eq("pattern_id", patternId);
    if (r.error) throw new Error(`${fid} marks: ${r.error.message}`);
    r = await supabase
      .from("pl_sentence_patterns")
      .insert(good.map((g) => ({ sentence_id: g.id, pattern_id: patternId, lang, start_index: g.start, end_index: g.end })));
    if (r.error) throw new Error(`${fid} marks: ${r.error.message}`);
    renameSync(new URL(file, DIR), new URL(`${fid}.done.json`, DIR));
  }
  formsTaken.set(fid, p.form.trim());
  report.functions++;
  report.sentences += good.length;
}

console.log(
  `${dryRun ? "[dry run] " : ""}${lang}: ${report.functions} of ${files.length} functions · ${report.sentences} sentences stored · ${report.left} sets left without one`,
);
if (report.skipped.length) console.log(`to look at (${report.skipped.length}):\n` + report.skipped.join("\n"));
