import { createInterface } from "node:readline/promises";
import { connect, must, setting, stop, temporaryPassword } from "./project.mjs";

/** Makes the very first admin. Everyone after that is added on the admin page, so it refuses to run twice. */
const db = connect("SUPABASE_SECRET_KEY");
if (await must(db.rpc("admin_exists"))) stop("An admin already exists, so nothing was changed. Add more people on the admin page.");

const given = process.argv.slice(2);
const terminal = createInterface({ input: process.stdin, output: process.stdout });
console.log(`This makes the first admin on ${new URL(setting("SUPABASE_URL")).host}`);
const ask = async (question, answer) => (answer ?? (await terminal.question(question))).trim();
const name = await ask("Your name: ", given[0]);
const email = (await ask("Your email: ", given[1])).toLowerCase();
const company = await ask("Your company name: ", given[2]);
terminal.close();
if (!name || !company || !/^\S+@\S+\.\S+$/.test(email)) stop("A name, an email and a company name are all needed. Nothing was changed.");

const password = temporaryPassword();
const { user } = await must(db.auth.admin.createUser({ email, password, email_confirm: true }));
const { error } = await db.rpc("make_first_admin", { person: user.id, person_name: name, company_name: company });
if (error) {
  // Without this, a login that belongs to nobody would be left behind.
  await db.auth.admin.deleteUser(user.id);
  stop(error.message);
}
console.log(`
Done. Sign in on the site with:
  Email: ${email}
  Temporary password: ${password}

This password is not shown again. You choose your own when you sign in,
and then set up an authenticator app on your phone.
`);
