import { describe, expect, it } from "vitest";
import { sql } from "./people";

/**
 * These need a moment when there is exactly one admin, or none, so each one runs in its own transaction that is
 * thrown away at the end. Nothing else in the database is touched.
 */
const world = `
  begin;
  delete from public.companies where id not in (select company_id from public.people where role = 'admin');
  set local session_replication_role = replica;
  delete from public.people;
  set local session_replication_role = origin;
  insert into auth.users (id, email) values ('00000000-0000-4000-8000-000000000001', 'one@last.test'), ('00000000-0000-4000-8000-000000000002', 'two@last.test');
  insert into public.companies (id, name) values ('00000000-0000-4000-8000-00000000000c', 'Last admin test');`;
const people = (second: "admin" | "student") => `
  insert into public.people (id, company_id, name, role) values
    ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-00000000000c', 'One', 'admin'),
    ('00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-00000000000c', 'Two', '${second}');`;
const one = "id = '00000000-0000-4000-8000-000000000001'";
const run = (second: "admin" | "student", change: string) => sql(`${world}${people(second)}${change}; rollback;`);

const ways: [string, string][] = [
  ["taking the role away", `update public.people set role = 'student' where ${one}`],
  ["disabling them", `update public.people set disabled_at = now() where ${one}`],
  ["removing them", `delete from public.people where ${one}`],
  ["deleting the login in the Supabase dashboard", `delete from auth.users where ${one}`],
];
const company = "id = '00000000-0000-4000-8000-00000000000c'";

describe("there is always an admin", () => {
  it.each([...ways, ["disabling their company", `update public.companies set disabled_at = now() where ${company}`], ["deleting their company", `update public.companies set deleted_at = now() where ${company}`]])(
    "%s is refused for the last one",
    (_, change) => expect(() => run("student", change)).toThrow(/at least one active admin/),
  );
  it.each(ways)("%s is fine while there is another", (_, change) => expect(() => run("admin", change)).not.toThrow());

  it("the first-admin command works once, and refuses after that", () => {
    const make = (id: number) => `select public.make_first_admin('00000000-0000-4000-8000-00000000000${id}', 'One', 'New company ${id}')`;
    expect(() => sql(`${world}${make(1)}; rollback;`)).not.toThrow();
    expect(() => sql(`${world}${make(1)}; ${make(2)}; rollback;`)).toThrow(/An admin already exists/);
  });
});
