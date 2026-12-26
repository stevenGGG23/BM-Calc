import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import ExcelJS from "exceljs";
import { unzipSync } from "fflate";
import { PDFDocument } from "pdf-lib";
import sharp from "sharp";
import { addCompany, addPerson, must, newHouse, site, sql, type Db } from "../database/people";
import { expect, field, open as openDeal, signInAs, test, tryExample } from "./helpers";
import { expectAccessible, expectGoodLayout } from "./look";

const summary = (page: Page) => page.getByRole("region", { name: "Totals" });
const bill = (page: Page, words: string) => page.locator(".bill").filter({ hasText: words });
const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: typeof name === "string" });

async function openExpenses(page: Page, house: string) {
  await page.goto(`/houses/${house}/expenses`);
  await expect(page.locator(".page-body")).not.toHaveAttribute("inert");
}

const pay = (cents: number, more: object = {}) => ({ id: randomUUID(), refund: false, received: true, date: "2026-10-02", cents, method: "Zelle", detail: "", draw: null, note: "", ...more });
const save = (db: Db, house: string, cents: number, more: object = {}) => {
  const id = randomUUID();
  const made = { id, revision: 0, date: "2026-10-01", vendorName: "Home Depot", description: "", cents, category: null, status: "Done", note: "", payments: [] as object[], ...more };
  return must(db.rpc("save_bill", { house, bill: made as never, save: randomUUID() }).then((answer) => ({ ...answer, data: id })));
};

/** The four bills of the spec, on a house with a budget of 20,000. */
async function specHouse(db: Db, address = "12 Maple St") {
  const { id } = await newHouse(db, address);
  await must(db.from("houses").update({ budget: 2_000_000 }).eq("id", id).select("id"));
  await save(db, id, 600_000, { vendorName: "Ray's Plumbing", description: "Pipes", status: "In progress", payments: [pay(480_000, { draw: 1 })] });
  await save(db, id, 150_000, { description: "Lumber", payments: [pay(150_000, { method: "Card", detail: "Blue card" })] });
  await save(db, id, 43_790, { description: "Tile", payments: [pay(43_790), pay(43_790, { refund: true })] });
  await save(db, id, 850_000, { vendorName: "Ace Roofing", description: "New roof", payments: [pay(300_000, { draw: 1 }), pay(125_000, { draw: 2, date: "2026-12-15" }), pay(325_000, { draw: 2, date: "2027-01-10" })] });
  return id;
}

/** A photo as large as a phone takes them, with noise so it does not shrink too easily. */
const bigPhoto = async () =>
  sharp({ create: { width: 3024, height: 4032, channels: 3, background: "#e8e4da", noise: { type: "gaussian", mean: 200, sigma: 22 } } }).jpeg({ quality: 95 }).toBuffer();
async function smallPdf() {
  const pdf = await PDFDocument.create();
  pdf.addPage([300, 500]).drawText("Invoice 42", { x: 20, y: 400 });
  return Buffer.from(await pdf.save());
}
const files = async (company: string, house: string) => must(site().storage.from("receipts").list(`${company}/${house}`));

test("the four bills, typed in by hand, add up", async ({ page, student }) => {
  test.slow();
  await openDeal(page);
  await tryExample(page);
  // From a house typed in a moment ago, straight to its expenses.
  await field(page, "Property address").fill("12 Maple St");
  await page.getByRole("navigation", { name: "This house" }).getByRole("link", { name: "Expenses" }).click();
  await expect(page).toHaveURL(/\/houses\/[0-9a-f-]+\/expenses$/);
  await button(page, "Set the budget").click();
  await button(page, /^Use \$70,400, the rehab cost/).click();
  await expect(field(page, "Budget")).toHaveValue("70,400");
  await field(page, "Budget").fill("20,000");
  await button(page, "Save budget").click();
  await expect(summary(page)).toContainText("$20,000");

  const add = async (vendor: string, total: string, more: () => Promise<unknown> = async () => {}) => {
    await button(page, "Add a bill").click();
    await field(page, "Store or sub").fill(vendor);
    await field(page, "Total bill").fill(total);
    await more();
    await button(page, "Save bill").click();
    await expect(bill(page, vendor).first()).toBeVisible();
  };
  await add("Ray's Plumbing", "6,000", async () => {
    await page.getByLabel("Percent now, rest when done").check();
    await expect(page.getByText("$4,800 now and $1,200 when done")).toBeVisible();
    await field(page, "Draw (optional)").fill("1");
    await field(page, "Category").selectOption({ label: "Plumbing" });
  });
  await expect(bill(page, "Ray's Plumbing")).toContainText("Still owe 1,200");
  // Paid in full is the default, so a store receipt is a name and an amount.
  await add("Home Depot", "$1,500", () => field(page, "Draw (optional)").fill(""));
  await expect(bill(page, "Home Depot")).toContainText("Paid");
  await add("Tile Shop", "437.90");
  await bill(page, "Tile Shop").getByText("More").click();
  await button(page, "Return or refund").click();
  await expect(field(page, "Amount")).toHaveValue("437.90");
  await button(page, "Save return").click();
  await expect(bill(page, "Tile Shop")).toContainText("Refunded");
  await add("Ace Roofing", "8500", () => page.getByLabel("Not paid yet").check());
  for (const [amount, draw] of [["3,000", "1"], ["1,250", "2"], ["3,250", "2"]]) {
    await bill(page, "Ace Roofing").getByRole("button", { name: "Record payment" }).click();
    await field(page, "Amount").fill(amount);
    await field(page, "Draw (optional)").fill(draw);
    await button(page, "Save payment").click();
    await expect(page.locator(".bills")).toBeVisible();
  }
  await expect(bill(page, "Ace Roofing")).toContainText("Still owe 1,000");
  for (const amount of ["$16,000", "$13,800", "$2,200", "$4,000"]) await expect(summary(page)).toContainText(amount);
  await expect(page.getByRole("img", { name: "80 percent of the budget is used" })).toBeVisible();

  await button(page, "Draws").click();
  await expect(page.locator(".row-card").filter({ hasText: "Draw 1" })).toContainText("$7,800");
  await expect(page.locator(".row-card").filter({ hasText: "Draw 2" })).toContainText("$4,500");
  await button(page, "Edit draw 1").click();
  await field(page, "Requested from the lender").fill("8,000");
  await field(page, "Received").fill("7,800");
  await button(page, "Save draw").click();
  await expect(page.locator(".row-card").filter({ hasText: "Draw 1" })).toContainText("$8,000");

  await page.reload();
  await expect(summary(page)).toContainText("$13,800");
  expect(await must(student.db.from("bills").select("id"))).toHaveLength(4);
});

test("receipts: photos get small, PDFs stay as they are, and deleting removes the files", async ({ page, student }, { project }) => {
  test.slow();
  const house = (await newHouse(student.db, "3 Paper St")).id;
  await openExpenses(page, house);
  await button(page, "Add a bill").click();
  await field(page, "Store or sub").fill("Lowe's");
  await field(page, "Total bill").fill("99.95");
  const [photo, pdf] = [await bigPhoto(), await smallPdf()];
  expect(photo.length).toBeGreaterThan(2_000_000);
  await page.getByLabel("Choose files").setInputFiles([{ name: "IMG_1.JPG", mimeType: "image/jpeg", buffer: photo }, { name: "invoice.pdf", mimeType: "application/pdf", buffer: pdf }]);
  await button(page, "Save bill").click();
  const row = bill(page, "Lowe's");
  await expect(row.getByRole("button", { name: "2 receipts for Lowe's" })).toBeVisible({ timeout: 30_000 });

  const stored = await must(student.db.from("receipts").select("name, type, bytes, path").order("created_at"));
  expect(stored).toMatchObject([{ name: "IMG_1.jpg", type: "image/jpeg" }, { name: "invoice.pdf", type: "application/pdf", bytes: pdf.length }]);
  expect(stored[0].bytes).toBeLessThanOrEqual(320_000);
  const small = await sharp(Buffer.from(await (await must(site().storage.from("receipts").download(stored[0].path))).arrayBuffer())).metadata();
  expect(small.width, "wide enough to read small print").toBeGreaterThan(1_000);

  // Nobody without a login gets a file, not even with its address on this site.
  const address = `/api/receipts/${stored[0].path.split("/")[2].split(".")[0]}`;
  const link = (await page.request.get(address, { maxRedirects: 0 })).headers().location;
  expect(link).toContain("token=");
  expect((await page.request.get(link.split("?")[0])).ok()).toBe(false);

  if (project.name === "laptop") {
    await row.getByRole("button", { name: /2 receipts/ }).hover();
    await expect.poll(() => row.locator(".receipt-preview img").evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(500);
  }
  await row.getByRole("button", { name: /2 receipts/ }).click();
  const viewer = page.getByRole("dialog");
  await expect.poll(() => viewer.locator("img").evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(1_000);
  await expectAccessible(page);
  const [saved] = await Promise.all([page.waitForEvent("download"), viewer.getByRole("link", { name: "Download" }).click()]);
  expect(saved.suggestedFilename()).toBe("IMG_1.jpg");
  expect(readFileSync(await saved.path()).length).toBe(stored[0].bytes);
  await viewer.getByRole("button", { name: "Next receipt" }).click();
  await expect(viewer).toContainText("invoice.pdf");
  await expect(project.name === "laptop" ? viewer.locator("iframe") : viewer.getByRole("link", { name: "Open the PDF" })).toBeVisible();

  // Undo brings it back. Without undo the file itself is gone.
  await viewer.getByRole("button", { name: "Delete" }).click();
  await expect(row.getByRole("button", { name: "1 receipt for Lowe's" })).toBeVisible();
  await button(page, "Undo").click();
  await expect(row.getByRole("button", { name: /2 receipts/ })).toBeVisible();
  await row.getByText("More").click();
  await row.getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("No bills yet.")).toBeVisible();
  expect(await files(student.company.id, house)).toHaveLength(2);
  await expect.poll(async () => (await files(student.company.id, house)).length, { timeout: 20_000 }).toBe(0);
  await expect(button(page, "Undo")).toHaveCount(0);
  expect((await page.request.get(address)).status()).toBe(404);
});

test("an iPhone photo becomes a JPG that opens everywhere", async ({ page, student }) => {
  const sample = process.env.HEIC_SAMPLE ?? "";
  test.skip(!sample, "Set HEIC_SAMPLE to a real iPhone photo.");
  test.slow();
  const house = (await newHouse(student.db, "5 Phone St")).id;
  await save(student.db, house, 5_000);
  await openExpenses(page, house);
  await button(page, "No receipt for Home Depot. Add one").click();
  await page.getByRole("dialog").getByLabel("Choose files").setInputFiles({ name: "IMG_2.HEIC", mimeType: "image/heic", buffer: readFileSync(sample) });
  await expect(button(page, "1 receipt for Home Depot")).toBeVisible({ timeout: 40_000 });
  const [stored] = await must(student.db.from("receipts").select("type, bytes"));
  expect(stored.type).toBe("image/jpeg");
  expect(stored.bytes).toBeLessThanOrEqual(320_000);
});

test("when an upload fails the bill is kept, and trying again works", async ({ page, student }) => {
  const house = (await newHouse(student.db, "4 Weak Signal Rd")).id;
  await openExpenses(page, house);
  await page.route("**/storage/v1/**", (route) => route.abort());
  await button(page, "Add a bill").click();
  await field(page, "Store or sub").fill("Menards");
  await field(page, "Total bill").fill("20");
  await page.getByLabel("Choose files").setInputFiles([
    { name: "bill.pdf", mimeType: "application/pdf", buffer: await smallPdf() },
    { name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hello") },
  ]);
  await button(page, "Save bill").click();
  await expect(page.getByText("bill.pdf is not saved.")).toBeVisible();
  await expect(page.getByText("notes.txt is not a JPG, PNG, HEIC or PDF file.")).toBeVisible();
  expect(await must(student.db.from("bills").select("total"))).toEqual([{ total: 2_000 }]);
  await page.unroute("**/storage/v1/**");
  await button(page, "Try again").click();
  await expect(button(page, "1 receipt for Menards")).toBeVisible();
  await button(page, "Leave it out").click();
  await expect(page.getByText("is not saved.")).toHaveCount(0);
});

test("finding, copying, merging, and what was typed is never lost", async ({ page, student }) => {
  test.slow();
  const house = await specHouse(student.db);
  await openExpenses(page, house);
  await field(page, "Search").fill("roof");
  await expect(page.locator(".bill")).toHaveCount(1);
  await expect(summary(page)).toContainText("out of 4");
  await expect(summary(page)).toContainText("$7,500");
  await button(page, "Show all bills").click();
  await button(page, "Filters").click();
  await field(page, "Draw").selectOption({ label: "Draw 2" });
  await expect(summary(page)).toContainText("$4,500");
  await field(page, "Draw").selectOption({ label: "All" });
  await field(page, "Dates paid").selectOption({ label: "Tax year 2027" });
  await expect(summary(page)).toContainText("$3,250");
  await field(page, "Dates paid").selectOption({ label: "All" });
  await page.getByLabel("Still owe", { exact: true }).check();
  await expect(page.locator(".bill")).toHaveCount(2);
  await button(page, "Show all bills").click();
  await expect(page.locator(".bill")).toHaveCount(4);
  await field(page, "Sort").selectOption({ label: "Largest bill" });
  await expect(page.locator(".bill").first()).toContainText("Ace Roofing");

  // The same store under another name is caught, and the form survives a closed page.
  await button(page, "Add a bill").click();
  await field(page, "Store or sub").fill("HD");
  await expect(button(page, "Home Depot?")).toBeVisible();
  await field(page, "Total bill").fill("6,543.21");
  await field(page, "Description").fill("Half typed");
  await page.reload();
  await expect(page.locator(".page-body")).not.toHaveAttribute("inert");
  await button(page, "Add a bill").click();
  await expect(field(page, "Total bill")).toHaveValue("6,543.21");
  await button(page, "Save bill").click();
  await expect(bill(page, "Half typed")).toBeVisible();
  await expect(summary(page)).toContainText("Over budget by $2,543.21");

  await button(page, "Stores and subs").click();
  await button(page, "Edit HD").click();
  await field(page, "The same as another one?").selectOption({ label: "Home Depot" });
  await button(page, "Merge").click();
  await expect(page.getByText("Also HD")).toBeVisible();
  await button(page, "Bills").click();
  await expect(bill(page, "Half typed")).toContainText("Home Depot");

  await bill(page, "Half typed").getByText("More").click();
  await bill(page, "Half typed").getByRole("button", { name: "Duplicate" }).click();
  await expect(field(page, "Description")).toHaveValue("Half typed");
  await button(page, "Close").click();
  await bill(page, "Lumber").getByRole("button", { name: "Edit Home Depot" }).click();
  await field(page, "Amount").fill("1,600");
  await expect(page.getByText("They come to $100 more than the bill.")).toBeVisible();
  await button(page, "Close").click();
  await expect(bill(page, "Lumber")).toContainText("$1,500");
});

test("one company cannot open another's expenses or receipts", async ({ page, student, browser }) => {
  const house = await specHouse(student.db);
  await openExpenses(page, house);
  await button(page, /^No receipt for Ace/).click();
  await page.getByRole("dialog").getByLabel("Choose files").setInputFiles({ name: "a.pdf", mimeType: "application/pdf", buffer: await smallPdf() });
  await expect(button(page, "1 receipt for Ace Roofing")).toBeVisible();
  const [{ id }] = await must(student.db.from("receipts").select("id"));

  const [other, admin] = [await addPerson((await addCompany()).id), await addPerson((await addCompany()).id, "admin")];
  for (const person of [other, admin]) {
    const context = await browser.newContext();
    await signInAs(context, person);
    expect((await context.request.get(`/houses/${house}/expenses`)).status()).toBe(404);
    expect((await context.request.get(`/api/expenses/${house}`)).status()).toBe(404);
    expect((await context.request.get(`/api/receipts/${id}`)).status()).toBe(404);
    const data = { action: "set-budget", cents: 1 };
    await context.request.post(`/api/expenses/${house}`, { headers: { Origin: "http://localhost:3100" }, data });
    await context.close();
  }
  expect(await must(student.db.from("houses").select("budget").eq("id", house))).toEqual([{ budget: 2_000_000 }]);

  // Someone turned off is out at once, with the page still open.
  await must(site().from("people").update({ disabled_at: new Date().toISOString() }).eq("id", student.id).select("id"));
  expect((await page.request.get(`/api/receipts/${id}`)).status()).toBe(401);
  expect((await page.request.get(`/api/expenses/${house}`)).status()).toBe(401);
});

test("a house deleted 30 days ago takes its bills and every receipt file with it", async ({ page, request, student }, { project }) => {
  test.skip(project.name !== "laptop", "The same in every browser.");
  const [old, recent] = [await newHouse(student.db, "1 Gone St"), await newHouse(student.db, "2 Back St")];
  for (const { id } of [old, recent]) {
    await save(student.db, id, 1_000);
    await openExpenses(page, id);
    await button(page, /^No receipt for/).click();
    await page.getByRole("dialog").getByLabel("Choose files").setInputFiles({ name: "a.pdf", mimeType: "application/pdf", buffer: await smallPdf() });
    await expect(button(page, "1 receipt for Home Depot")).toBeVisible();
  }
  // Only the owner of the database can move these dates. For everyone else the 30 days start on the day of deleting.
  for (const [{ id }, days] of [[old, 31], [recent, 29]] as const)
    sql(`set session_replication_role = replica; update public.houses set deleted_at = now() - interval '${days} days' where id = '${id}';
      update storage.objects set created_at = now() - interval '40 days' where name like '%/${id}/%';`);
  expect((await request.get("/api/cleanup", { headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` } })).status()).toBe(200);
  expect(await files(student.company.id, old.id)).toHaveLength(0);
  expect(await must(site().from("bills").select("id").eq("house_id", old.id))).toEqual([]);
  // One that can still be restored keeps everything.
  expect(await files(student.company.id, recent.id)).toHaveLength(1);
  expect(await must(site().from("bills").select("id").eq("house_id", recent.id))).toHaveLength(1);
});

test("every download matches the screen", async ({ page, student }, { project }) => {
  test.skip(project.name === "android", "The laptop project covers the same browser engine.");
  test.slow();
  const house = await specHouse(student.db);
  await openExpenses(page, house);
  await button(page, /^No receipt for Ace/).click();
  await page.getByRole("dialog").getByLabel("Choose files").setInputFiles([
    { name: "a.pdf", mimeType: "application/pdf", buffer: await smallPdf() }, { name: "b.jpg", mimeType: "image/jpeg", buffer: await bigPhoto() },
  ]);
  await expect(button(page, "2 receipts for Ace Roofing")).toBeVisible({ timeout: 30_000 });
  const get = async (format: string) => {
    await page.getByLabel("Download format").selectOption({ label: format });
    const [file] = await Promise.all([page.waitForEvent("download"), button(page, `Download as ${format}`).click()]);
    expect(file.suggestedFilename()).toMatch(/^12-maple-st-expenses-\d{4}-\d\d-\d\d\.(pdf|xlsx|csv)$/);
    return readFileSync(await file.path());
  };
  await button(page, "Filters").click();
  for (const [draw, bills, paid, owe] of [["All", 16_000, 13_800, 2_200], ["Draw 2", 8_500, 4_500, 1_000]] as const) {
    await field(page, "Draw").selectOption({ label: draw });
    for (const amount of [bills, paid, owe]) await expect(summary(page)).toContainText(`$${amount.toLocaleString("en-US")}`);
    const csv = (await get("CSV")).toString();
    for (const line of [`Total bills,${bills}.00`, `Paid,${paid}.00`, `Still owe,${owe}.00`]) expect(csv).toContain(line);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load((await get("Excel")) as unknown as ArrayBuffer);
    const amounts = workbook.getWorksheet("Summary")!.getColumn(2).values.flatMap((value) => (value && typeof value === "object" && "result" in value ? [value.result] : []));
    expect(amounts.slice(0, 3)).toEqual([bills, paid, owe]);
  }
  const plain = (await PDFDocument.load(await get("PDF"))).getPageCount();
  await page.getByLabel("Add the receipts at the end of the PDF").check();
  expect((await PDFDocument.load(await get("PDF"))).getPageCount()).toBe(plain + 2);
  const [zip] = await Promise.all([page.waitForEvent("download"), button(page, "Download 2 receipts as a zip").click()]);
  const inside = unzipSync(readFileSync(await zip.path()));
  expect(Object.keys(inside)).toEqual(["2026-10-01 Ace Roofing 8500.00.pdf", "2026-10-01 Ace Roofing 8500.00 (2).jpg"]);
  expect(Buffer.from(Object.values(inside)[0])).toEqual(await must(student.db.from("receipts").select("path").eq("type", "application/pdf").single()).then(async ({ path }) => Buffer.from(await (await must(site().storage.from("receipts").download(path))).arrayBuffer())));
});

test("150 bills stay quick and tidy", async ({ page, student }) => {
  test.slow();
  const house = (await newHouse(student.db, "150 Long List Ln")).id;
  const long = "The Very Long Name of a Heating, Cooling and Plumbing Company of Middle Tennessee";
  for (let start = 0; start < 150; start += 25)
    await Promise.all(Array.from({ length: 25 }, (_, i) => save(student.db, house, 100_000 + start + i, { vendorName: i % 5 ? `Store ${i}` : long, description: `Bill number ${start + i}`, payments: [pay(50_000, { draw: 1 + (i % 5) })] })));
  await openExpenses(page, house);
  await expect(page.locator(".bill")).toHaveCount(150);
  await expect(summary(page)).toContainText("$150,111.75");
  const began = Date.now();
  await field(page, "Search").fill("number 149");
  await expect(page.locator(".bill")).toHaveCount(1);
  expect(Date.now() - began).toBeLessThan(3_000);
  await field(page, "Search").fill("");
  await expect(page.locator(".bill")).toHaveCount(150);
  // The totals stay in view all the way down.
  await page.locator(".bill").nth(100).scrollIntoViewIfNeeded();
  await expect(summary(page)).toBeInViewport();
});

test.describe("fits every screen and can be used by everyone", () => {
  /** A house with everything as long and as large as it gets. */
  const fullHouse = async (page: Page, db: Db) => {
    const house = await specHouse(db, "1234 The Longest Street Name in Middle Tennessee, Murfreesboro, TN 37128");
    await save(db, house, 99_999_999_99, { vendorName: "The Very Long Name of a Heating, Cooling and Plumbing Company of Middle Tennessee", description: "A long description that goes on ".repeat(8), note: "A note" });
    await openExpenses(page, house);
  };
  const look = async (page: Page, device: string, note: string) => {
    await page.evaluate(() => scrollTo(0, 0));
    await expectAccessible(page);
    // The laptop project covers the same browser engine.
    if (device !== "android") await expectGoodLayout(page, [[320, 568], [390, 844], [768, 1024], [1280, 800]], note);
  };

  test("the bills, filters and menus", async ({ page, student }, { project }) => {
    test.slow();
    await fullHouse(page, student.db);
    await look(page, project.name, "bills");
    await button(page, "Filters").click();
    await field(page, "Dates paid").selectOption({ label: "Pick dates" });
    await page.locator(".menu > summary").first().click();
    await look(page, project.name, "filters");
    await page.goto("/houses");
    await page.getByRole("link", { name: /^Expenses of 1234 The Longest/ }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Expenses");
  });

  test("the form", async ({ page, student }, { project }) => {
    test.slow();
    await fullHouse(page, student.db);
    await button(page, "Add a bill").click();
    await page.getByLabel("Percent now, rest when done").check();
    await look(page, project.name, "new bill");
    await button(page, "Close").click();
    await button(page, "Edit Ace Roofing").click();
    await look(page, project.name, "edit");
  });

  for (const [tab, edit] of [["Draws", "Edit draw 1"], ["Categories", "Edit Plumbing"], ["Stores and subs", "Edit Home Depot"]]) {
    test(tab, async ({ page, student }, { project }) => {
      test.slow();
      await fullHouse(page, student.db);
      await button(page, tab).click();
      await look(page, project.name, tab);
      await button(page, edit).click();
      await look(page, project.name, edit);
    });
  }
});
