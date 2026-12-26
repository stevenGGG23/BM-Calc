import { expect, test } from "@playwright/test";
import { field, open } from "./helpers";

test("out-of-pocket page loads and calculates", async ({ page }) => {
  await open(page, "/out-of-pocket");
  await expect(page.locator("h1")).toContainText("Out-of-pocket");

  // Type a purchase price to trigger results
  await field(page, "Purchase price").fill("325000");
  await field(page, "After repair value (ARV)").fill("825000");
  await field(page, "Rehab cost").fill("145000");

  // Should show a dollar result in the answer box
  const answer = page.locator(".answer-value");
  await expect(answer).not.toHaveText("—");

  // The two sub-totals should appear in the note
  const note = page.locator(".answer-note");
  await expect(note).toContainText("At closing");
  await expect(note).toContainText("after");
});

test("out-of-pocket page fits both phone and desktop widths", async ({ page }) => {
  // 390px: phone
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, "/out-of-pocket");
  await expect(page.locator("h1")).toBeVisible();
  await expect(page.locator(".results-bar")).toBeVisible();

  // 1280px: desktop
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(page.locator("h1")).toBeVisible();
  // On desktop the results panel sits beside the inputs, not below
  const columns = page.locator(".columns");
  await expect(columns).toBeVisible();
});

test("ARV cap note appears when cap applies", async ({ page }) => {
  await open(page, "/out-of-pocket");
  await field(page, "Purchase price").fill("325000");
  await field(page, "After repair value (ARV)").fill("500000"); // cap applies
  await field(page, "Rehab cost").fill("145000");
  // Should show the cap note
  await expect(page.getByText(/lender.s limit/i)).toBeVisible();
});

test("save as a deal button is present when results are shown", async ({ page }) => {
  await open(page, "/out-of-pocket");
  await field(page, "Purchase price").fill("325000");
  await field(page, "After repair value (ARV)").fill("825000");
  await field(page, "Rehab cost").fill("145000");
  await expect(page.getByRole("button", { name: "Save as a deal" })).toBeVisible();
});
