import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { answer, example, open, openEverything, pages, tryExample, typeHugeDeal } from "./helpers";

/** Phones, a phone on its side, iPads both ways up, laptops and a big desktop screen. */
const sizes = [
  [320, 568], [375, 667], [390, 844], [430, 932], [844, 390], [768, 1024], [820, 1180], [1024, 768], [1024, 1366], [1180, 820],
  [1280, 800], [1440, 900], [1920, 1080], [2560, 1440],
];

/** Looks at the page the way a person would, and lists what is wrong with it. */
function findLayoutProblems() {
  const problems: string[] = [];
  const name = (element: Element) =>
    `${element.tagName.toLowerCase()}${element.id ? `#${element.id}` : `.${element.className}`} "${(element.textContent ?? "").trim().slice(0, 40)}"`;
  const page = document.documentElement;
  if (page.scrollWidth > page.clientWidth) problems.push(`the page scrolls sideways: ${page.scrollWidth} is wider than ${page.clientWidth}`);

  const visible = (element: Element) => element.checkVisibility() && !element.closest(".visually-hidden, .skip-link, .results-bar");
  for (const element of document.querySelectorAll("a, button, summary, input, select, textarea")) {
    if (!visible(element)) continue;
    const { width, height } = element.getBoundingClientRect();
    if (width < 43.5 || height < 43.5) problems.push(`too small to tap, ${width.toFixed()} by ${height.toFixed()}: ${name(element)}`);
    if (element.matches("input, select, textarea")) {
      if (parseFloat(getComputedStyle(element).fontSize) < 16) problems.push(`text under 16px: ${name(element)}`);
      if (element.matches("input:not([type=date])") && element.id !== "address" && element.scrollWidth > element.clientWidth + 1) problems.push(`number cut off: ${name(element)}`);
    }
  }

  const texts = [...document.querySelectorAll("h1, h2, p, label, dt, dd, th, td, .rating, .field-box, .field-notes, .default-note, .table-title, .table-total, .button, .category-tabs button, .switcher a, .site-footer a")]
    .filter((element) => visible(element) && element.getBoundingClientRect().height > 0)
    .map((element) => ({ element, box: element.getBoundingClientRect() }));
  texts.forEach(({ element, box }, i) => {
    // The touch area of an "i" button reaches 8px past what can be seen.
    const allowed = element.querySelector(".tip") ? 9 : 1;
    if (element.scrollWidth > element.clientWidth + allowed && element.clientWidth > 0) problems.push(`text cut off: ${name(element)}`);
    if (parseFloat(getComputedStyle(element).fontSize) < 14) problems.push(`text under 14px: ${name(element)}`);
    for (const other of texts.slice(i + 1)) {
      if (element.contains(other.element) || other.element.contains(element)) continue;
      const across = Math.min(box.right, other.box.right) - Math.max(box.left, other.box.left);
      const down = Math.min(box.bottom, other.box.bottom) - Math.max(box.top, other.box.top);
      if (across > 2 && down > 2) problems.push(`overlap: ${name(element)} and ${name(other.element)}`);
    }
  });
  return problems;
}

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
        for (const [width, height] of sizes) {
          await page.setViewportSize({ width, height });
          expect(await page.evaluate(findLayoutProblems), `${width} by ${height} ${fill}`).toEqual([]);
        }
      }
    });
  }
});

for (const path of pages) {
  test(`${path} passes the automated accessibility checks`, async ({ page }) => {
    const check = async () => {
      const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]).analyze();
      expect(violations.map(({ id, nodes }) => `${id}: ${nodes.map(({ target }) => target).join(", ")}`)).toEqual([]);
    };
    await open(page, path);
    await check();
    if (path === "/") await tryExample(page);
    else await page.getByRole("button", { name: "Try an example" }).click();
    await openEverything(page);
    await page.locator(".tip-button").first().click();
    await check();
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
