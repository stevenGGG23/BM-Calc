import "server-only";
import type { AuthError, SupabaseClient } from "@supabase/supabase-js";
import { id, Problem, run, text } from "./api";
import type { Database } from "./database.types";
import { newPasswordProblem } from "./new-password";

interface Tools {
  body: Record<string, unknown>;
  /** The admin's own connection. The database checks again that they are an admin, and writes the log. */
  db: SupabaseClient<Database>;
  /** The secret key, for the two things only Supabase Auth can do: logins and passwords. */
  site: SupabaseClient<Database>;
}

function name(value: unknown, what: string): string {
  const found = text(value);
  if (!found) throw new Problem(`Type ${what}.`);
  return found;
}

function email(value: unknown): string {
  const found = text(value, 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(found)) throw new Problem("Type a full email address, like name@example.com.");
  return found;
}

/** It works until they replace it, so it has to be as hard to guess as their own. */
function temporaryPassword(value: unknown, person: { name: string; email: string }): string {
  const password = typeof value === "string" ? value : "";
  const problem = newPasswordProblem(password, person);
  if (problem) throw new Problem(`Temporary password: ${problem}`);
  return password;
}

const role = (value: unknown) => (value === "admin" ? "admin" : "student");

/** Words for the few things Supabase Auth refuses that an admin can fix. */
function refused(error: AuthError): Problem {
  if (error.code === "email_exists") return new Problem("That email already belongs to someone.");
  if (error.code === "weak_password") return new Problem("That temporary password is too easy to guess. Make a longer one.");
  if (error.code === "email_address_invalid" || error.code === "validation_failed") return new Problem("That email address does not work. Check the spelling.");
  return new Problem("Supabase did not accept that. Try again in a minute.", 502);
}

/** Everything the admin page can do. Each one is a function in supabase/migrations that checks the admin itself. */
export const adminActions = {
  "add-company": async ({ body, db }: Tools) => ({ id: await run(db.rpc("admin_add_company", { company_name: name(body.name, "a name for the company") })) }),

  "rename-company": async ({ body, db }: Tools) =>
    run(db.rpc("admin_rename_company", { company: id(body.company), new_name: name(body.name, "a name for the company") })),

  "disable-company": async ({ body, db }: Tools) => run(db.rpc("admin_disable_company", { company: id(body.company), disable: body.disable === true })),

  "delete-company": async ({ body, db }: Tools) => run(db.rpc("admin_delete_company", { company: id(body.company), typed_name: text(body.typedName) })),

  "restore-company": async ({ body, db }: Tools) => run(db.rpc("admin_restore_company", { company: id(body.company) })),

  "add-person": async ({ body, db, site }: Tools) => {
    const person = { person_name: name(body.name, "the person's name"), company: id(body.company), person_role: role(body.role) };
    const address = email(body.email);
    const login = { email: address, password: temporaryPassword(body.password, { name: person.person_name, email: address }), email_confirm: true };
    await run(db.rpc("admin_check_email", { new_email: login.email }));
    const { data, error } = await site.auth.admin.createUser(login);
    if (error) throw refused(error);
    try {
      await run(db.rpc("admin_add_person", { person: data.user.id, ...person }));
    } catch (problem) {
      // Without a place in a company the login is no use to anyone, so it does not stay behind.
      await site.auth.admin.deleteUser(data.user.id);
      throw problem;
    }
    return { id: data.user.id };
  },

  "edit-person": async ({ body, db, site }: Tools) => {
    const person = id(body.person);
    const newEmail = email(body.email);
    await run(db.rpc("admin_rename_person", { person, new_name: name(body.name, "the person's name") }));
    const { data } = await site.auth.admin.getUserById(person);
    if (data.user?.email === newEmail) return;
    await run(db.rpc("admin_change_email", { person, new_email: newEmail }));
    const { error } = await site.auth.admin.updateUserById(person, { email: newEmail, email_confirm: true });
    if (!error) return;
    await run(db.rpc("admin_step_failed", { person, step: "email" }));
    throw refused(error);
  },

  "reset-password": async ({ body, db, site }: Tools) => {
    const person = id(body.person);
    // Only the last part of this can change a password, and the database checks the admin before it.
    const [{ data: them }, { data: login }] = await Promise.all([site.from("people").select("name").eq("id", person).maybeSingle(), site.auth.admin.getUserById(person)]);
    const password = temporaryPassword(body.password, { name: them?.name ?? "", email: login.user?.email ?? "" });
    await run(db.rpc("admin_reset_password", { person }));
    const { error } = await site.auth.admin.updateUserById(person, { password });
    if (!error) return;
    await run(db.rpc("admin_step_failed", { person, step: "password" }));
    throw refused(error);
  },

  "sign-out": async ({ body, db }: Tools) => run(db.rpc("admin_sign_out", { person: id(body.person) })),

  "disable-person": async ({ body, db }: Tools) => run(db.rpc("admin_disable_person", { person: id(body.person), disable: body.disable === true })),

  "set-role": async ({ body, db }: Tools) => run(db.rpc("admin_set_role", { person: id(body.person), new_role: role(body.role) })),

  "remove-person": async ({ body, db }: Tools) => run(db.rpc("admin_remove_person", { person: id(body.person) })),

  "set-plan": async ({ body, db }: Tools) => run(db.rpc("admin_set_plan", { new_plan: body.plan === "pro" ? "pro" : "free" })),
} satisfies Record<string, (tools: Tools) => Promise<unknown>>;

export type AdminAction = keyof typeof adminActions;
