import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { addCompany, addPerson, must, newHouse, site, sql, stranger, type TestPerson } from "./people";

/** Two companies that must never see each other, and an admin who must not see either. */
let ann: TestPerson, bob: TestPerson, amy: TestPerson, admin: TestPerson;
let annCompany: string, bobCompany: string;
let house: string, file: string;
const photo = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], { type: "image/jpeg" });

beforeAll(async () => {
  annCompany = (await addCompany()).id;
  bobCompany = (await addCompany()).id;
  [ann, amy, bob, admin] = await Promise.all([addPerson(annCompany), addPerson(annCompany), addPerson(bobCompany), addPerson((await addCompany()).id, "admin")]);
  house = (await newHouse(ann.db, "12 Oak St")).id;
  file = `${annCompany}/${randomUUID()}.jpg`;
  await must(ann.db.storage.from("receipts").upload(file, photo));
});

const stored = async () => must(site().from("houses").select("deal, deleted_at, company_id").eq("id", house).single());

describe("people in one company share its houses", () => {
  it("a partner sees and changes the same house", async () => {
    const [saved] = await must(amy.db.rpc("save_house", { house, changes: { purchasePrice: 205_000 }, is_new: false }));
    expect(saved.deal).toMatchObject({ arv: 389_000, purchasePrice: 205_000 });
    expect(saved.updated_by).toBe(amy.id);
  });

  it("two people changing different fields both keep their work", async () => {
    await Promise.all([
      must(ann.db.rpc("save_house", { house, changes: { months: 5, rehabItems: { roof: 9_000 } }, is_new: false })),
      must(amy.db.rpc("save_house", { house, changes: { beds: 3, rehabItems: { hvac: 6_500 } }, is_new: false })),
    ]);
    expect((await stored()).deal).toMatchObject({ months: 5, beds: 3, rehabItems: { roof: 9_000, hvac: 6_500 } });
  });
});

describe.each([["another company", () => bob], ["an admin", () => admin]])("%s", (_, who) => {
  it("cannot read the house", async () => {
    expect(await must(who().db.from("houses").select().eq("id", house))).toEqual([]);
    expect((await must(who().db.from("houses").select())).filter((row) => row.company_id === annCompany)).toEqual([]);
  });

  it("cannot change it", async () => {
    const before = await stored();
    expect(await must(who().db.rpc("save_house", { house, changes: { arv: 1 }, is_new: false }))).toEqual([]);
    expect((await who().db.rpc("save_house", { house, changes: { arv: 1 }, is_new: true })).error).not.toBeNull();
    await who().db.from("houses").update({ deal: { arv: 1 } }).eq("id", house);
    await who().db.from("houses").update({ deleted_at: new Date().toISOString() }).eq("id", house);
    expect(await stored()).toEqual(before);
  });

  it("cannot delete it", async () => {
    expect((await who().db.from("houses").delete().eq("id", house)).error).not.toBeNull();
    expect((await stored()).company_id).toBe(annCompany);
  });

  it("cannot put a house into that company", async () => {
    const { error } = await who().db.from("houses").insert({ id: randomUUID(), deal: {}, company_id: annCompany } as never);
    expect(error).not.toBeNull();
  });

  it("cannot see its people or its name", async () => {
    expect(await must(who().db.from("people").select("id, name").eq("company_id", annCompany))).toEqual([]);
    expect(await must(who().db.from("companies").select("id, name").eq("id", annCompany))).toEqual([]);
  });

  it("cannot open, list, replace, remove or link to its files", async () => {
    const files = who().db.storage.from("receipts");
    expect((await files.download(file)).error).not.toBeNull();
    expect((await files.list(annCompany)).data).toEqual([]);
    expect((await files.createSignedUrl(file, 60)).error).not.toBeNull();
    expect((await files.upload(file, photo, { upsert: true })).error).not.toBeNull();
    expect((await files.upload(`${annCompany}/${randomUUID()}.jpg`, photo)).error).not.toBeNull();
    await files.remove([file]);
    expect((await ann.db.storage.from("receipts").download(file)).error).toBeNull();
  });
});

describe("even their own company has limits", () => {
  it("nobody can move a house, change its owner or erase it for good", async () => {
    expect((await ann.db.from("houses").update({ company_id: bobCompany } as never).eq("id", house)).error).not.toBeNull();
    expect((await ann.db.from("houses").delete().eq("id", house)).error).not.toBeNull();
  });

  it("nobody can change their own role, company or lock", async () => {
    for (const change of [{ role: "admin" }, { company_id: bobCompany }, { must_choose_password: false }])
      expect((await ann.db.from("people").update(change).eq("id", ann.id)).error).not.toBeNull();
    expect((await must(site().from("people").select().eq("id", ann.id).single())).role).toBe("student");
  });

  it("the 30 days start when it is deleted, whatever date is sent", async () => {
    const other = await newHouse(ann.db, "9 Elm St");
    await must(ann.db.from("houses").update({ deleted_at: "2020-01-01T00:00:00Z" }).eq("id", other.id).select());
    const { deleted_at } = await must(site().from("houses").select("deleted_at").eq("id", other.id).single());
    expect(Date.now() - Date.parse(deleted_at!)).toBeLessThan(60_000);
  });
});

describe("someone without a login", () => {
  it("can do nothing at all, even with the public key", async () => {
    const db = stranger();
    for (const table of ["houses", "people", "companies"] as const) expect((await db.from(table).select()).error, table).not.toBeNull();
    for (const call of ["my_session", "admin_overview", "admin_exists", "setup_report", "cleanup_rest"] as const) expect((await db.rpc(call)).error, call).not.toBeNull();
    expect((await db.storage.from("receipts").download(file)).error).not.toBeNull();
    const url = db.storage.from("receipts").getPublicUrl(file).data.publicUrl;
    expect((await fetch(url)).ok).toBe(false);
  });

  it("cannot sign up", async () => {
    const { data, error } = await stranger().auth.signUp({ email: `new-${randomUUID()}@example.com`, password: "quiet-harbor-52" });
    expect(error?.code).toBe("signup_disabled");
    expect(data.user).toBeNull();
  });
});

describe("the database as a whole", () => {
  it("has rules on every table and nothing open to everyone", async () => {
    expect(await must(site().rpc("setup_report"))).toMatchObject({ tablesWithoutRules: [], openToEveryone: [], publicBuckets: [], filesAreSetUp: true });
  });

  it("only lets signed-in people run what is meant for them", () => {
    const allowed = sql(`select p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace and has_function_privilege('authenticated', p.oid, 'execute') order by 1`).split("\n");
    expect(allowed.filter((name) => !name.startsWith("admin_"))).toEqual(["contact_book", "expense_book", "find_or_add_vendor", "house_progress", "merge_vendors", "my_session", "order_stages", "save_bill", "save_house"]);
    expect(allowed).not.toContain("admin_exists");
  });
});
