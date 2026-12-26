import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import sharp from "sharp";
import { addPerson, must, newHouse, site, sql, type TestPerson } from "../database/people";
import { expect, field, open, savedDeals, signInAs, switchTo, test } from "./helpers";
import { expectAccessible, expectGoodLayout } from "./look";

const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: typeof name === "string" });
const banner = (page: Page) => page.getByText("This house was deleted.");
const bar = (page: Page) => page.locator(".house-bar-state");
const headers = { Origin: "http://localhost:3100" };
const row = (id: string) => must(site().from("houses").select("deleted_at, budget").eq("id", id).single());

async function deleteFromList(page: Page, name: string) {
  await page.goto("/houses");
  await button(page, `Delete ${name}`).click();
  await page.getByRole("dialog").getByRole("textbox").fill(name);
  await button(page, "Delete house").click();
  await expect(button(page, `Delete ${name}`)).toHaveCount(0);
}

/** A house with a budget, a bill, a payment and a receipt photo that was really uploaded. */
async function fullHouse(page: Page, who: TestPerson, address: string) {
  const { id } = await newHouse(who.db, address);
  await must(who.db.from("houses").update({ budget: 2_000_000 }).eq("id", id).select("id"));
  const payment = { id: randomUUID(), refund: false, received: true, date: "2026-10-02", cents: 40_000, method: "Zelle", detail: "", draw: 1, note: "" };
  const made = { id: randomUUID(), revision: 0, date: "2026-10-01", vendorName: "Ray's Plumbing", description: "Pipes", cents: 100_000, category: null, status: "In progress", note: "", payments: [payment] };
  await must(who.db.rpc("save_bill", { house: id, bill: made as never, save: randomUUID() }).then((answer) => ({ ...answer, data: true })));
  const photo = await sharp({ create: { width: 300, height: 400, channels: 3, background: "#e8e4da" } }).jpeg().toBuffer();
  const receipt = { house: id, bill: made.id, id: randomUUID(), type: "image/jpeg", name: "receipt.jpg" };
  const { url } = await (await page.request.post("/api/receipts", { headers, data: receipt })).json();
  expect((await page.request.put(url, { headers: { "Content-Type": "image/jpeg" }, data: photo })).ok()).toBe(true);
  expect((await page.request.put("/api/receipts", { headers, data: receipt })).ok()).toBe(true);
  return id;
}

for (const role of ["student", "admin"] as const) {
  for (const address of ["", "9 Real St"]) {
    test(`${role}: "Restore it" brings back a house ${address ? "with" : "without"} an address and everything in it`, async ({ page, context, student }) => {
      let who: TestPerson = student;
      if (role === "admin") {
        who = await addPerson(student.company.id, "admin");
        await context.clearCookies();
        await signInAs(context, who);
      }
      const id = await fullHouse(page, who, address);
      const name = address || "No address yet";
      await deleteFromList(page, name);
      await open(page, `/?house=${id}`);
      await expect(banner(page)).toBeVisible();
      await expect(bar(page)).toHaveText("Deleted");
      await expect(page.locator(".read-only")).toHaveAttribute("inert");

      // Slow enough to see the button's words change.
      await page.route(`**/api/houses/${id}`, async (route) => {
        await new Promise((done) => setTimeout(done, 700));
        await route.continue();
      });
      await button(page, "Restore it").click();
      await expect(button(page, /^Restoring/)).toBeDisabled();
      await expect(page.getByText("This house is back, with its numbers, bills, payments, receipts and budget.")).toBeVisible();
      await expect(banner(page)).toHaveCount(0);
      await expect(bar(page)).toHaveText("Saved");
      await page.unroute(`**/api/houses/${id}`);
      expect((await row(id)).deleted_at).toBeNull();

      // It can be changed again, and the list has it without loading the page again.
      await field(page, "Purchase price").fill("123,456");
      await expect.poll(async () => (await savedDeals(student.company.id))[0]?.purchasePrice).toBe(123_456);
      await page.getByRole("link", { name: "Houses", exact: true }).click();
      await expect(button(page, `Delete ${name}`)).toBeVisible();

      const book = await (await page.request.get(`/api/expenses/${id}`)).json();
      expect(book).toMatchObject({ budget: 2_000_000, bills: [{ cents: 100_000, payments: [{ cents: 40_000 }], receipts: [{ name: "receipt.jpg" }] }] });
      const picture = await page.request.get(`/api/receipts/${book.bills[0].receipts[0].id}`);
      expect(picture.headers()["content-type"]).toBe("image/jpeg");
    });
  }
}

test("a deleted house comes back from the undo, the deleted list and the Expenses tab", async ({ page, student }) => {
  const { id } = await newHouse(student.db, "");
  await deleteFromList(page, "No address yet");
  await expect(page.getByText("No address yet was deleted.")).toBeVisible();
  await expectGoodLayout(page);
  await button(page, "Undo").click();
  await expect(page.getByText("No address yet is back, with")).toBeVisible();
  await expect(button(page, "Delete No address yet")).toBeVisible();

  await deleteFromList(page, "No address yet");
  await page.getByText("Recently deleted (1)").click();
  await button(page, "Restore No address yet").click();
  await expect(button(page, "Delete No address yet")).toBeVisible();
  await expect(page.getByText("Recently deleted")).toHaveCount(0);

  await deleteFromList(page, "No address yet");
  await page.goto(`/houses/${id}/expenses`);
  await expect(banner(page)).toBeVisible();
  await expectAccessible(page);
  await button(page, "Restore it").click();
  await expect(banner(page)).toHaveCount(0);
  await expect(button(page, /budget$/i).first()).toBeVisible();
  expect((await row(id)).deleted_at).toBeNull();
});

test("a restore that fails says so, and works the next time", async ({ page, student }) => {
  const { id } = await newHouse(student.db, "");
  await deleteFromList(page, "No address yet");
  await open(page, `/?house=${id}`);
  await page.route(`**/api/houses/${id}`, (route) => route.abort());
  await button(page, "Restore it").click();
  await expect(page.getByText("It was not restored. There is no connection.")).toBeVisible();
  await expectGoodLayout(page);
  await page.unroute(`**/api/houses/${id}`);
  await button(page, "Restore it").click();
  await expect(banner(page)).toHaveCount(0);
});

test("a house deleted by someone else while it is open turns read-only, and loses nothing", async ({ page, student }) => {
  const { id } = await newHouse(student.db, "4 Shared St");
  await open(page, `/?house=${id}`);
  await must(student.db.from("houses").update({ deleted_at: new Date().toISOString() }).eq("id", id).select("id"));
  await field(page, "Purchase price").fill("222,222");
  await expect(banner(page)).toBeVisible();
  await expect(bar(page)).toHaveText("Deleted");
  expect((await savedDeals(student.company.id))[0].purchasePrice).not.toBe(222_222);
  await switchTo(page, /Rehab/);
  await expect(banner(page)).toBeVisible();
  await button(page, "Restore it").click();
  await expect(bar(page)).toHaveText("Saved");
  // What was typed a moment too late is saved after all.
  await expect.poll(async () => (await savedDeals(student.company.id))[0].purchasePrice).toBe(222_222);
});

test("the site refuses changes to a deleted house, other companies, and anything past 30 days", async ({ page, student }, { project }) => {
  test.skip(project.name !== "laptop", "The same in every browser.");
  const id = await fullHouse(page, student, "");
  await must(student.db.from("houses").update({ deleted_at: new Date().toISOString() }).eq("id", id).select("id"));
  const send = async (path: string, method: string, data: object) => (await page.request.fetch(path, { method, headers, data })).status();
  expect(await send(`/api/houses/${id}`, "PUT", { changes: { arv: 1 }, isNew: false })).toBe(423);
  expect(await send(`/api/expenses/${id}`, "POST", { action: "set-budget", cents: 1 })).toBe(423);
  expect((await row(id)).budget).toBe(2_000_000);

  const other = await addPerson(student.company.id);
  const stranger = await newHouse(other.db, "Theirs");
  sql(`set session_replication_role = replica; update public.houses set deleted_at = now() - interval '31 days' where id = '${stranger.id}'`);
  expect(await send(`/api/houses/${stranger.id}`, "PATCH", { deleted: false })).toBe(400);
  await page.goto("/houses");
  await expect(page.getByText("Recently deleted (1)")).toBeVisible();
});

test("the daily cleanup leaves a restored house alone", async ({ page, request, student }, { project }) => {
  test.skip(project.name !== "laptop", "The same in every browser.");
  const id = await fullHouse(page, student, "");
  sql(`set session_replication_role = replica; update public.houses set deleted_at = now() - interval '29 days' where id = '${id}'`);
  expect((await page.request.patch(`/api/houses/${id}`, { headers, data: { deleted: false } })).ok()).toBe(true);
  sql(`update storage.objects set created_at = now() - interval '40 days' where name like '%/${id}/%'`);
  expect((await request.get("/api/cleanup", { headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` } })).status()).toBe(200);
  const book = await (await page.request.get(`/api/expenses/${id}`)).json();
  expect(book.bills[0].receipts).toHaveLength(1);
  expect((await page.request.get(`/api/receipts/${book.bills[0].receipts[0].id}`)).ok()).toBe(true);
});
