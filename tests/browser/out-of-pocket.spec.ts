import { answer, expect, field, open, switchTo, test } from "./helpers";

/** A tile or a total, by its label. */
const tile = (page: import("@playwright/test").Page, label: string) => page.locator(".tile", { hasText: label }).locator("dd");
const typeHouse = async (page: import("@playwright/test").Page, numbers: Record<string, string>) => {
  for (const [label, value] of Object.entries(numbers)) await field(page, label).fill(value);
};

test("every tab shows the same house, the same percents and the same loan", async ({ page }) => {
  await open(page);
  await typeHouse(page, {
    "After repair value (ARV)": "250,000", "Purchase price": "120,000", "Rehab cost": "55,000",
    "Lender pays, percent of price": "90", "Lender pays, percent of rehab": "90", "Max loan, percent of ARV": "67.5",
  });
  // Turn off the cushion so the 55,000 rehab is used as-is (90% × 55k = 49,500, not 90% × 60.5k).
  await page.getByLabel("Add a cushion for surprises").uncheck();
  // 90 percent of 120,000 and of 55,000.
  await expect(tile(page, "Total loan")).toHaveText("$157,500");
  const cash = await tile(page, "Cash needed").innerText();

  for (const [tab, title] of [[/Cash to close/, "Cash to close calculator"], [/Out of pocket/, "Out-of-pocket calculator"]] as const) {
    await switchTo(page, tab);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
    await expect(field(page, "Purchase price")).toHaveValue("120,000");
    await expect(field(page, "Lender pays, percent of price")).toHaveValue("90");
    await expect(field(page, "Lender pays, percent of rehab")).toHaveValue("90");
    await expect(field(page, "Max loan, percent of ARV")).toHaveValue("67.5");
    await expect(tile(page, "Total loan")).toHaveText("$157,500");
    await expect(page.getByRole("region", { name: "Results" })).toContainText(cash);
  }
  await expect(answer(page)).toHaveText(cash);

  // A change on the last tab goes back to the first one.
  await field(page, "Lender pays, percent of rehab").fill("100");
  await expect(tile(page, "Total loan")).toHaveText("$163,000");
  await switchTo(page, /Flip/);
  await expect(field(page, "Lender pays, percent of rehab")).toHaveValue("100");
  await expect(tile(page, "Total loan")).toHaveText("$163,000");
});

test("says whose percent it is, and when the lender's limit applies", async ({ page }) => {
  await open(page, "/out-of-pocket");
  await typeHouse(page, { "Purchase price": "325000", "After repair value (ARV)": "500000", "Rehab cost": "145000", "Max loan, percent of ARV": "65" });
  await page.getByLabel("Add a cushion for surprises").uncheck();
  await expect(page.getByText("You pay the other 10%")).toBeVisible();
  await expect(page.getByText(/so you cover \$32,500 of the price and \$112,500 of the rehab/)).toBeVisible();
  await field(page, "Cash we have (optional)").fill("100,000");
  await expect(page.getByText("Short by")).toBeVisible();
});

test("numbers typed here before the calculators shared a house can still be opened", async ({ page, student }) => {
  await page.addInitScript((person) => {
    if (!sessionStorage.getItem("done")) localStorage.setItem(`out-of-pocket:${person}`, JSON.stringify({ arv: 825_000, purchasePrice: 325_000, rehabCost: 145_000, months: 7, purchasePct: 0.9, rehabPct: 1, maxLoanPct: 0.65, pointsPct: 0.02, closingPct: 0.02, annualRate: 0.13, interestOn: "full", myShare: 0.5 }));
    sessionStorage.setItem("done", "1");
  }, student.id);
  await open(page, "/out-of-pocket");
  await page.getByRole("button", { name: "Open them as a new house" }).click();
  await expect(answer(page)).toHaveText("$83,177");
  await expect(page.getByRole("button", { name: "Open them as a new house" })).toBeHidden();
});
