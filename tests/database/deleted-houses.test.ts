import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { addCompany, addPerson, must, newHouse, site, sql, type TestPerson } from "./people";

let ann: TestPerson, admin: TestPerson, bob: TestPerson, company: string;
beforeAll(async () => {
  company = (await addCompany()).id;
  [ann, admin, bob] = [await addPerson(company), await addPerson(company, "admin"), await addPerson((await addCompany()).id)];
});
const setDeleted = (who: TestPerson, id: string, deleted: boolean) => who.db.from("houses").update({ deleted_at: deleted ? new Date().toISOString() : null }).eq("id", id).select("id");
const bill = (id = randomUUID()) => ({ id, revision: 0, date: "2026-10-01", vendorName: "Home Depot", description: "", cents: 1_000, category: null, status: "Done", note: "", payments: [] });
const age = (id: string, days: number) => sql(`set session_replication_role = replica; update public.houses set deleted_at = now() - interval '${days} days' where id = '${id}'`);

describe("a deleted house", () => {
  it("changes for nobody, whichever way they try", async () => {
    const { id } = await newHouse(ann.db, "");
    const first = bill();
    await must(ann.db.rpc("save_bill", { house: id, bill: first, save: randomUUID() }).then((answer) => ({ ...answer, data: true })));
    await must(setDeleted(ann, id, true));
    for (const { db } of [ann, admin]) {
      const tries = [
        db.rpc("save_house", { house: id, changes: { arv: 1 }, is_new: false }), db.from("houses").update({ budget: 5 }).eq("id", id).select("id"),
        db.rpc("save_bill", { house: id, bill: bill(), save: randomUUID() }), db.from("bills").update({ note: "x" }).eq("id", first.id).select("id"),
        db.from("draws").insert({ house_id: id, number: 1 }).select("number"),
      ];
      for (const answer of await Promise.all(tries)) expect(answer.error).not.toBeNull();
    }
    expect(sql(`select budget is null and deal ->> 'arv' = '389000' from public.houses where id = '${id}'`)).toBe("t");
  });

  it("comes back for students and admins of its own company, and for nobody else", async () => {
    const { id } = await newHouse(ann.db, "");
    for (const who of [ann, admin]) {
      await must(setDeleted(who, id, true));
      expect((await must(setDeleted(bob, id, false))).length).toBe(0);
      expect((await must(site().from("houses").select("deleted_at").eq("id", id).single())).deleted_at).not.toBeNull();
      expect(await must(setDeleted(who, id, false))).toHaveLength(1);
      expect((await must(site().from("houses").select("deleted_at").eq("id", id).single())).deleted_at).toBeNull();
    }
    expect((await must(ann.db.rpc("save_house", { house: id, changes: { arv: 2 }, is_new: false }))).length).toBe(1);
  });

  it("can be restored on day 29 and not on day 31", async () => {
    const [early, late] = [await newHouse(ann.db, "Early"), await newHouse(ann.db, "Late")];
    age(early.id, 29);
    age(late.id, 31);
    expect(await must(setDeleted(ann, early.id, false))).toHaveLength(1);
    expect((await setDeleted(ann, late.id, false)).error?.message).toContain("more than 30 days");
  });
});

it("a company past its 30 days stays deleted, and files are only listed for one that is", async () => {
  const { id } = await addCompany();
  const path = `${id}/${randomUUID()}/x.pdf`;
  await must(site().storage.from("receipts").upload(path, new Blob(["%PDF-"], { type: "application/pdf" })));
  const listed = async () => (await must(site().rpc("cleanup_list_files", { company: id }))).length;
  const deleted = (days: number) => site().from("companies").update({ deleted_at: new Date(Date.now() - days * 86_400_000).toISOString() }).eq("id", id).select("id");
  expect(await listed()).toBe(0);
  await must(deleted(29));
  expect(await listed()).toBe(0);
  await must(admin.db.rpc("admin_restore_company", { company: id }).then((answer) => ({ ...answer, data: true })));
  await must(deleted(31));
  expect(await listed()).toBe(1);
  expect((await admin.db.rpc("admin_restore_company", { company: id })).error?.message).toContain("more than 30 days");
  await must(site().storage.from("receipts").remove([path]));
  await must(site().from("companies").delete().eq("id", id).select("id"));
});
