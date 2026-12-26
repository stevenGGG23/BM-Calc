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

  /** The part that can be seen: a box that scrolls by itself hides the rest. */
  const seen = (element: Element) => {
    const { left, top, right, bottom } = element.getBoundingClientRect();
    const box = { left, top, right, bottom };
    for (let around = element.parentElement; around && around !== document.body; around = around.parentElement) {
      if (!around.matches(".sheet, .bill-screen-body")) continue;
      const edge = around.getBoundingClientRect();
      Object.assign(box, { left: Math.max(box.left, edge.left), top: Math.max(box.top, edge.top), right: Math.min(box.right, edge.right), bottom: Math.min(box.bottom, edge.bottom) });
    }
    return box;
  };
  /** An open window lies over the page behind it. Everything inside the window still counts. */
  const over = document.querySelector("dialog:modal");
  /** The header, the store and the totals of the table lie over its rows on purpose. A test of their own looks at them. */
  const stuck = (element: Element) => Boolean(element.closest(".sheet thead, .sheet tfoot, .sheet .col-vendorName"));

  const texts = [...document.querySelectorAll("h1, h2, p, label, dt, dd, th, td, .rating, .field-box, .field-notes, .default-note, .table-title, .table-total, .button, .category-tabs button, .switcher a, .places a, .site-footer a, .row-card strong, .members strong, .status, .help")]
    .filter((element) => visible(element) && element.getBoundingClientRect().height > 0 && (!over || over.contains(element)))
    .map((element) => ({ element, box: seen(element) }));
  texts.forEach(({ element, box }, i) => {
    // The touch area of an "i" button reaches 8px past what can be seen.
    const allowed = element.querySelector(".tip") ? 9 : 1;
    if (element.scrollWidth > element.clientWidth + allowed && element.clientWidth > 0) problems.push(`text cut off: ${name(element)}`);
    if (parseFloat(getComputedStyle(element).fontSize) < 14) problems.push(`text under 14px: ${name(element)}`);
    for (const other of texts.slice(i + 1)) {
      if (element.contains(other.element) || other.element.contains(element)) continue;
      if (element.closest(".sheet") && other.element.closest(".sheet") && (stuck(element) || stuck(other.element))) continue;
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
