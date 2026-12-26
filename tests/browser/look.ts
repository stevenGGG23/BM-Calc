import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

/** Phones, a phone on its side, iPads both ways up, laptops and a big desktop screen. */
export const sizes: [number, number][] = [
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

  const visible = (element: Element) => element.checkVisibility() && !element.closest(".visually-hidden, .skip-link, .results-bar, .add-bar");
  for (const element of document.querySelectorAll("a, button, summary, input, select, textarea")) {
    if (!visible(element)) continue;
    const { width, height } = element.getBoundingClientRect();
    if (width < 43.5 || height < 43.5) problems.push(`too small to tap, ${width.toFixed()} by ${height.toFixed()}: ${name(element)}`);
    if (element.matches("input, select, textarea")) {
      if (parseFloat(getComputedStyle(element).fontSize) < 16) problems.push(`text under 16px: ${name(element)}`);
      if (element.matches("input[inputmode=decimal]") && element.scrollWidth > element.clientWidth + 1) problems.push(`number cut off: ${name(element)}`);
    }
  }

  const texts = [...document.querySelectorAll("h1, h2, p, label, dt, dd, th, td, .rating, .field-box, .field-notes, .default-note, .table-title, .table-total, .button, .category-tabs button, .switcher a, .places a, .site-footer a, .row-card strong, .members strong, .status, .help")]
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

export async function expectGoodLayout(page: Page, at = sizes, note = "") {
  for (const [width, height] of at) {
    await page.setViewportSize({ width, height });
    expect(await page.evaluate(findLayoutProblems), `${width} by ${height} ${note}`).toEqual([]);
  }
}

export async function expectAccessible(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]).analyze();
  expect(violations.map(({ id, nodes }) => `${id}: ${nodes.map(({ target }) => target).join(", ")}`)).toEqual([]);
}
