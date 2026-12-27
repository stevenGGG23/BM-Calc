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

// A computer has a table with an empty row, a phone has cards and a form of its own. The tests do the same on both.
const isTable = (page: Page) => page.viewportSize()!.width >= 768;
const startBill = async (page: Page) => {
  if (!isTable(page)) await button(page, "Add bill").click();
};
/** A box of a new bill, by the name of its column. */
const typed = (page: Page, label: string) =>
  isTable(page) ? field(page, `New bill: ${label}`) : page.locator(".bill-screen").getByLabel(label === "Draw" ? "Draw (optional)" : label, { exact: true });
const moreDetails = async (page: Page) => (isTable(page) ? button(page, "Details of the new bill") : page.getByText("More details")).click();
/** What is still owed, exactly as the page says it. */
const owed = (page: Page, vendor: string) => (isTable(page) ? bill(page, vendor).locator(".col-owe") : bill(page, vendor).locator(".status"));
const openDetails = (page: Page, vendor: string) => button(page, `Details of ${vendor}`).click();
/** The other actions of a card on a phone. */
const openMore = async (page: Page, words: string) => {
  const menu = bill(page, words).locator("details.menu");
  if ((await menu.getAttribute("open")) === null) await menu.locator("summary").click();
};
const lastRow = (page: Page) => page.locator("fieldset.pay-row").last();
/** Clicking the paperclip asks for a file on a computer. On a phone it first offers the camera. */
async function attach(page: Page, name: RegExp, files: Parameters<ReturnType<Page["locator"]>["setInputFiles"]>[0]) {
  if (isTable(page)) {
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), button(page, name).click()]);
    return chooser.setFiles(files);
  }
  await button(page, name).click();
  await page.getByRole("dialog").getByLabel("Choose files").setInputFiles(files);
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
  await button(page, "Set budget").click();
  await button(page, /^Use \$70,400, the rehab cost/).click();
  await expect(field(page, "Budget")).toHaveValue("70,400");
  await field(page, "Budget").fill("20,000");
  await button(page, "Save budget").click();
  await expect(summary(page)).toContainText("$20,000");

  const add = async (vendor: string, total: string, more: () => Promise<unknown> = async () => {}) => {
    await startBill(page);
    await typed(page, "Store or sub").fill(vendor);
    await typed(page, "Total bill").fill(total);
    await more();
    await button(page, "Save bill").click();
    await expect(bill(page, vendor).first()).toBeVisible();
  };
  await add("Ray's Plumbing", "6,000", async () => {
    await moreDetails(page);
    await page.getByLabel("Percent now, rest when done").check();
    await expect(page.getByText("$4,800 now and $1,200 when done")).toBeVisible();
    await typed(page, "Draw").fill("1");
    await typed(page, "Category").selectOption({ label: "Plumbing" });
  });
  await expect(owed(page, "Ray's Plumbing")).toHaveText(isTable(page) ? "$1,200.00" : "Still owe 1,200.00");
  // Paid in full is the default, so a store receipt is a name and an amount.
  await add("Home Depot", "$1,500", async () => {
    if (!isTable(page)) await moreDetails(page);
    await typed(page, "Draw").fill("");
  });
  await expect(owed(page, "Home Depot")).toHaveText("Paid");
  await add("Tile Shop", "437.90");
  if (isTable(page)) await openDetails(page, "Tile Shop");
  else await openMore(page, "Tile Shop");
  await button(page, "Return or refund").click();
  await expect(lastRow(page).getByLabel("Amount")).toHaveValue("437.90");
  await button(page, isTable(page) ? "Save changes" : "Save return").click();
  await expect(owed(page, "Tile Shop")).toHaveText("Refunded");
  if (isTable(page)) await openDetails(page, "Tile Shop");
  await add("Ace Roofing", "8500", async () => {
    if (isTable(page)) await moreDetails(page);
    await page.getByLabel("Not paid yet").check();
  });
  if (isTable(page)) await openDetails(page, "Ace Roofing");
  for (const [amount, draw, left] of [["3,000", "1", "5,500.00"], ["1,250", "2", "4,250.00"], ["3,250", "2", "1,000.00"]]) {
    if (!isTable(page)) {
      await openMore(page, "Ace Roofing");
      await bill(page, "Ace Roofing").getByRole("button", { name: "Record payment" }).click();
    }
    else if (left === "5,500.00") await page.getByLabel("Part of it").check();
    else await button(page, "Add a payment").click();
    const first = isTable(page) && left === "5,500.00";
    const row = first ? page.locator(".details-form") : lastRow(page);
    await row.getByLabel(first ? "Paid now" : "Amount").fill(amount);
    await row.getByLabel("Draw (optional)").fill(draw);
    await button(page, isTable(page) ? "Save changes" : "Save payment").click();
    await expect(owed(page, "Ace Roofing")).toHaveText(isTable(page) ? `$${left}` : `Still owe ${left}`);
  }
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
  await startBill(page);
  await typed(page, "Store or sub").fill("Lowe's");
  await typed(page, "Total bill").fill("99.95");
  const [photo, pdf] = [await bigPhoto(), await smallPdf()];
  expect(photo.length).toBeGreaterThan(2_000_000);
  const two = [{ name: "IMG_1.JPG", mimeType: "image/jpeg", buffer: photo }, { name: "invoice.pdf", mimeType: "application/pdf", buffer: pdf }];
  if (isTable(page)) await attach(page, /^New bill: add receipts/, two);
  else await page.getByLabel("Choose files").setInputFiles(two);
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
    await expect.poll(() => page.locator(".receipt-preview img").evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(500);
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
  if (isTable(page)) await openDetails(page, "Lowe's");
  else await openMore(page, "Lowe's");
  await button(page, "Delete").click();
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
  await attach(page, /^No receipt for Home Depot/, { name: "IMG_2.HEIC", mimeType: "image/heic", buffer: readFileSync(sample) });
  await expect(button(page, "1 receipt for Home Depot")).toBeVisible({ timeout: 40_000 });
  const [stored] = await must(student.db.from("receipts").select("type, bytes"));
  expect(stored.type).toBe("image/jpeg");
  expect(stored.bytes).toBeLessThanOrEqual(320_000);
});

test("when an upload fails the bill is kept, and trying again works", async ({ page, student }) => {
  const house = (await newHouse(student.db, "4 Weak Signal Rd")).id;
  await openExpenses(page, house);
  await page.route("**/storage/v1/**", (route) => route.abort());
  await startBill(page);
  await typed(page, "Store or sub").fill("Menards");
  await typed(page, "Total bill").fill("20");
  const two = [
    { name: "bill.pdf", mimeType: "application/pdf", buffer: await smallPdf() },
    { name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("hello") },
  ];
  if (isTable(page)) await attach(page, /^New bill: add receipts/, two);
  else await page.getByLabel("Choose files").setInputFiles(two);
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
  await startBill(page);
  await typed(page, "Store or sub").fill("HD");
  await expect(button(page, "Home Depot?")).toBeVisible();
  await typed(page, "Total bill").fill("6,543.21");
  await typed(page, "Description").fill("Half typed");
  await page.reload();
  await expect(page.locator(".page-body")).not.toHaveAttribute("inert");
  await startBill(page);
  await expect(typed(page, "Total bill")).toHaveValue("6,543.21");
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

  if (isTable(page)) await bill(page, "Half typed").getByRole("button", { name: /^Details of/ }).click();
  else await openMore(page, "Half typed");
  await button(page, "Duplicate").click();
  await expect(typed(page, "Description")).toHaveValue("Half typed");
  await button(page, isTable(page) ? "Clear" : "Close").click();
  await bill(page, "Lumber").getByRole("button", { name: isTable(page) ? "Details of Home Depot" : "Edit Home Depot" }).click();
  await field(page, "Amount").fill("1,600");
  await expect(page.getByText("They come to $100 more than the bill.")).toBeVisible();
  await button(page, isTable(page) ? "Cancel" : "Close").click();
  await expect(bill(page, "Lumber")).toContainText("$1,500");
});

test("one company cannot open another's expenses or receipts", async ({ page, student, browser }) => {
  const house = await specHouse(student.db);
  await openExpenses(page, house);
  await attach(page, /^No receipt for Ace/, { name: "a.pdf", mimeType: "application/pdf", buffer: await smallPdf() });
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
    await attach(page, /^No receipt for/, { name: "a.pdf", mimeType: "application/pdf", buffer: await smallPdf() });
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
  await attach(page, /^No receipt for Ace/, [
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
  if (isTable(page)) {
    // The header stays whole however far the page is moved, and the totals stand right under it.
    for (const top of [30, 200]) {
      await page.evaluate((to) => scrollTo(0, to), top);
      const [header, totals] = [await page.locator(".site-header").boundingBox(), await summary(page).boundingBox()];
      expect(header!.y, `header after ${top}px`).toBe(0);
      expect(totals!.y, `totals after ${top}px`).toBeGreaterThanOrEqual(header!.height - 1);
    }
    // The table starts and ends in line with what is above it.
    const [table, find] = [await page.locator(".sheet").boundingBox(), await page.locator(".category-tabs").boundingBox()];
    expect(Math.abs(table!.x - find!.x)).toBeLessThanOrEqual(1);
  }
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
    if (isTable(page)) await openDetails(page, "Ace Roofing");
    else await page.locator(".menu > summary").first().click();
    await look(page, project.name, "filters");
    await page.goto("/houses");
    await page.getByRole("link", { name: /^Expenses of 1234 The Longest/ }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Expenses");
  });

  test("the form", async ({ page, student }, { project }) => {
    test.slow();
    await fullHouse(page, student.db);
    // The form of a phone and the empty row of a computer, each with everything open.
    await startBill(page);
    await moreDetails(page);
    await page.getByLabel("Percent now, rest when done").check();
    await look(page, project.name, "new bill");
    if (isTable(page)) return;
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

test.describe("the table of a computer", () => {
  test.beforeEach(({}, { project }) => test.skip(project.name !== "laptop", "Phones have cards."));

  test("five bills with only the keyboard", async ({ page, student }) => {
    const house = (await newHouse(student.db, "5 Keys St")).id;
    await openExpenses(page, house);
    await expect(page.getByText("No bills yet.")).toBeVisible();
    await typed(page, "Store or sub").focus();
    for (let i = 1; i <= 5; i++) {
      // The keyboard is back in the empty row by itself after every save.
      await expect(typed(page, "Store or sub")).toBeFocused();
      await page.keyboard.type(`Store ${i}`);
      await page.keyboard.press("Tab");
      await page.keyboard.type(`Thing ${i}`);
      await page.keyboard.press("Tab");
      await page.keyboard.press("Tab");
      await page.keyboard.type(`${i}00.50`);
      // The fifth one is paid only in part.
      if (i === 5) {
        await page.keyboard.press("Tab");
        await page.keyboard.type("200");
      }
      await page.keyboard.press("Enter");
    }
    await expect(page.locator(".bill")).toHaveCount(5);
    await expect(owed(page, "Store 5")).toHaveText("$300.50");
    await expect(owed(page, "Store 4")).toHaveText("Paid");
    const foot = page.locator("tfoot");
    for (const amount of ["$1,502.50", "$1,202.00", "$300.50"]) await expect(foot).toContainText(amount);
    await expect(foot).toContainText("Left in budget\u2013");
    expect(await must(student.db.from("bills").select("total").order("total"))).toEqual([10_050, 20_050, 30_050, 40_050, 50_050].map((total) => ({ total })));
  });

  test("cells: click to change, Tab moves on, Escape cancels, and payment history is safe", async ({ page, student }) => {
    const house = await specHouse(student.db);
    await openExpenses(page, house);
    const cell = (vendor: string, column: string) => bill(page, vendor).locator(`.col-${column}`);
    const stored = async (vendor: string) => {
      const book = await (await page.request.get(`/api/expenses/${house}`)).json();
      const { id } = book.vendors.find(({ name }: { name: string }) => name === vendor);
      return book.bills.find((each: { vendor: string }) => each.vendor === id);
    };
    await cell("Ray's Plumbing", "description").getByRole("button").click();
    await page.keyboard.type("Not this");
    await page.keyboard.press("Escape");
    await expect(cell("Ray's Plumbing", "description")).toContainText("Pipes");
    await expect(cell("Ray's Plumbing", "description").getByRole("button")).toBeFocused();

    // Two cells one after the other, faster than the first one is saved.
    await page.keyboard.press("Enter");
    await page.keyboard.type("New pipes");
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await page.keyboard.type("7,000");
    await page.keyboard.press("Enter");
    await expect(owed(page, "Ray's Plumbing")).toHaveText("$2,200.00");
    await cell("Ray's Plumbing", "paid").getByRole("button").click();
    await page.keyboard.type("5000");
    await page.keyboard.press("Enter");
    await expect(owed(page, "Ray's Plumbing")).toHaveText("$2,000.00");
    await cell("Ray's Plumbing", "status").getByRole("button").click();
    await page.getByLabel("Job status of Ray's Plumbing").selectOption("Done");
    await expect.poll(() => stored("Ray's Plumbing")).toMatchObject({ description: "New pipes", cents: 700_000, status: "Done", payments: [{ cents: 500_000, draw: 1 }] });

    // Something that is not an amount stays in the box, with words about it.
    await cell("Ray's Plumbing", "total").getByRole("button").click();
    await page.keyboard.type("abc");
    await page.keyboard.press("Enter");
    await expect(page.getByText("Type the total of the bill")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(cell("Ray's Plumbing", "total")).toContainText("$7,000.00");

    // Three payments: the cell opens the list, and nothing about them changes.
    await cell("Ace Roofing", "paid").getByRole("button").click();
    await expect(page.locator(".bill-details fieldset.pay-row")).toHaveCount(3);
    await expect(page.getByLabel("Paid of Ace Roofing")).toHaveCount(0);
    expect((await stored("Ace Roofing")).payments.map(({ cents }: { cents: number }) => cents)).toEqual([300_000, 125_000, 325_000]);
  });

  test("a photo dropped on a row, and bills that could not be sent", async ({ page, student }) => {
    const house = await specHouse(student.db);
    await openExpenses(page, house);
    const data = await page.evaluateHandle((bytes) => {
      const transfer = new DataTransfer();
      transfer.items.add(new File([new Uint8Array(bytes)], "dropped.pdf", { type: "application/pdf" }));
      return transfer;
    }, [...(await smallPdf())]);
    for (const event of ["dragover", "drop"]) await bill(page, "Ace Roofing").dispatchEvent(event, { dataTransfer: data });
    await expect(button(page, "1 receipt for Ace Roofing")).toBeVisible();

    await page.route("**/api/expenses/**", (route) => route.abort());
    await typed(page, "Store or sub").fill("Weak Signal Co");
    await typed(page, "Total bill").fill("75");
    await page.keyboard.press("Enter");
    await expect(page.getByText("Weak Signal Co, $75, is not saved.")).toBeVisible();
    await page.unroute("**/api/expenses/**");
    await button(page, "Try again").click();
    await expect(bill(page, "Weak Signal Co")).toBeVisible();
    await expect(page.getByText("is not saved.")).toHaveCount(0);
  });

  test("the header, the store and the totals stay in view, and only the table moves sideways", async ({ page, student }) => {
    test.slow();
    const house = (await newHouse(student.db, "40 Rows Rd")).id;
    for (let i = 0; i < 40; i++) await save(student.db, house, 12_345_678 + i, { vendorName: `Store ${i}`, payments: [pay(100, { draw: 1 + (i % 7) })] });
    for (const width of [768, 1280, 1640]) {
      await page.setViewportSize({ width, height: 800 });
      await openExpenses(page, house);
      const sheet = page.locator(".sheet");
      await sheet.evaluate((box) => box.scrollTo(300, 600));
      const [box, head, store, foot] = await Promise.all([sheet, page.locator("thead th").first(), page.locator("thead .col-vendorName"), page.locator("tfoot td").first()].map((part) => part.boundingBox()));
      expect(Math.abs(head!.y - box!.y)).toBeLessThan(3);
      expect(store!.x).toBeGreaterThanOrEqual(box!.x - 1);
      expect(Math.abs(foot!.y + foot!.height - box!.y - box!.height)).toBeLessThan(20);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
      const heights = await page.locator(".bill").evaluateAll((rows) => [...new Set(rows.map((row) => Math.round(row.getBoundingClientRect().height)))]);
      expect(heights).toEqual([45]);
    }
  });
});

test.describe("the form of a phone", () => {
  test.beforeEach(({}, { project }) => test.skip(project.name === "laptop", "A computer has the table."));

  test("it fills the screen, Save stays above the keyboard, and the bar hides nothing", async ({ page, student }) => {
    const house = await specHouse(student.db);
    await openExpenses(page, house);
    const add = button(page, "Add bill");
    await expect(add).toBeInViewport();
    expect((await add.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    const lastWords = await page.locator(".site-footer").boundingBox();
    expect(lastWords!.y + lastWords!.height).toBeLessThanOrEqual((await page.locator(".add-bar").boundingBox())!.y + 1);

    await add.click();
    const { width, height } = page.viewportSize()!;
    const screen = await page.locator(".bill-screen").boundingBox();
    expect(screen).toMatchObject({ x: 0, y: 0 });
    expect(Math.abs(screen!.width - width) + Math.abs(screen!.height - height)).toBeLessThan(3);
    // Boxes are under each other, each as wide as the next.
    const boxes = await Promise.all(["Store or sub", "Total bill", "Date", "Description"].map(async (label) => (await field(page, label).locator("xpath=..").boundingBox())!));
    expect(new Set(boxes.map((box) => Math.round(box.x))).size).toBe(1);
    expect(new Set(boxes.map((box) => Math.round(box.width))).size).toBe(1);

    // A keyboard leaves less of the screen free. Playwright has none, so the page is told what a phone would tell it.
    await page.evaluate(() => {
      Object.defineProperty(window.visualViewport!, "height", { value: 380, configurable: true });
      window.visualViewport!.dispatchEvent(new Event("resize"));
    });
    const save = await button(page, "Save bill").boundingBox();
    expect(save!.y + save!.height).toBeLessThanOrEqual(380);
  });
});
