import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { answer, example, expect, field, open, openEverything, switchTo, test, tryExample } from "./helpers";
import { expectAccessible } from "./look";

async function downloadPdf(page: Page) {
  // The select defaults to PDF; click the Download button
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /Download as PDF/i }).click()]);
  const file = await readFile(await download.path());
  expect(file.subarray(0, 5).toString()).toBe("%PDF-");
  expect(file.length).toBeGreaterThan(20_000);
  return download.suggestedFilename();
}

test("a whole flip: type it in, switch calculators, refresh, reopen, download", async ({ page, context }) => {
  await open(page);
  // The spreadsheet's sample house, typed by hand.
  const numbers: [string, string][] = [
    ["Property address", "12 Oak St"],
    ["After repair value (ARV)", "$675,000"],
    ["Purchase price", "330000"],
    ["Rehab cost", "210k"],
    ["Months held", "6"],
  ];
  for (const [label, value] of numbers) await field(page, label).fill(value);
  // Turn off the cushion so the 210k rehab is used as-is.
  await page.getByLabel("Add a cushion for surprises").uncheck();
  await field(page, "Loan is based on").selectOption({ label: "Percent of price plus rehab" });
  const rest: [string, string][] = [
    ["Percent of price plus rehab", "90"], ["Max loan, percent of ARV", ""], ["Points", "1.5"], ["Interest rate, per year", "13 %"],
    ["Number of rehab draws", ""], ["Fee for each draw", ""], ["Property taxes, yearly", "15,000"], ["Insurance, yearly", "1500"],
    ["Gas, monthly", "100"], ["Water, monthly", "100"], ["Title, set fee", "500"], ["Title and closing, percent", "2.5"], ["Agent fees", "5"], ["Concessions", "0"],
  ];
  await field(page, "Percent is of the").selectOption({ label: "Price" });
  for (const [label, value] of rest) await field(page, label).fill(value);
  // Turn off insurance at closing so it matches the original spreadsheet house numbers.
  await page.getByLabel("First 6 months are paid at closing").uncheck();
  await expect(answer(page)).toHaveText("$44,170");
  await expect(page.getByRole("region", { name: "Results" })).toContainText("7.0% return, your target is 15%");

  await switchTo(page, /Cash to close/);
  await expect(answer(page)).toHaveText("$49,040"); // insurance at closing is off

  await switchTo(page, /Rehab/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Rehab estimator");
  await field(page, "Roof").fill("20,000");
  await expect(answer(page)).toHaveText("$22,000");

  // The list is now the rehab cost everywhere. Going back in the browser keeps it.
  await page.goBack();
  await page.goBack();
  await expect(field(page, "Rehab cost")).toHaveValue("22,000");
  await field(page, "Rehab cost").fill("210,000");
  await expect(answer(page)).toHaveText("$44,170");

  await page.reload();
  await expect(answer(page)).toHaveText("$44,170");
  await expect(field(page, "Property address")).toHaveValue("12 Oak St");

  await page.close();
  const reopened = await context.newPage();
  await open(reopened);
  await expect(answer(reopened)).toHaveText("$44,170");
  expect(await downloadPdf(reopened)).toBe("house-flip-report-12-oak-st.pdf");
});

test("every input from the spreadsheet and the black calculator has a field", async ({ page }) => {
  await open(page);
  for (const more of await page.locator("details.more summary").all()) await more.click();
  for (const label of [
    // Deal Information, property and project
    "Property address", "Beds", "Baths", "Square feet", "Units", "Is anyone living there?", "Evaluated by", "Closing date", "Exit plan", "Description and notes",
    // Deal factors
    "After repair value (ARV)", "As-is value", "Purchase price", "Rehab cost", "Months held", "Property taxes, yearly", "Insurance, yearly", "HOA, monthly",
    "Gas, monthly", "Water, monthly", "Electricity, monthly", "Other utilities, monthly", "Other costs, monthly",
    // Financing
    "Loan is based on", "Lender pays, percent of price", "Lender pays, percent of rehab", "Max loan, percent of ARV", "Points", "Interest rate, per year", "Interest is charged on",
    "Number of rehab draws", "Fee for each draw", "Second loan: points", "Second loan: interest rate", "Third loan: points", "Third loan: interest rate", "Other lender fees",
    // Buying and selling. Two of these are on both sides of the deal.
    "Title, set fee", "Title and closing, percent", "Other buying costs", "Agent fees", "Concessions", "Transfer fees", "Staging", "Marketing", "Home warranty", "Other selling costs",
  ]) await expect(field(page, label), label).toBeVisible();
  for (const label of ["Escrow or attorney", "Recording fees"]) await expect(field(page, label)).toHaveCount(2);
  await expect(field(page, "Loan is based on").locator("option")).toHaveText([
    "Percent of price, and percent of rehab", "Percent of price plus rehab", "Percent of after repair value", "Percent of purchase price", "A set dollar amount", "What the lender approved", "No loan, all cash",
  ]);
});

test("undo, start over and the max offer button", async ({ page }) => {
  await open(page);
  await expect(page.getByRole("button", { name: "Undo" })).toBeHidden();
  await tryExample(page);
  await page.getByRole("button", { name: "Use the max offer as my price" }).click();
  await expect(field(page, "Purchase price")).toHaveValue(example.maxOffer);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(field(page, "Purchase price")).toHaveValue(example.price);
  await page.getByRole("button", { name: "Start over" }).click();
  await expect(field(page, "After repair value (ARV)")).toHaveValue("");
  await expect(answer(page)).toHaveText("$0");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(answer(page)).toHaveText(example.profit);
});

test("the main box is green, orange or red on every calculator", async ({ page }, { project }) => {
  await open(page);
  const box = page.locator(".answer");
  await expect(box).toHaveClass("answer on-navy");
  await tryExample(page);
  for (const [price, level, words, color] of [
    [example.price, "good", "Good deal", "rgb(63, 154, 102)"],
    ["226,000", "okay", "Okay deal", "rgb(217, 138, 43)"],
    ["252,000", "poor", "Not worth it yet", "rgb(201, 82, 74)"],
    ["330,000", "poor", "Loses money", "rgb(201, 82, 74)"],
  ]) {
    await switchTo(page, /Flip/);
    await field(page, "Purchase price").fill(price);
    for (const [tab, title] of [[/Flip/, "Flip calculator"], [/Rehab/, "Rehab estimator"], [/Cash/, "Cash to close calculator"]] as const) {
      await switchTo(page, tab);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
      await expect(box, `${title} at ${price}`).toHaveClass(`answer on-navy is-${level}`);
      // The color is the only sign of it on screen. The words are there for screen readers.
      await expect(box.getByText(words, { exact: true })).toHaveClass("visually-hidden");
      await expect(box).toHaveCSS("border-top-color", color);
      await expect(box).toHaveCSS("box-shadow", /14px 1px/);
      if (project.name !== "laptop") await expect(page.locator(".results-bar")).toHaveCSS("border-top-color", color);
    }
  }
  await box.getByRole("button", { name: /mean/ }).click();
  await expect(page.locator(".tip-bubble")).toContainText("A green ring means the flip reaches your target.");
});

test("pointing at a color shows its share of the sale price", async ({ page }, { project }) => {
  await open(page);
  await tryExample(page);
  const bar = page.locator(".sale-track");
  const share = page.locator(".sale-share");
  await bar.evaluate((element) => element.scrollIntoView({ block: "center" }));
  const card = (await page.locator(".table-card").first().boundingBox())!;
  const shares = ["Purchase price 52.7%", "Rehab 18.1%", "Financing costs 4.9%", "Holding costs 0.8%", "Buying costs 0.7%", "Selling costs 6.8%", "Net profit 16.0%"];
  for (const [i, text] of shares.entries()) {
    const piece = (await page.locator(".sale-piece").nth(i).boundingBox())!;
    const [x, y] = [piece.x + piece.width / 2, piece.y + piece.height / 2];
    if (project.name === "laptop") await page.mouse.move(x, y);
    else await page.touchscreen.tap(x, y);
    await expect(share).toHaveText(text);
    const bubble = (await share.boundingBox())!;
    expect(bubble.x, text).toBeGreaterThanOrEqual(card.x);
    expect(bubble.x + bubble.width, text).toBeLessThanOrEqual(card.x + card.width);
  }

  if (project.name !== "laptop") {
    // It stays after the finger lifts, until the next tap somewhere else.
    await page.touchscreen.tap(card.x + 20, card.y + 20);
    await expect(share).toBeHidden();
    return;
  }
  await page.mouse.move(5, 5);
  await expect(share).toBeHidden();
  await page.getByRole("row", { name: /^Rehab/ }).first().hover();
  await expect(share).toHaveText("Rehab 18.1%");
  await page.mouse.move(5, 5);

  await bar.focus();
  await expect(share).toHaveText("Purchase price 52.7%");
  await page.keyboard.press("ArrowRight");
  await expect(share).toHaveText("Rehab 18.1%");
  await page.keyboard.press("End");
  await expect(share).toHaveText("Net profit 16.0%");
  await page.keyboard.press("Escape");
  await expect(share).toBeHidden();
});

test("odd things people type never break the page", async ({ page }) => {
  await open(page);
  await tryExample(page);
  const price = field(page, "Purchase price");
  await price.fill("-5");
  await price.press("Enter");
  await expect(page.getByText("Use zero or more. This counts as zero for now.")).toBeVisible();
  await price.fill("lots");
  await price.press("Enter");
  await expect(price).toHaveValue("lots");
  await expect(page.getByText("Use a number, like 250,000 or 1.5.")).toBeVisible();
  await price.fill("99999999999");
  await price.press("Enter");
  await expect(page.getByText("Check this number. It looks too large.")).toBeVisible();
  await price.fill(" $250,000 ");
  await price.press("Enter");
  await expect(price).toHaveValue("250,000");
  await field(page, "Agent fees").fill("250");
  await field(page, "Agent fees").press("Enter");
  await expect(page.getByText("Check this. It is more than 100 percent.")).toBeVisible();
  for (const label of ["Months held", "Points", "Property taxes, yearly"]) await field(page, label).fill("0");
  await expect(page.locator("main")).not.toContainText(/NaN|Infinity|undefined/);
});

test("downloading with nothing typed in explains what to do", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: /Download as PDF/i }).click();
  await expect(page.getByText("Type in some numbers first, then download the report.")).toBeVisible();
  await field(page, "Purchase price").fill("100,000");
  await expect(page.getByText("Type in some numbers first")).toBeHidden();
  expect(await downloadPdf(page)).toBe("house-flip-report.pdf");
});

test("tells people when their numbers cannot be saved anywhere", async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("No room", "QuotaExceededError");
    };
  });
  await open(page);
  await page.route("**/api/houses/*", (route) => route.abort());
  await field(page, "Purchase price").fill("100,000");
  await expect(page.getByText("Your numbers are not saved yet.")).toBeVisible();
  await expect(page.getByText("this browser does not keep data")).toBeVisible();
  await page.unroute("**/api/houses/*");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.locator(".house-bar-state")).toHaveText("Saved");
});

test("damaged saved numbers on this device do no harm", async ({ page, student }) => {
  await page.addInitScript((person) => {
    localStorage.setItem("house-flip", "{oops");
    localStorage.setItem(`unsaved:${person}:old-tab:not-a-house`, "{oops");
  }, student.id);
  await open(page);
  await expect(answer(page)).toHaveText("$0");
  await field(page, "Purchase price").fill("100,000");
  await expect(page.locator(".house-bar-state")).toHaveText("Saved");
});

test("the tools panel opens, shows links, and closes", async ({ page }) => {
  await open(page);
  await expect(page.getByRole("dialog")).toBeHidden();
  await page.getByRole("button", { name: /Tools/i }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByRole("dialog").getByText(/Find the ARV/i)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
});

test("the tools panel takes the focus, keeps it, and gives it back", async ({ page }) => {
  await open(page);
  const button = page.getByRole("button", { name: "Tools", exact: true });
  await expect(button).not.toBeFocused();
  await button.click();
  await expect(page.getByRole("button", { name: "Close tools panel" })).toBeFocused();
  await expectAccessible(page);
  await page.getByRole("button", { name: "Close tools panel" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(button).toBeFocused();
  await page.getByRole("button", { name: "How to find the ARV" }).click();
  await expect(page.getByRole("dialog").getByText(/Start within half a mile/)).toBeVisible();
});

/** Every number more than one calculator asks for, each with its own value, so a mix-up cannot hide. */
const shared: Record<string, string> = {
  "After repair value (ARV)": "612,000", "Purchase price": "301,000", "Rehab cost": "97,000", "Months held": "7",
  "Lender pays, percent of price": "88", "Lender pays, percent of rehab": "93", "Max loan, percent of ARV": "71", Points: "1.75", "Interest rate, per year": "12.5",
  "Number of rehab draws": "4", "Fee for each draw": "215", "Loan length": "5", "Extension fee, percent of the loan": "1.25",
  "Property taxes, yearly": "3,100", "Insurance, yearly": "2,450", "HOA, monthly": "41", "Gas, monthly": "52", "Water, monthly": "33", "Electricity, monthly": "124",
  "Title, set fee": "810", "Title and closing, percent": "2.35",
};
const tabs = [[/Flip/, "Flip calculator"], [/Cash to close/, "Cash to close calculator"], [/Out of pocket/, "Out-of-pocket calculator"]] as const;

for (const [start, title] of tabs) {
  test(`numbers typed on the ${title} are the same on every other tab`, async ({ page }) => {
    await open(page);
    await switchTo(page, start);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
    await openEverything(page);
    for (const [label, value] of Object.entries(shared)) await field(page, label).fill(value);
    const totals = new Set<string>();
    for (const [tab, name] of tabs) {
      await switchTo(page, tab);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
      await openEverything(page);
      for (const [label, value] of Object.entries(shared)) await expect(field(page, label), `${label} on ${name}`).toHaveValue(value);
      const total = async (title: string) => (await page.locator("tr.is-total", { hasText: title }).first().locator("td").innerText()).trim();
      const loan = await page.locator(".tile", { hasText: "Total loan" }).locator("dd").innerText();
      totals.add([loan, await total("Total at closing"), await total("Total after closing")].join(" "));
    }
    expect([...totals]).toHaveLength(1);
  });
}

test("the loan the lender approved is the same on every tab", async ({ page }) => {
  await open(page);
  for (const [label, value] of [["After repair value (ARV)", "500,000"], ["Purchase price", "200,000"], ["Rehab cost", "100,000"]]) await field(page, label).fill(value);
  await page.getByLabel("Add a cushion for surprises").uncheck();
  await field(page, "Loan is based on").selectOption({ label: "What the lender approved" });
  await field(page, "Lender approved, for the house").fill("180,000");
  await field(page, "Lender approved, for the rehab").fill("90,000");
  for (const [tab] of tabs) {
    await switchTo(page, tab);
    await expect(field(page, "Loan is based on")).toHaveValue("approved");
    await expect(page.locator(".tile", { hasText: "Total loan" }).locator("dd")).toHaveText("$270,000");
  }
});

test("a percent typed as a decimal gets a warning, and one tap fixes it", async ({ page }) => {
  await open(page);
  await field(page, "Points").fill("0.02");
  await expect(page.getByText("This is 0.02%. Did you mean 2%?")).toBeVisible();
  await page.getByRole("button", { name: "Use 2%", exact: true }).click();
  await expect(field(page, "Points")).toHaveValue("2");
  await expect(page.getByText(/Did you mean/)).toBeHidden();
  // Their own share, typed where the lender's goes.
  await field(page, "Lender pays, percent of price").fill("10");
  await page.getByRole("button", { name: "Use 90%", exact: true }).click();
  await expect(field(page, "Lender pays, percent of price")).toHaveValue("90");
  await field(page, "Lender pays, percent of price").fill("0.9");
  await page.getByRole("button", { name: "Use 90%", exact: true }).click();
  await expect(field(page, "Lender pays, percent of price")).toHaveValue("90");
});

test("the checklist counts, warns, and is still there after a reload", async ({ page }) => {
  await open(page);
  await field(page, "After repair value (ARV)").fill("400,000");
  await field(page, "Purchase price").fill("200,000");
  await openEverything(page);
  await page.getByRole("group", { name: "Walked it in person" }).getByLabel("Good").check();
  await page.getByRole("group", { name: "Not in a flood zone" }).getByLabel("Problem").check();
  await expect(page.getByText("1 problem to solve before you offer")).toBeVisible();
  await expect(page.locator(".house-bar-state")).toHaveText("Saved");
  await page.reload();
  await expect(page.locator(".checklist-summary")).toContainText("2 of 8 checked");
  await openEverything(page);
  await expect(page.getByRole("group", { name: "Walked it in person" }).getByLabel("Good")).toBeChecked();
});
