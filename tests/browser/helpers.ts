import { expect, type Locator, type Page } from "@playwright/test";
import { calculators } from "../../src/config/calculators";

export const pages = calculators.map(({ path }) => path);

/** The big number at the top of the results. */
export const answer = (page: Page): Locator => page.locator(".answer-value");

export async function open(page: Page, path = "/") {
  await page.goto(path);
  await expect(page.locator(".columns")).not.toHaveClass(/is-waiting/);
}

/** A field, by the exact words of its label. The "i" button next to it mentions the same words. */
export const field = (page: Page, label: string): Locator => page.getByLabel(label, { exact: true });

/** Switches calculator the way a person does, with the tabs in the header. */
export const switchTo = (page: Page, name: RegExp) =>
  page.getByRole("navigation", { name: "Calculators" }).getByRole("link", { name }).click();

/** What the example house shows. */
export const example = { arv: "389,000", price: "205,000", maxOffer: "215,700", profit: "$62,178", cashToClose: "$29,468", rehab: "$70,400" };

export async function tryExample(page: Page) {
  await page.getByRole("button", { name: "Try an example" }).click();
  await expect(field(page, "After repair value (ARV)")).toHaveValue(example.arv);
}

/** The longest things people really type. The Out of pocket page has its own, shorter set of fields. */
export async function typeHugeDeal(page: Page, path = "/") {
  if (path === "/out-of-pocket") {
    for (const [label, value] of [["After repair value (ARV)", "112,750,000"], ["Purchase price", "84,250,000"], ["Rehab cost", "12,100,000"], ["Property taxes, yearly", "1,215,000"], ["Fee for each draw", "1,250"]])
      await field(page, label).fill(value);
    await field(page, "Interest is charged on").selectOption({ label: "Only money drawn so far" });
    await field(page, "Cash we have (optional)").fill("9,500,000");
    return;
  }
  await field(page, "Property address").fill("12345 North Old Hickory Boulevard Extension, Building 14, Unit 2207, Hendersonville, Tennessee 37075-1234, United States of America");
  await field(page, "After repair value (ARV)").fill("112,750,000");
  await field(page, "Purchase price").fill("84,250,000");
  await field(page, "Rehab cost").fill("12,100,000");
  await field(page, "Property taxes, yearly").fill("1,215,000");
}

export async function openEverything(page: Page) {
  await page.evaluate(() => document.querySelectorAll("details").forEach((part) => (part.open = true)));
}
