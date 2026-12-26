import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import { must, newHouse } from "../database/people";
import { expect, open, openEverything, pages, test, tryExample } from "./helpers";

/** Fields next to each other: their labels start at the same height, and their boxes start and end at the same height. */
function findCrookedRows(): string[] {
  const wrong: string[] = [];
  for (const form of document.querySelectorAll(".fields")) {
    const fields = [...form.querySelectorAll(".field")]
      .filter((field) => field.closest(".fields") === form && field.checkVisibility())
      .map((field) => ({
        name: field.querySelector("label")!.textContent,
        at: field.getBoundingClientRect(),
        label: field.querySelector("label")!.getBoundingClientRect(),
        box: field.querySelector(".field-box")!.getBoundingClientRect(),
      }));
    fields.forEach((one, i) => {
      for (const other of fields.slice(i + 1)) {
        const beside = one.at.right <= other.at.left + 1 || other.at.right <= one.at.left + 1;
        const sameRow = Math.min(one.at.bottom, other.at.bottom) - Math.max(one.at.top, other.at.top) > 40;
        if (!beside || !sameRow) continue;
        // Labels of two lines and of one line both stand right above their box.
        if (Math.abs(one.box.top - other.box.top) > 1) wrong.push(`boxes of "${one.name}" and "${other.name}" are ${Math.abs(one.box.top - other.box.top)}px apart`);
        if (Math.abs(one.box.height - other.box.height) > 1) wrong.push(`boxes of "${one.name}" and "${other.name}" are not equally tall`);
        if (Math.abs(one.label.height - other.label.height) <= 1 && Math.abs(one.label.top - other.label.top) > 1) wrong.push(`labels of "${one.name}" and "${other.name}" are not in line`);
      }
    });
  }
  return wrong;
}

async function expectStraight(page: Page, note: string) {
  for (const width of [768, 1024, 1280, 1640]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(findCrookedRows), `${note} at ${width}`).toEqual([]);
  }
}

test.describe("labels and boxes line up across each row", () => {
  test.beforeEach(({}, { project }) => test.skip(project.name === "android", "The laptop project covers the same browser engine."));

  for (const path of pages) {
    test(path, async ({ page }) => {
      await open(page, path);
      const example = page.getByRole("button", { name: "Try an example" });
      if (path === "/") await tryExample(page);
      else if (await example.isVisible()) await example.click();
      await openEverything(page);
      await expectStraight(page, path);
    });
  }

  test("expenses", async ({ page, student }) => {
    const { id } = await newHouse(student.db, "1 Straight St");
    const pay = (method: string, cents: number) => ({ id: randomUUID(), refund: false, received: true, date: "2026-10-02", cents, method, detail: "", draw: 1, note: "" });
    const bill = { id: randomUUID(), revision: 0, date: "2026-10-01", vendorName: "Ace", description: "", cents: 100_000, category: null, status: "Done", note: "", payments: [pay("Card", 100), pay("Cash", 100)] };
    await must(student.db.rpc("save_bill", { house: id, bill: bill as never, save: randomUUID() }).then((answer) => ({ ...answer, data: true })));
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`/houses/${id}/expenses`);
    await page.getByRole("button", { name: "Filters" }).click();
    await page.getByLabel("Dates paid", { exact: true }).selectOption({ label: "Pick dates" });
    await page.getByRole("button", { name: "Details of Ace" }).click();
    await expect(page.locator("fieldset.pay-row")).toHaveCount(2);
    await expectStraight(page, "expenses");
  });

  test("subs and lenders", async ({ page }) => {
    await page.goto("/contacts");
    await page.getByRole("button", { name: "Add a sub" }).click();
    await page.getByLabel("W-9 received").check();
    await expectStraight(page, "a sub");
  });
});
