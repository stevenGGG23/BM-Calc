import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { addCompany, addPerson, must, newHouse, password, signIn, site, sql, stranger, unique, type Db, type TestPerson } from "./people";

let admin: TestPerson;
beforeAll(async () => {
  admin = await addPerson((await addCompany()).id, "admin", { name: "Ada Admin" });
});

const isLockedOut = async (db: Db, house: string) => {
  expect(await must(db.rpc("my_session"))).toBeNull();
  expect(await must(db.from("houses").select())).toEqual([]);
  expect((await db.rpc("save_house", { house, changes: { arv: 1 }, is_new: false })).data ?? []).toEqual([]);
  expect((await db.rpc("save_house", { house: randomUUID(), changes: { arv: 1 }, is_new: true })).error).not.toBeNull();
};

/** Everything a student could try, with made-up answers for whatever it asks. */
const calls: [string, object][] = [
  ["admin_overview", {}], ["admin_read_log", {}], ["admin_add_company", { company_name: "Mine" }], ["admin_set_plan", { new_plan: "pro" }],
  ["admin_check_email", { new_email: "a@example.com" }], ["admin_add_person", { person: randomUUID(), company: randomUUID(), person_name: "x", person_role: "admin" }],
  ...["admin_rename_company", "admin_disable_company", "admin_delete_company", "admin_restore_company"].map((name): [string, object] => [
    name, { company: randomUUID(), ...(name.includes("rename") && { new_name: "x" }), ...(name.includes("disable") && { disable: true }), ...(name.includes("delete") && { typed_name: "x" }) }]),
  ...["admin_reset_password", "admin_sign_out", "admin_remove_person"].map((name): [string, object] => [name, { person: randomUUID() }]),
  ["admin_rename_person", { person: randomUUID(), new_name: "x" }], ["admin_change_email", { person: randomUUID(), new_email: "a@example.com" }],
  ["admin_step_failed", { person: randomUUID(), step: "email" }], ["admin_disable_person", { person: randomUUID(), disable: true }], ["admin_set_role", { person: randomUUID(), new_role: "admin" }],
];

describe("a student", () => {
  it("cannot run any admin action, straight from the database", async () => {
    const all = sql("select proname from pg_proc where pronamespace = 'public'::regnamespace and proname like 'admin\\_%' and proname <> 'admin_exists' order by 1").split("\n");
    expect(calls.map(([name]) => name).sort()).toEqual(all);
    const student = await addPerson((await addCompany()).id);
    for (const [name, values] of calls) expect((await student.db.rpc(name as never, values as never)).error, name).toMatchObject({ code: "42501" });
  });
});

describe("an admin", () => {
  it("needs only an email and a password", async () => {
    const db = await signIn(admin.email);
    expect(await must(db.rpc("admin_overview"))).toMatchObject({ plan: expect.any(String) });
    expect(await must(db.from("companies").select("id"))).toHaveLength(1);
    // No rule or function asks about an authenticator app any more, so none can lock someone out.
    expect(sql("select proname from pg_proc where pronamespace in ('public'::regnamespace, 'private'::regnamespace) and prosrc ~ 'aal|mfa'")).toBe("");
    expect(sql("select count(*) from pg_policies where concat(qual, with_check) ~ 'aal|mfa'")).toBe("0");
  });

  it("can do nothing before choosing their own password", async () => {
    const early = await addPerson((await addCompany()).id, "admin", { must_choose_password: true });
    expect((await early.db.rpc("admin_overview")).error?.code).toBe("42501");
    expect(await must(early.db.from("companies").select("id"))).toEqual([]);
    expect(await must(early.db.rpc("my_session"))).toMatchObject({ role: "admin", mustChoosePassword: true });
  });

  it("sees people and storage, and no deals", async () => {
    const company = await addCompany();
    const student = await addPerson(company.id);
    await newHouse(student.db, "77 Secret Lane");
    const overview = await must(admin.db.rpc("admin_overview"));
    expect(JSON.stringify(overview)).toContain(student.email);
    expect(JSON.stringify(overview)).not.toContain("Secret Lane");
  });

  it("everything done is in the log, with who and when", async () => {
    const id = await must(admin.db.rpc("admin_add_company", { company_name: unique("Logged") }));
    await must(admin.db.rpc("admin_rename_company", { company: id, new_name: unique("Renamed") }));
    const [last, before] = await must(admin.db.rpc("admin_read_log"));
    expect(last.what).toMatch(/^Renamed the company Logged-\w+ to Renamed-\w+$/);
    expect(before.what).toMatch(/^Added the company Logged-/);
    expect(last.who).toBe(`Ada Admin (${admin.email})`);
    expect(Date.now() - Date.parse(last.at)).toBeLessThan(60_000);
  });
});

describe("someone who still has a temporary password", () => {
  it("cannot reach any house before choosing their own", async () => {
    const person = await addPerson((await addCompany()).id, "student", { must_choose_password: true });
    expect(await must(person.db.from("houses").select())).toEqual([]);
    expect((await person.db.rpc("save_house", { house: randomUUID(), changes: { arv: 1 }, is_new: true })).error).not.toBeNull();
    expect((await person.db.rpc("password_was_chosen", { person: person.id })).error).not.toBeNull();
  });
});

describe("kicked out right away, with a sign-in that was working a moment ago", () => {
  const cases: [string, (person: TestPerson, company: string) => Promise<unknown>][] = [
    ["signed out", (person) => must(admin.db.rpc("admin_sign_out", { person: person.id }))],
    ["disabled", (person) => must(admin.db.rpc("admin_disable_person", { person: person.id, disable: true }))],
    ["removed", (person) => must(admin.db.rpc("admin_remove_person", { person: person.id }))],
    ["given a new password", (person) => must(admin.db.rpc("admin_reset_password", { person: person.id }))],
    ["in a company that was disabled", (_, company) => must(admin.db.rpc("admin_disable_company", { company, disable: true }))],
    ["in a company that was deleted", async (_, company) => {
      const { name } = await must(site().from("companies").select("name").eq("id", company).single());
      await must(admin.db.rpc("admin_delete_company", { company, typed_name: name }));
    }],
  ];
  it.each(cases)("%s", async (_, act) => {
    const company = (await addCompany()).id;
    const person = await addPerson(company);
    const { id } = await newHouse(person.db, "1 First St");
    await must(person.db.storage.from("receipts").upload(`${company}/a.pdf`, new Blob(["%PDF-"], { type: "application/pdf" })));
    await act(person, company);
    await isLockedOut(person.db, id);
    expect((await person.db.storage.from("receipts").download(`${company}/a.pdf`)).error).not.toBeNull();
    expect((await person.db.auth.refreshSession()).error).not.toBeNull();
    // The house is still there for the rest of the company.
    expect((await must(site().from("houses").select("id").eq("id", id))).length).toBe(1);
  });

  it("disabled people stay out after signing in again, and get back in when enabled", async () => {
    const person = await addPerson((await addCompany()).id);
    const { id } = await newHouse(person.db, "1 First St");
    await must(admin.db.rpc("admin_disable_person", { person: person.id, disable: true }));
    const again = await signIn(person.email);
    await isLockedOut(again, id);
    await must(admin.db.rpc("admin_disable_person", { person: person.id, disable: false }));
    expect(await must((await signIn(person.email)).from("houses").select("id"))).toEqual([{ id }]);
  });

  it("a removed person's email can be used again, and their old login is gone", async () => {
    const person = await addPerson((await addCompany()).id);
    expect((await admin.db.rpc("admin_check_email", { new_email: person.email.toUpperCase() })).error?.message).toContain("already belongs to");
    await must(admin.db.rpc("admin_remove_person", { person: person.id }));
    expect((await stranger().auth.signInWithPassword({ email: person.email, password })).error).not.toBeNull();
    expect((await admin.db.rpc("admin_check_email", { new_email: person.email })).error).toBeNull();
  });
});

describe("deleting a company", () => {
  it("needs its name, can be undone, and is final after 30 days", async () => {
    const { id, name } = await addCompany();
    const person = await addPerson(id);
    await newHouse(person.db, "1 First St");
    expect((await admin.db.rpc("admin_delete_company", { company: id, typed_name: "something else" })).error?.message).toContain("does not match");
    await must(admin.db.rpc("admin_delete_company", { company: id, typed_name: name }));
    await must(admin.db.rpc("admin_restore_company", { company: id }));
    expect((await must((await signIn(person.email)).from("houses").select("id"))).length).toBe(1);

    await must(admin.db.rpc("admin_delete_company", { company: id, typed_name: name }));
    await must(site().rpc("cleanup_company", { company: id }));
    expect((await must(site().from("companies").select("id").eq("id", id))).length, "too early").toBe(1);
    await must(site().from("companies").update({ deleted_at: new Date(Date.now() - 31 * 86_400_000).toISOString() }).eq("id", id).select());
    await must(site().rpc("cleanup_company", { company: id }));
    expect(await must(site().from("companies").select("id").eq("id", id))).toEqual([]);
    expect(await must(site().from("houses").select("id").eq("company_id", id))).toEqual([]);
    expect((await site().auth.admin.getUserById(person.id)).error).not.toBeNull();
  });
});

describe("wrong passwords", () => {
  it("stops after 5 from one place, whether or not the email exists", async () => {
    const keys = { email_key: randomUUID(), place_key: randomUUID() };
    const answers = await Promise.all(Array.from({ length: 8 }, () => must(site().rpc("start_sign_in", keys))));
    expect(answers.filter(Boolean).length).toBe(5);
    await must(site().rpc("finish_sign_in", { email_key: keys.email_key }));
    expect(await must(site().rpc("start_sign_in", keys))).toBe(true);
  });
});
