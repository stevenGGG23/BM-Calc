import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import type { ContactBook } from "@/lib/contacts";
import { addCompany, addPerson, must, newHouse, site, stranger, type Db, type TestPerson } from "./people";

let ann: TestPerson, bob: TestPerson, admin: TestPerson, house: string;
beforeAll(async () => {
  [ann, bob, admin] = [await addPerson((await addCompany()).id), await addPerson((await addCompany()).id), await addPerson((await addCompany()).id, "admin")];
  house = (await newHouse(ann.db, "1 Oak St")).id;
});
const stages = async (db: Db, of = house) => must(db.from("stages").select("id, name, worth, done_on").eq("house_id", of).order("position"));
const contacts = async (db: Db) => (await must(db.rpc("contact_book"))) as unknown as ContactBook;
const vendor = async (db: Db, name: string) => (await must(db.rpc("find_or_add_vendor", { vendor_name: name }))) as string;
const save = (db: Db, of: string, vendorName: string) =>
  db.rpc("save_bill", { house: of, bill: { id: randomUUID(), revision: 0, date: "2026-10-01", vendorName, description: "", cents: 1_000, category: null, status: "Done", note: "", payments: [] }, save: randomUUID() });

describe("stages", () => {
  it("every new house starts with the same ten, worth 100 together", async () => {
    const found = await stages(ann.db);
    expect(found.map(({ name, worth }) => [name, worth])).toEqual([
      ["Demo", 10], ["Framing", 10], ["Rough plumbing, electrical and HVAC", 15], ["Insulation", 5], ["Drywall", 10], ["Cabinets and tile", 15], ["Paint", 10], ["Flooring", 10],
      ["Fixtures and finish work", 10], ["Final clean and inspection", 5],
    ]);
  });

  it("can be put in another order, only in their own house", async () => {
    const ids = (await stages(ann.db)).map(({ id }) => id).reverse();
    await bob.db.rpc("order_stages", { house, stage_ids: ids });
    expect((await stages(ann.db))[0].name).toBe("Demo");
    await ann.db.rpc("order_stages", { house, stage_ids: ids });
    expect((await stages(ann.db))[0].name).toBe("Final clean and inspection");
  });

  it("do not change while the house is deleted", async () => {
    const { id } = await newHouse(ann.db, "Gone");
    await must(ann.db.from("houses").update({ deleted_at: new Date().toISOString() }).eq("id", id).select("id"));
    expect((await ann.db.from("stages").update({ done_on: "2026-01-01" }).eq("house_id", id).select("id")).error).not.toBeNull();
  });
});

describe("subs and lenders", () => {
  it("a store on a bill is not a sub until someone says so, and stays the same name", async () => {
    await must(save(ann.db, house, "Home Depot").then((answer) => ({ ...answer, data: true })));
    expect(await contacts(ann.db)).toMatchObject({ subs: [], others: ["Home Depot"] });
    const id = await vendor(ann.db, "home-depot");
    await must(ann.db.from("vendors").update({ is_sub: true, trade: "Materials" }).eq("id", id).select("id"));
    const { subs, others } = await contacts(ann.db);
    expect(others).toEqual([]);
    expect(subs).toMatchObject([{ name: "Home Depot", bills: [{ cents: 1_000, address: "1 Oak St" }] }]);
  });

  it("deleting a sub keeps the bills, and merging keeps what was typed", async () => {
    const [ray, short] = [await vendor(ann.db, "Ray's Plumbing"), await vendor(ann.db, "Ray")];
    await must(save(ann.db, house, "Ray").then((answer) => ({ ...answer, data: true })));
    await must(ann.db.from("vendors").update({ is_sub: true, phone: "615-555-0142" }).eq("id", short).select("id"));
    await ann.db.rpc("merge_vendors", { old_vendor: short, into_vendor: ray });
    expect((await contacts(ann.db)).subs.find(({ id }) => id === ray)).toMatchObject({ phone: "615-555-0142", bills: [{ cents: 1_000 }] });
    await must(ann.db.from("vendors").update({ is_sub: false }).eq("id", ray).select("id"));
    expect(await must(ann.db.from("bills").select("id").eq("vendor_id", ray))).toHaveLength(1);
    expect((await ann.db.from("vendors").delete().eq("id", ray)).error).not.toBeNull();
  });

  it("refuses a Social Security or tax ID number", async () => {
    for (const note of ["SSN 123-45-6789", "12-3456789"]) expect((await ann.db.from("lenders").insert({ name: "Bank", business: "", loan_type: "", note })).error).not.toBeNull();
    expect((await ann.db.from("lenders").insert({ name: "Bank", business: "", loan_type: "", note: "Call 615-555-0142" })).error).toBeNull();
  });

  it.each([["another company", () => bob], ["an admin", () => admin]])("%s sees and changes none of it", async (_, who) => {
    const { db } = who();
    expect(await contacts(db)).toEqual({ subs: [], lenders: [], others: [] });
    expect(await stages(db)).toEqual([]);
    expect(Object.keys((await must(db.rpc("house_progress"))) as object)).not.toContain(house);
    const lender = (await must(ann.db.from("lenders").select("id")))[0].id;
    const sub = await vendor(ann.db, "Home Depot");
    expect(await must(db.from("lenders").update({ name: "x" }).eq("id", lender).select("id"))).toEqual([]);
    expect(await must(db.from("vendors").update({ phone: "x" }).eq("id", sub).select("id"))).toEqual([]);
    expect((await db.from("stages").insert({ house_id: house, name: "x", worth: 1 })).error).not.toBeNull();
    expect((await db.from("stages").delete().eq("house_id", house).select("id")).data ?? []).toEqual([]);
    expect((await must(site().from("lenders").select("name").eq("id", lender).single())).name).toBe("Bank");
  });

  it("someone without a login gets nothing", async () => {
    for (const call of ["contact_book", "house_progress"] as const) expect((await stranger().rpc(call)).error).not.toBeNull();
    for (const table of ["stages", "lenders"] as const) expect((await stranger().from(table).select("id")).data ?? []).toEqual([]);
  });
});
