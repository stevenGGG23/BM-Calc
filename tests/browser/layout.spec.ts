import { answer, example, expect, open, openEverything, pages, test, tryExample, typeHugeDeal } from "./helpers";
import { expectAccessible, expectGoodLayout, sizes } from "./look";

test.describe("at every size", () => {
  // Layout is the same at any pixel density. A desktop-sized page at a phone's triple density takes gigabytes of memory.
  test.use({ deviceScaleFactor: 1 });

  for (const path of pages) {
    test(`${path} fits every screen, even with a long address and prices in the millions`, async ({ page }, { project }) => {
      test.skip(project.name === "android", "The laptop project covers the same browser engine.");
      const huge = "tests a huge deal";
      const own = path === "/out-of-pocket";
      await open(page, own ? path : "/");
      await typeHugeDeal(page, path);
      if (path !== "/" && !own) await open(page, path);
      for (const fill of ["", huge]) {
        if (!fill) await page.getByRole("button", { name: "Start over" }).click();
        else await page.getByRole("button", { name: "Undo" }).click();
        await openEverything(page);
        await expectGoodLayout(page, sizes, fill);
      }
    });
  }
});

for (const path of pages) {
  test(`${path} passes the automated accessibility checks`, async ({ page }) => {
    await open(page, path);
    await expectAccessible(page);
    if (path === "/") await tryExample(page);
    else await page.getByRole("button", { name: "Try an example" }).click();
    await openEverything(page);
    await page.locator(".tip-button").first().click();
    await expectAccessible(page);
  });
}

test("the results bar never covers the field in use", async ({ page }, { project }) => {
  await open(page);
  await tryExample(page);
  const bar = page.locator(".results-bar");
  if (project.name === "laptop") {
    await expect(bar).toBeHidden();
    await page.setViewportSize({ width: 390, height: 700 });
  }
  await expect(bar).toBeVisible();
  await expect(bar).toContainText(example.profit);
  for (const id of ["feePerDraw", "warranty", "otherSelling", "targetReturn"]) {
    if (project.name !== "laptop") {
      // Phones have no room to spare once the keyboard is up, so the bar goes away.
      await page.locator(`#${id}`).tap();
      await expect(bar).toBeHidden();
      continue;
    }
    // Narrow laptop windows scroll the field clear of the bar.
    await page.locator(`#${id}`).focus();
    const [field, top] = [await page.locator(`#${id}`).boundingBox(), (await bar.boundingBox())!.y];
    expect(field!.y + field!.height, id).toBeLessThanOrEqual(top);
  }
  await page.locator("#targetReturn").blur();
  await expect(bar).toBeVisible();
  await bar.click();
  await expect(answer(page)).toBeInViewport();
});

test("number fields open the number keyboard", async ({ page }) => {
  await open(page);
  await openEverything(page);
  const modes = await page.locator("input[type=text]:not(#address, #exitPlan, #evaluator)").evaluateAll((fields) => fields.map((field) => (field as HTMLInputElement).inputMode));
  expect(modes.length).toBeGreaterThan(35);
  expect(new Set(modes)).toEqual(new Set(["decimal"]));
});

test("the i buttons explain a word by tap, hover and keyboard", async ({ page }, { project }) => {
  await open(page);
  const button = page.getByRole("button", { name: /After repair value/ }).first();
  const bubble = page.locator(".tip-bubble");
  await button.click();
  await expect(bubble).toBeVisible();
  await expect(bubble).toBeInViewport({ ratio: 1 });
  await page.keyboard.press("Escape");
  await expect(bubble).toBeHidden();
  if (project.name === "laptop") {
    await page.mouse.move(5, 5);
    await button.hover();
    await expect(bubble).toBeVisible();
    await page.mouse.move(5, 5);
    await expect(bubble).toBeHidden();
    await button.focus();
    await page.keyboard.press("Enter");
    await expect(bubble).toBeVisible();
  }
});

test("works from the keyboard alone", async ({ page }, { project }) => {
  test.skip(project.name !== "laptop", "Phones have no Tab key.");
  await open(page);
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to main content" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("main")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("main").getByRole("link", { name: "All houses" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Try an example" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(answer(page)).toHaveText(example.profit);
  const reached: { name: string; outlined: boolean }[] = [];
  for (let i = 0; i < 130; i++) {
    await page.keyboard.press("Tab");
    const stop = await page.evaluate(() => {
      const element = document.activeElement!;
      const outlined = [element, element.parentElement!].some((part) => getComputedStyle(part).outlineStyle === "solid");
      return element === document.body ? null : { name: element.id || element.textContent!.trim().slice(0, 30), outlined };
    });
    if (stop) reached.push(stop);
  }
  for (const id of ["address", "arv", "purchasePrice", "loanBasis", "targetReturn"]) expect(reached.map(({ name }) => name)).toContain(id);
  // Every stop shows where the focus is, on the control or on the box around it.
  expect(reached.filter(({ outlined }) => !outlined)).toEqual([]);
});
