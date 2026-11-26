// The confirmation mail, for the people who signed up on a day the service could send no more mail: their account was
// made (unconfirmed) but no mail went out, so they are waiting for one that never comes. This sends it, the same mail
// and link the app sends (src/app/login/actions.ts resendConfirmation), counted like any other mail.
// Prints numbers only, never an address. Without --send it only counts.
//   node --env-file=.env.local --conditions=react-server scripts/resend-confirmations.mjs [--since=YYYY-MM-DD] [--send]
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import { sendLinkMail } from "../src/lib/email.ts";
import { ja } from "../src/lib/i18n/ja.ts";

const send = process.argv.includes("--send");
// The link opens the public site, whatever this machine's own address is.
const SITE = "https://polylinga.vercel.app";
const day = (ms) => new Date(ms + 9 * 3_600_000).toISOString().slice(0, 10);
const since = process.argv.find((a) => a.startsWith("--since="))?.slice(8) ?? day(Date.now());
// The app's own ceilings (src/lib/metering.ts), so the count here is the count there.
const metering = readFileSync(new URL("../src/lib/metering.ts", import.meta.url), "utf8");
const limits = metering.match(/emails: \{ user: (\d+), global: envInt\("PL_GLOBAL_EMAILS_PER_DAY", (\d+)\) \}/);
if (!limits) throw new Error("src/lib/metering.ts: the emails limits are not where they were");
const [userLimit, globalLimit] = [Number(limits[1]), Number(process.env.PL_GLOBAL_EMAILS_PER_DAY) || Number(limits[2])];

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const users = [];
for (let page = 1; page < 500; page++) {
  const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
  if (error) throw error;
  users.push(...data.users);
  if (data.users.length < 1000) break;
}
const { data: usage, error: usageError } = await db.from("pl_daily_usage").select("user_id").gte("day", since).gt("emails", 0);
if (usageError) throw usageError;
const mailed = new Set(usage.map((r) => r.user_id));
// Signed up by mail since that day, not confirmed, and never sent a mail.
const waiting = users.filter((u) => {
  const providers = u.app_metadata?.providers ?? [u.app_metadata?.provider];
  return day(new Date(u.created_at).getTime()) >= since && providers.includes("email") && !u.email_confirmed_at && !mailed.has(u.id) && u.email;
});
console.log(`  since ${since}: ${waiting.length} signed up by mail and were sent none`);
if (!send) {
  console.log("  nothing sent (add --send to send them their confirmation mail)");
  process.exit(0);
}

const t = ja.mail;
let sent = 0, failed = 0, refused = 0;
for (const u of waiting) {
  const { data: left, error } = await db.rpc("pl_consume_for", { uid: u.id, kind: "emails", user_limit: userLimit, global_limit: globalLimit });
  if (error || typeof left !== "number" || left < 0) {
    refused++;
    continue;
  }
  const { data: link, error: linkError } = await db.auth.admin.generateLink({ type: "magiclink", email: u.email });
  const hash = link?.properties?.hashed_token;
  const ok =
    !linkError &&
    hash &&
    (await sendLinkMail(u.email, {
      subject: t.confirmSubject,
      title: t.confirmTitle,
      body: t.confirmBody,
      button: t.confirmButton,
      url: `${SITE}/auth/confirm?token_hash=${encodeURIComponent(hash)}&type=magiclink&next=${encodeURIComponent("/start")}`,
      linkNote: t.linkNote,
      ignore: t.ignore,
    }));
  if (ok) sent++;
  else {
    failed++;
    await db.rpc("pl_refund_for", { uid: u.id, kind: "emails" });
  }
  // Resend takes a few requests a second.
  await new Promise((r) => setTimeout(r, 600));
}
console.log(`  sent ${sent}, could not send ${failed}, over the limit ${refused}`);
