import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { answer, expect, field, open, test, tryExample } from "./helpers";

async function downloadPdf(page: Page) {
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: /Download as PDF/i }).click(),
  ]);
  const path = await download.path();
  const file = await readFile(path!);
  expect(file.subarray(0, 5).toString()).toBe("%PDF-");
  expect(file.length).toBeGreaterThan(20_000);
  return { name: download.suggestedFilename(), size: file.length };
}

test("example deal downloads a valid non-empty PDF with a sensible name", async ({ page }) => {
  await open(page);
  await tryExample(page);

  // Read key values from screen before downloading
  const profit = await answer(page).innerText();
  expect(profit).toMatch(/\$/);

  // The download should succeed and produce a valid PDF
  const { name, size } = await downloadPdf(page);
  expect(name).toMatch(/house-flip-report/);
  expect(name).toMatch(/\.pdf$/);
  expect(size).toBeGreaterThan(20_000);
});

test("download with an address includes the address in the filename", async ({ page }) => {
  await open(page);
  await tryExample(page);
  // The example has "100 Example Street, Nashville, TN"
  const { name } = await downloadPdf(page);
  expect(name).toContain("example");
});

test("typed values appear on screen before download", async ({ page }) => {
  await open(page);
  await field(page, "After repair value (ARV)").fill("389,000");
  await field(page, "Purchase price").fill("205,000");
  await field(page, "Rehab cost").fill("70,400");
  await page.getByLabel("Add a cushion for surprises").uncheck();

  // Key money values should be visible on screen
  await expect(page.locator("body")).toContainText("389,000");
  await expect(page.locator("body")).toContainText("205,000");

  // Download should succeed
  const { size } = await downloadPdf(page);
  expect(size).toBeGreaterThan(20_000);
});
