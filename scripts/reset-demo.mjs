// Start the shared demo accounts (src/lib/demo.ts) afresh: delete them, and with them everything done there (their
// rains, memo, sentences and corrections go with the account). The next visit to /demo/<key>?lang=… makes the account
// again, as new. Only accounts marked demo in their app metadata, at the demo domain, are touched.
//   node --env-file=.env.local scripts/reset-demo.mjs [--lang=ko] [--dry-run]
import { createClient } from "@supabase/supabase-js";

const DEMO_DOMAIN = "demo.kotonoame.invalid"; // as in src/lib/demo.ts

const dryRun = process.argv.includes("--dry-run");
const lang = process.argv.find((a) => a.startsWith("--lang="))?.slice("--lang=".length) ?? null;

const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

const demo = [];
for (let page = 1; ; page++) {
  const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 1000 });
  if (error) throw new Error(error.message);
  for (const u of data.users) {
    const ours = u.app_metadata?.demo === true && u.email?.endsWith(`@${DEMO_DOMAIN}`);
    if (ours && (!lang || u.email === `demo-${lang}@${DEMO_DOMAIN}`)) demo.push(u);
  }
  if (data.users.length < 1000) break;
}

if (demo.length === 0) console.log("no demo accounts" + (lang ? ` for ${lang}` : ""));
for (const u of demo) {
  if (dryRun) {
    console.log(`would delete ${u.email}`);
    continue;
  }
  const { error } = await supabase.auth.admin.deleteUser(u.id);
  console.log(error ? `failed ${u.email}: ${error.message}` : `deleted ${u.email}`);
}
