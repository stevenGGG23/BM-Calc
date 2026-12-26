import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { billMath, totalsOf, type Book } from "@/lib/expenses";
import { addCompany, addPerson, must, newHouse, site, sql, stranger, type Db, type TestPerson } from "./people";

let ann: TestPerson, amy: TestPerson, bob: TestPerson, admin: TestPerson;
let annCompany: string, house: string, bobHouse: string;
const photo = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], { type: "image/jpeg" });

const pay = (cents: number, more: object = {}) => ({ id: randomUUID(), refund: false, received: true, date: "2026-10-02", cents, method: "Zelle", detail: "", draw: null, note: "", ...more });
const newBill = (cents: number, more: object = {}) => ({
  id: randomUUID(), revision: 0, date: "2026-10-01", vendorName: "Home Depot", description: "Lumber", cents, category: null, status: "Done", note: "", payments: [] as object[], ...more,
});
const save = (db: Db, to: string, bill: object, id = randomUUID()) => db.rpc("save_bill", { house: to, bill: bill as never, save: id });
const book = async (db: Db, of = house) => (await must(db.rpc("expense_book", { house: of }))) as unknown as Book;

async function addReceipt(who: TestPerson, company: string, to: string, bill: string, age = "") {
  const id = randomUUID();
  const path = `${company}/${to}/${id}.jpg`;
  await must(who.db.storage.from("receipts").upload(path, photo));
  await must(who.db.from("receipts").insert({ id, house_id: to, bill_id: bill, path, name: "a.jpg", type: "image/jpeg", bytes: 4 }).select());
  if (age) sql(`update storage.objects set created_at = now() - interval '${age}' where name = '${path}'`);
  return { id, path };
}
const fileExists = (path: string) => sql(`select count(*) from storage.objects where name = '${path}'`) === "1";

beforeAll(async () => {
  annCompany = (await addCompany()).id;
  const bobCompany = (await addCompany()).id;
  [ann, amy, bob, admin] = await Promise.all([addPerson(annCompany), addPerson(annCompany), addPerson(bobCompany), addPerson((await addCompany()).id, "admin")]);
  house = (await newHouse(ann.db, "12 Oak St")).id;
  bobHouse = (await newHouse(bob.db, "9 Elm St")).id;
});

describe("saving a bill", () => {
  it("the four bills from the spec come back with the same totals", async () => {
    const { id } = await newHouse(ann.db, "Spec House");
    await must(ann.db.from("houses").update({ budget: 2_000_000 }).eq("id", id).select("id"));
    for (const bill of [
      newBill(600_000, { payments: [pay(480_000)] }),
      newBill(150_000, { payments: [pay(150_000)] }),
      newBill(43_790, { payments: [pay(43_790), pay(43_790, { refund: true })] }),
      newBill(850_000, { payments: [pay(300_000, { draw: 1 }), pay(125_000, { draw: 2 }), pay(325_000, { draw: 2 })] }),
    ]) await must(save(ann.db, id, bill));
    const found = await book(amy.db, id);
    expect(found.budget).toBe(2_000_000);
    expect(totalsOf(found.bills)).toEqual({ totalBills: 1_600_000, paid: 1_380_000, stillOwe: 220_000, refundDue: 0 });
    expect(billMath(found.bills[2])).toMatchObject({ net: 0, paid: 0 });
  });

  it("the same save twice adds it once, and an old version cannot write over a newer one", async () => {
    const bill = newBill(1_000, { payments: [pay(500)] });
    const id = randomUUID();
    await must(save(ann.db, house, bill, id));
    await must(save(ann.db, house, bill, id));
    expect((await book(ann.db)).bills.filter((each) => each.id === bill.id)).toMatchObject([{ revision: 1, payments: [{ cents: 500 }] }]);
    await must(save(amy.db, house, { ...bill, revision: 1, cents: 2_000, payments: [] }));
    expect((await save(ann.db, house, { ...bill, revision: 1, cents: 3_000 })).error?.message).toContain("Someone else changed this bill");
    expect((await book(ann.db)).bills.find((each) => each.id === bill.id)).toMatchObject({ cents: 2_000, revision: 2, payments: [] });
  });

  it("is all or nothing", async () => {
    const bill = newBill(1_000, { payments: [pay(500), pay(0)] });
    expect((await save(ann.db, house, bill)).error).not.toBeNull();
    expect((await book(ann.db)).bills.some((each) => each.id === bill.id)).toBe(false);
  });

  it("refuses anything as long as a card number", async () => {
    expect((await save(ann.db, house, newBill(100, { payments: [pay(100, { method: "Card", detail: "4242 4242 4242 4242" })] }))).error).not.toBeNull();
  });
});

describe("stores and subs", () => {
  it("one store is one line however it is typed, and a merged name is remembered", async () => {
    for (const vendorName of ["Acme Tile", "ACME-TILE", " acme tile "]) await must(save(ann.db, house, newBill(100, { vendorName })));
    await must(save(ann.db, house, newBill(100, { vendorName: "AT" })));
    const named = (list: Book, name: string) => list.vendors.filter((vendor) => vendor.name === name);
    const before = await book(ann.db);
    expect(named(before, "Acme Tile")).toHaveLength(1);
    const [into, old] = [named(before, "Acme Tile")[0], named(before, "AT")[0]];
    await must(ann.db.rpc("merge_vendors", { old_vendor: old.id, into_vendor: into.id }));
    await must(save(ann.db, house, newBill(100, { vendorName: "at" })));
    const after = await book(ann.db);
    expect(named(after, "AT")).toEqual([]);
    expect(named(after, "Acme Tile")[0].aliases).toEqual(["AT"]);
    expect(after.bills.filter((bill) => bill.vendor === into.id)).toHaveLength(5);
  });
});

describe.each([["another company", () => bob.db], ["an admin of the site", () => admin.db], ["a stranger", () => stranger()]])("%s", (_, who) => {
  let bill: string, receipt: { id: string; path: string };
  beforeAll(async () => {
    const mine = newBill(5_000, { vendorName: "Secret Sub", payments: [pay(1_000)] });
    bill = mine.id;
    await must(save(ann.db, house, mine));
    receipt = await addReceipt(ann, annCompany, house, bill);
    await must(ann.db.from("draws").upsert({ house_id: house, number: 1, requested: 100 }).select());
  });

  it("reads nothing", async () => {
    expect((await who().rpc("expense_book", { house })).data).toBeNull();
    for (const table of ["bills", "payments", "receipts", "draws", "category_budgets"] as const) {
      const { data } = await who().from(table).select().eq("house_id", house);
      expect(data ?? [], table).toEqual([]);
    }
    expect(JSON.stringify((await who().from("vendors").select()).data ?? [])).not.toContain("Secret Sub");
    expect((await who().from("categories").select().eq("company_id", annCompany)).data ?? []).toEqual([]);
  });

  it("changes nothing", async () => {
    const before = await book(ann.db);
    const theirs = before.bills.find(({ id }) => id === bill)!;
    expect((await save(who(), house, newBill(1))).error).not.toBeNull();
    expect((await save(who(), house, { ...newBill(1), id: bill, revision: theirs.revision })).error).not.toBeNull();
    await who().from("bills").update({ total: 1, deleted_at: new Date().toISOString() }).eq("id", bill);
    await who().from("payments").delete().eq("bill_id", bill);
    await who().from("receipts").update({ deleted_at: new Date().toISOString() }).eq("id", receipt.id);
    await who().from("draws").delete().eq("house_id", house);
    await who().from("vendors").update({ name: "Mine now" }).eq("company_id", annCompany);
    await who().from("categories").delete().eq("company_id", annCompany);
    expect((await who().from("receipts").insert({ id: randomUUID(), house_id: house, bill_id: bill, path: "x", name: "x", type: "image/jpeg", bytes: 1 })).error).not.toBeNull();
    expect((await who().rpc("purge_expenses" as never, { older_than: "0" } as never)).error).not.toBeNull();
    expect(await book(ann.db)).toEqual(before);
  });

  it("opens no receipt file, and cannot make a link to one", async () => {
    const files = who().storage.from("receipts");
    expect((await files.download(receipt.path)).error).not.toBeNull();
    expect((await files.createSignedUrl(receipt.path, 60)).error).not.toBeNull();
    expect((await files.createSignedUploadUrl(`${annCompany}/${house}/${randomUUID()}.jpg`)).error).not.toBeNull();
    await files.remove([receipt.path]);
    expect(fileExists(receipt.path)).toBe(true);
  });
});

describe("a person cannot tie their own rows to another company", () => {
  it("not to its house, category or store", async () => {
    const theirs = await book(ann.db);
    expect((await save(bob.db, bobHouse, newBill(1, { category: theirs.categories[0].id }))).error).not.toBeNull();
    expect((await bob.db.from("bills").insert({ id: randomUUID(), house_id: house, billed_on: "2026-10-01", total: 1 })).error).not.toBeNull();
    expect((await bob.db.from("category_budgets").insert({ house_id: bobHouse, category_id: theirs.categories[0].id, budget: 1 })).error).not.toBeNull();
    const mine = newBill(1);
    await must(save(bob.db, bobHouse, mine));
    expect((await bob.db.from("bills").update({ vendor_id: theirs.vendors[0].id }).eq("id", mine.id)).error).not.toBeNull();
    // A receipt cannot point at someone else's file either.
    expect((await bob.db.from("receipts").insert({ id: randomUUID(), house_id: bobHouse, bill_id: mine.id, path: `${annCompany}/${house}/${randomUUID()}.jpg`, name: "x", type: "image/jpeg", bytes: 1 })).error).not.toBeNull();
  });
});

describe("a copied link", () => {
  it("stops working when its time is up", async () => {
    const bill = newBill(100);
    await must(save(ann.db, house, bill));
    const { path } = await addReceipt(ann, annCompany, house, bill.id);
    const { signedUrl } = await must(ann.db.storage.from("receipts").createSignedUrl(path, 1));
    expect((await fetch(signedUrl)).status).toBe(200);
    await new Promise((done) => setTimeout(done, 2_200));
    expect((await fetch(signedUrl)).ok).toBe(false);
  });
});

describe("someone who was disabled", () => {
  it("cannot read, save or open a file from that moment on", async () => {
    const person = await addPerson(annCompany);
    const bill = newBill(100);
    await must(save(person.db, house, bill));
    const { path } = await addReceipt(person, annCompany, house, bill.id);
    await must(admin.db.rpc("admin_disable_person", { person: person.id, disable: true }));
    expect((await person.db.rpc("expense_book", { house })).data).toBeNull();
    expect((await save(person.db, house, newBill(1))).error).not.toBeNull();
    expect((await person.db.storage.from("receipts").createSignedUrl(path, 60)).error).not.toBeNull();
  });
});

describe("deleting for good", () => {
  it("waits for undo, then gives back the files to remove", async () => {
    const bill = newBill(100);
    await must(save(ann.db, house, bill));
    const kept = await addReceipt(ann, annCompany, house, bill.id);
    await must(ann.db.from("bills").update({ deleted_at: new Date().toISOString() }).eq("id", bill.id).select("id"));
    expect((await book(ann.db)).bills.some(({ id }) => id === bill.id)).toBe(false);
    const purge = (older_than: string) => must(site().rpc("purge_expenses", { older_than, only_house: house, only_id: bill.id }));
    expect(await purge("1 hour")).toEqual([]);
    expect(await purge("0 seconds")).toEqual([{ path: kept.path }]);
    expect(await must(site().from("bills").select("id").eq("id", bill.id))).toEqual([]);
  });

  it("a file that belongs to nothing is found, and one that is in use never is", async () => {
    const bill = newBill(100);
    await must(save(ann.db, house, bill));
    const used = await addReceipt(ann, annCompany, house, bill.id, "3 days");
    const loose = `${annCompany}/${house}/${randomUUID()}.jpg`;
    await must(ann.db.storage.from("receipts").upload(loose, photo));
    const listed = async () => (await must(site().rpc("cleanup_list_loose_files"))).map(({ path }) => path);
    expect(await listed()).not.toContain(loose);
    sql(`update storage.objects set created_at = now() - interval '2 days' where name = '${loose}'`);
    expect(await listed()).toContain(loose);
    expect(await listed()).not.toContain(used.path);
  });
});
