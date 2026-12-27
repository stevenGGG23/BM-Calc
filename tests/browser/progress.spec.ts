import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import ExcelJS from "exceljs";
import type { ContactBook } from "@/lib/contacts";
import { must, newHouse, site, type Db } from "../database/people";
import { expect, field, open, test, tryExample } from "./helpers";
import * as look from "./look";

// Both look from the top of the page: further down, things pass under the header on purpose.
const toTop = (page: Page) => page.evaluate(() => scrollTo(0, 0));
const expectAccessible = async (page: Page) => {
  await toTop(page);
  await look.expectAccessible(page);
};
const expectGoodLayout = async (page: Page, ...how: [sizes?: [number, number][], note?: string]) => {
  await toTop(page);
  await look.expectGoodLayout(page, ...how);
};

const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: typeof name === "string" });
const progress = (page: Page) => page.getByRole("region", { name: "Progress" });
const stages = (house: string) => must(site().from("stages").select("name, worth, done_on, note").eq("house_id", house).order("position"));
const contact = (page: Page, name: string) => page.locator(".contact").filter({ has: page.getByRole("heading", { name, exact: true }) });
const pay = (cents: number, date: string) => ({ id: randomUUID(), refund: false, received: true, date, cents, method: "Zelle", detail: "", draw: null, note: "" });
const save = (db: Db, house: string, vendorName: string, cents: number, payments: object[]) =>
  must(db.rpc("save_bill", { house, bill: { id: randomUUID(), revision: 0, date: "2026-10-01", vendorName, description: "Work", cents, category: null, status: "Done", note: "", payments } as never, save: randomUUID() }).then((answer) => ({ ...answer, data: true })));
/** On a phone, Edit and Delete are behind one button. */
const more = async (page: Page, name: string) => {
  const toggle = contact(page, name).locator(".contact-actions [aria-expanded]:visible");
  if (page.viewportSize()!.width < 768 && (await toggle.getAttribute("aria-expanded")) === "false") await toggle.click();
};
const openContacts = async (page: Page) => {
  await page.goto("/contacts");
  await expect(page.locator(".page-body")).not.toHaveAttribute("inert");
};

const names = ["Demo", "Framing", "Rough plumbing, electrical and HVAC", "Insulation", "Drywall", "Cabinets and tile", "Paint", "Flooring", "Fixtures and finish work", "Final clean and inspection"];

test("ticking stages moves the bar, saves a date and a note, and shows in the list of houses", async ({ page, student }) => {
  const { id } = await newHouse(student.db, "1 Stage St");
  await page.goto(`/houses/${id}/expenses`);
  await expect(progress(page)).toContainText("0% done. Next: Demo");
  await progress(page).getByRole("button", { name: /Stages/ }).click();
  await page.getByLabel("Demo", { exact: true }).check();
  await expect(progress(page)).toContainText("10% done. Next: Framing");
  for (const name of names.slice(1, 5)) await page.getByLabel(name, { exact: true }).check();
  await expect(progress(page)).toContainText("50% done. Next: Cabinets and tile");
  await page.getByLabel("Date Demo was done").fill("2026-03-15");
  await button(page, "Add a note on Framing").click();
  await expect(field(page, "Note on Framing")).toBeFocused();
  await field(page, "Note on Framing").fill("Two walls moved");
  await field(page, "Note on Framing").blur();
  await expect.poll(async () => (await stages(id)).slice(0, 2)).toMatchObject([{ done_on: "2026-03-15" }, { note: "Two walls moved" }]);
  await expectAccessible(page);

  await page.goto("/houses");
  await expect(page.locator(".row-card").filter({ hasText: "1 Stage St" })).toContainText("50% done. Next: Cabinets and tile");

  // The same bar is on the page with the calculators.
  await open(page, `/?house=${id}`);
  await progress(page).getByRole("button", { name: /Stages/ }).click();
  await expect(page.getByLabel("Date Demo was done")).toHaveValue("2026-03-15");
  for (const name of names.slice(5)) await page.getByLabel(name, { exact: true }).check();
  await expect(progress(page)).toContainText("100% done");
  await page.getByLabel("Demo", { exact: true }).uncheck();
  await expect(progress(page)).toContainText("90% done. Next: Demo");
  await expect.poll(async () => (await stages(id))[0].done_on).toBeNull();
});

test("stages can be renamed, added, removed, moved and given another worth, for one house only", async ({ page, student }) => {
  const { id } = await newHouse(student.db, "2 Stage St");
  const other = await newHouse(student.db, "3 Stage St");
  await page.goto(`/houses/${id}/expenses`);
  await progress(page).getByRole("button", { name: /Stages/ }).click();
  await button(page, "Change stages").click();
  await field(page, "Name of stage 1").fill("Tear out");
  await field(page, "Name of stage 1").press("Enter");
  await field(page, "Worth of Tear out").fill("25");
  await field(page, "Worth of Tear out").press("Enter");
  await button(page, "Move Framing up").click();
  await button(page, "Remove Insulation").click();
  await button(page, "Add a stage").click();
  await field(page, "Name of stage 10").fill("Roof");
  await field(page, "Name of stage 10").press("Enter");
  await expectAccessible(page);
  await button(page, "Done").click();
  await expect.poll(async () => (await stages(id)).map(({ name, worth }) => `${name} ${worth}`)).toEqual([
    "Framing 10", "Tear out 25", "Rough plumbing, electrical and HVAC 15", "Drywall 10", "Cabinets and tile 15", "Paint 10", "Flooring 10", "Fixtures and finish work 10", "Final clean and inspection 5", "Roof 10",
  ]);
  // 25 of 120.
  await page.getByLabel("Tear out", { exact: true }).check();
  await expect(progress(page)).toContainText("21% done. Next: Framing");
  expect((await stages(other.id)).map(({ name }) => name)).toEqual(names);
});

test("a stage that cannot be saved says so and goes back", async ({ page, student }) => {
  const { id } = await newHouse(student.db, "4 Stage St");
  await page.goto(`/houses/${id}/expenses`);
  await progress(page).getByRole("button", { name: /Stages/ }).click();
  await page.route("**/api/progress/**", (route) => (route.request().method() === "POST" ? route.abort() : route.continue()));
  await page.getByLabel("Demo", { exact: true }).click();
  await expect(progress(page).getByRole("alert")).toContainText("It was not saved.");
  await expect(progress(page)).toContainText("0% done. Next: Demo");
});

test("a new house gets its bar after its first save", async ({ page }) => {
  await open(page);
  await expect(progress(page)).toHaveCount(0);
  await tryExample(page);
  await field(page, "Property address").fill("5 Stage St");
  await expect(progress(page)).toContainText("0% done. Next: Demo");
});

test("subs: add, call, W-9, totals over all houses, filters, delete and undo", async ({ page, student, isMobile }) => {
  const [one, two] = [(await newHouse(student.db, "1 Sub St")).id, (await newHouse(student.db, "2 Sub St")).id];
  await save(student.db, one, "Ray's Plumbing", 600_000, [pay(480_000, "2026-10-02")]);
  await save(student.db, two, "Ray's Plumbing", 12_345_678, [pay(100_000, "2025-05-05")]);
  await save(student.db, two, "Home Depot", 5_000, [pay(5_000, "2026-10-02")]);
  await openContacts(page);
  await expect(page.getByText("No subs yet.")).toBeVisible();
  await expectAccessible(page);

  // The name from the bills is used, however it is typed.
  await button(page, "Add a sub").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Keep the W-9 itself somewhere safe, not on this site.");
  await expectAccessible(page);
  await dialog.getByLabel("Name").fill("rays plumbing");
  await dialog.getByLabel("Trade (optional)").fill("Plumbing");
  await dialog.getByLabel("Phone (optional)").fill("(615) 555-0142");
  await dialog.getByLabel("Email (optional)").fill("ray@example.com");
  await dialog.getByLabel("Notes (optional)").fill("SSN 123-45-6789");
  await button(page, "Save sub").click();
  await expect(dialog).toContainText("Do not type a Social Security or tax ID number here.");
  await dialog.getByLabel("Notes (optional)").fill("Call before 5");
  await button(page, "Save sub").click();
  const ray = contact(page, "Ray's Plumbing");
  await expect(ray).toContainText("Paid, no W-9");
  await page.getByLabel("Year").selectOption("2026");
  await expect(ray).toContainText("$4,800.00");
  await expect(ray).toContainText("$123,656.78");
  await page.getByLabel("Year").selectOption("2025");
  await expect(ray).toContainText("$1,000.00");
  await expect(contact(page, "Home Depot")).toHaveCount(0);
  if (isMobile) {
    await expect(ray.getByRole("link", { name: "Call Ray's Plumbing" })).toHaveAttribute("href", "tel:6155550142");
    await expect(ray.getByRole("link", { name: "Text Ray's Plumbing" })).toHaveAttribute("href", "sms:6155550142");
    await expect(ray.getByRole("link", { name: "Email Ray's Plumbing" })).toHaveAttribute("href", "mailto:ray@example.com");
  } else await expect(ray.getByRole("link", { name: "(615) 555-0142" })).toBeVisible();

  await button(page, "2 bills of Ray's Plumbing").click();
  await expect(ray.getByRole("link", { name: "1 Sub St" })).toBeVisible();
  await expect(ray.getByRole("link", { name: "2 Sub St" })).toBeVisible();
  await expectAccessible(page);

  await button(page, "Edit Ray's Plumbing").click();
  await dialog.getByLabel("W-9 received").check();
  await dialog.getByLabel("Date received").fill("2026-02-03");
  await button(page, "Save sub").click();
  await expect(ray).toContainText(/W-9 received\s*Feb 3, 2026/);

  await field(page, "Search").fill("nobody");
  await expect(page.getByText("Nobody matches.")).toBeVisible();
  await field(page, "Search").fill("6155550142");
  await page.getByLabel("Trade").selectOption("Plumbing");
  await expect(ray).toBeVisible();

  await more(page, "Ray's Plumbing");
  await button(page, "Delete Ray's Plumbing").click();
  await expect(page.getByText("Ray's Plumbing was deleted from Subs. The bills are still there.")).toBeVisible();
  await expect(ray).toHaveCount(0);
  expect(await must(student.db.from("bills").select("id"))).toHaveLength(3);
  await button(page, "Undo").click();
  await expect(ray).toBeVisible();
  // Adding someone again who was deleted keeps the phone number and the W-9.
  await more(page, "Ray's Plumbing");
  await button(page, "Delete Ray's Plumbing").click();
  await expect(ray).toHaveCount(0);
  await field(page, "Search").fill("");
  await button(page, "Add a sub").click();
  await dialog.getByLabel("Name").fill("Ray's Plumbing");
  await button(page, "Save sub").click();
  await expect(contact(page, "Ray's Plumbing")).toContainText(/W-9 received\s*Feb 3, 2026/);
});

test("lenders: add, change, delete and undo", async ({ page, student }) => {
  await openContacts(page);
  await button(page, /^Lenders/).click();
  await button(page, "Add a lender").click();
  await page.getByRole("dialog").getByLabel("Name").fill("First Money");
  await page.getByRole("dialog").getByLabel("Loan type (optional)").fill("Hard money");
  await button(page, "Save lender").click();
  await expect(contact(page, "First Money")).toContainText("Hard money");
  await more(page, "First Money");
  await button(page, "Edit First Money").click();
  await page.getByRole("dialog").getByLabel("Company (optional)").fill("First Money LLC");
  await button(page, "Save lender").click();
  await expect(contact(page, "First Money")).toContainText("First Money LLC");
  await more(page, "First Money");
  await button(page, "Delete First Money").click();
  await expect(contact(page, "First Money")).toHaveCount(0);
  await button(page, "Undo").click();
  await expect(contact(page, "First Money")).toBeVisible();
  expect(((await must(student.db.rpc("contact_book"))) as unknown as ContactBook).lenders).toHaveLength(1);
});

test("the Excel and CSV files have the year that is picked", async ({ page, student }) => {
  const { id } = await newHouse(student.db, "1 File St");
  await save(student.db, id, "Ace Roofing", 600_000, [pay(480_000, "2025-10-02")]);
  await must(student.db.from("vendors").update({ is_sub: true }).eq("name", "Ace Roofing").select("id"));
  await openContacts(page);
  await page.getByLabel("Year").selectOption("2025");
  const get = async (name: string) => {
    const [file] = await Promise.all([page.waitForEvent("download"), button(page, name).click()]);
    return { name: file.suggestedFilename(), path: (await file.path())! };
  };
  const csv = await get("CSV");
  expect(csv.name).toBe("subs-and-lenders-2025.csv");
  expect(readFileSync(csv.path, "utf8")).toContain("4800.00,1200.00,Yes");
  const excel = await get("Excel");
  expect(excel.name).toBe("subs-and-lenders-2025.xlsx");
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(excel.path);
  expect(workbook.worksheets.map(({ name }) => name)).toEqual(["Subs", "Bills", "Lenders"]);
});

test("a new sub goes in the list while adding a bill, and a store does not", async ({ page, student, isMobile }) => {
  const { id } = await newHouse(student.db, "1 New St");
  await page.goto(`/houses/${id}/expenses`);
  await expect(page.locator(".page-body")).not.toHaveAttribute("inert");
  const box = (label: string) => (isMobile ? page.locator(".bill-screen").getByLabel(label, { exact: true }) : field(page, `New bill: ${label}`));
  for (const [name, sub] of [["Home Depot", false], ["Ace Roofing", true]] as const) {
    if (isMobile) await button(page, "Add bill").click();
    await box("Store or sub").fill(name);
    await box("Total bill").fill("100");
    if (sub) await page.getByLabel("Add to our list of subs").check();
    await button(page, "Save bill").click();
    await expect(page.locator(".bill").filter({ hasText: name })).toBeVisible();
  }
  await expect.poll(async () => {
    const { subs, others } = (await must(student.db.rpc("contact_book"))) as unknown as ContactBook;
    return [subs.map(({ name }) => name), others];
  }).toEqual([["Ace Roofing"], ["Home Depot"]]);
});

test("long names, many subs and large amounts fit every screen", async ({ page, student }) => {
  test.slow();
  const long = "The Very Long Family Name Plumbing, Heating, Cooling and Electrical Company of Middle Tennessee";
  const { id } = await newHouse(student.db, "12345 Extraordinarily Long Boulevard Name Northwest, Murfreesboro, Tennessee 37130");
  await save(student.db, id, long, 1_234_567_890, [pay(234_567_890, "2026-10-02")]);
  await must(student.db.from("vendors").update({ is_sub: true, business: long, trade: "Plumbing", phone: "(615) 555-0142 ext 12345", email: `${"long.name.".repeat(6)}@example.com`, note: long }).eq("name", long).select("id"));
  await must(site().from("vendors").insert(Array.from({ length: 20 }, (_, i) => ({ company_id: student.company.id, name: `Sub ${i}`, is_sub: true }))).select("id"));
  await must(student.db.from("stages").update({ name: long.slice(0, 80), note: long, done_on: "2026-10-10" }).eq("house_id", id).eq("name", "Demo").select("id"));
  await openContacts(page);
  await button(page, /^1 bill of/).first().click();
  await expectGoodLayout(page, undefined, "subs");
  await button(page, `Edit ${long}`).click();
  await expectGoodLayout(page, [[320, 568], [390, 844], [768, 1024], [1280, 800]], "sub form");
  await page.goto("/houses");
  await expectGoodLayout(page, undefined, "houses");
  for (const path of [`/houses/${id}/expenses`, `/?house=${id}`]) {
    await page.goto(path);
    await progress(page).getByRole("button", { name: /Stages/ }).click();
    await expectGoodLayout(page, undefined, `stages on ${path}`);
    await button(page, "Change stages").click();
    await expectGoodLayout(page, [[320, 568], [390, 844], [768, 1024], [1280, 800]], `changing stages on ${path}`);
  }
});
