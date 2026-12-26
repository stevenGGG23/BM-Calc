import { connect, setting } from "./project.mjs";

/** Looks at a Supabase project and says in plain words whether it is ready for the site. It changes nothing. */
const checks = [];
const check = (words, passed, fix) => checks.push({ words, passed, fix });

const url = setting("SUPABASE_URL");
const publishable = setting("SUPABASE_PUBLISHABLE_KEY");
const secret = setting("SUPABASE_SECRET_KEY");
check("The two keys are the current kind and not mixed up", publishable.startsWith("sb_publishable_") && secret.startsWith("sb_secret_"), "Copy them again from Settings > API Keys: sb_publishable_ and sb_secret_.");

const settings = await fetch(new URL("/auth/v1/settings", url), { headers: { apikey: publishable } }).then(
  (answer) => (answer.ok ? answer.json() : null),
  () => null,
);
check("The project answers", settings !== null, "Check SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY. A paused free project has to be restored in Supabase first.");
if (settings) {
  check("Public sign-up is off", settings.disable_signup === true, 'Turn off "Allow new users to sign up".');
  const others = Object.entries(settings.external ?? {}).filter(([name, on]) => on && name !== "email");
  check("Email and password is the only way in", settings.external?.email === true && others.length === 0, `Leave Email on, and turn off: ${others.map(([name]) => name).join(", ") || "nothing else"}.`);

  const { data: report, error } = await connect("SUPABASE_SECRET_KEY").rpc("setup_report");
  check("The migrations have run", !error, "Run: npx supabase db push");
  if (report) {
    check("Every table has its rules on", report.tablesWithoutRules.length === 0, `Missing on: ${report.tablesWithoutRules.join(", ")}`);
    check("Nothing is open to people who are not signed in", report.openToEveryone.length === 0, `Open: ${report.openToEveryone.join(", ")}`);
    check("File storage is there and private", report.filesAreSetUp && report.publicBuckets.length === 0, "Run: npx supabase db push, and make every bucket private.");
    check("There is an admin", report.adminExists, "Run: npm run first-admin");
  }
}
check("The daily cleanup has a password", (process.env.CRON_SECRET ?? "").length >= 16, "Set CRON_SECRET to 16 or more random characters, here and in Vercel.");

for (const { words, passed, fix } of checks) console.log(`${passed ? "OK    " : "FIX   "}${words}${passed ? "" : `\n      ${fix}`}`);
const wrong = checks.filter(({ passed }) => !passed).length;
console.log(wrong ? `\n${wrong} to fix.` : "\nEverything is ready.");
process.exitCode = wrong ? 1 : 0;
