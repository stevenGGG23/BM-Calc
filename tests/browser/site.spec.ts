import { brand } from "../../src/config/brand";
import { answer, expect, open, pages, test, tryExample } from "./helpers";

test("no console errors on any page", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
  page.on("pageerror", (error) => errors.push(error.message));
  for (const path of pages) await open(page, path);
  await open(page);
  await tryExample(page);
  await page.reload();
  await expect(answer(page)).toBeVisible();
  expect(errors).toEqual([]);
});

test.describe("checked once", () => {
  test.beforeEach(({}, { project }) => test.skip(project.name !== "laptop", "The same in every browser."));

  for (const path of pages) {
    test(`${path} has its own title, description and link preview`, async ({ page }) => {
      await page.goto(path);
      const content = (selector: string) => page.locator(selector).first().getAttribute("content");
      expect(await page.title()).toMatch(/ \| M&B Development$/);
      expect((await content('meta[name="description"]'))!.length).toBeGreaterThan(50);
      expect(await content('meta[property="og:title"]')).toBe(await page.title());
      expect(await content('meta[name="twitter:card"]')).toBe("summary_large_image");
      expect(await content('meta[property="og:image:width"]')).toBe("1200");
      for (const tag of ['meta[property="og:image"]', 'meta[name="twitter:image"]']) {
        const image = new URL((await content(tag))!);
        expect(image.protocol).toMatch(/^https?:$/);
        expect((await page.request.get(image.pathname)).headers()["content-type"]).toBe("image/png");
      }
    });
  }

  test("each page has a different title", async ({ page }) => {
    const titles = new Set<string>();
    for (const path of pages) titles.add(await page.goto(path).then(() => page.title()));
    expect(titles.size).toBe(pages.length);
  });

  test("the footer has the phone numbers, the social links and every calculator", async ({ page }) => {
    await page.goto("/no-such-page");
    const footer = page.getByRole("contentinfo");
    const links = await footer.getByRole("link").evaluateAll((found) => found.map((link) => link.getAttribute("href")));
    expect(links).toEqual(["tel:+16153369846", "tel:+16155541033", ...pages, "https://www.instagram.com/developmentbymb/", "https://www.tiktok.com/@developmentbymb"]);
    await footer.getByRole("link", { name: "Cash to close" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Cash to close calculator");
  });

  test("the & in the name is never shown as code", async ({ page }) => {
    for (const path of [...pages, "/houses", "/account", "/no-such-page"]) {
      // In the page source it has to be written "&amp;" once. Written twice, people would see "&amp;".
      const source = await (await page.request.get(path)).text();
      expect(source, path).toContain("M&amp;B Development");
      expect(source, path).not.toMatch(/&amp;(amp|#38|#x26);/i);

      await page.goto(path);
      const read = await page.evaluate(() => ({
        shown: document.body.innerText,
        spoken: [...document.querySelectorAll("[alt], [aria-label], [title]")].flatMap((part) => ["alt", "aria-label", "title"].map((name) => part.getAttribute(name) ?? "")),
        tags: [...document.querySelectorAll("meta[content]")].map((tag) => tag.getAttribute("content")!),
      }));
      expect([read.shown, ...read.spoken, ...read.tags, await page.title()].filter((text) => /&\w+;|&#/.test(text)), path).toEqual([]);
      expect(read.spoken).toContain(brand.name);
    }
    await page.goto("/");
    for (const tag of ['meta[property="og:site_name"]', 'meta[property="og:title"]', 'meta[property="og:image:alt"]', 'meta[name="twitter:title"]', 'meta[name="application-name"]'])
      expect(await page.locator(tag).first().getAttribute("content"), tag).toContain("M&B Development");
    const manifest = await (await page.request.get("/manifest.webmanifest")).json();
    expect([manifest.name, manifest.short_name]).toEqual(["M&B Development house flip calculators", "M&B Flip"]);
  });

  test("icons and manifest are all there", async ({ page }) => {
    await page.goto("/");
    const links = await page.locator('link[rel="icon"], link[rel="apple-touch-icon"], link[rel="manifest"]').evaluateAll((found) => found.map((link) => link.getAttribute("href")!));
    expect(links.length).toBeGreaterThanOrEqual(4);
    const manifest = await (await page.request.get("/manifest.webmanifest")).json();
    for (const url of [...links, "/favicon.ico", ...manifest.icons.map(({ src }: { src: string }) => src)]) expect((await page.request.get(url)).status(), url).toBe(200);
    expect(manifest.icons.some(({ purpose }: { purpose?: string }) => purpose === "maskable")).toBe(true);
  });

  test("an address that does not exist shows a way back", async ({ page }) => {
    const response = await page.goto("/no-such-page");
    expect(response!.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("This page does not exist");
    await page.getByRole("link", { name: "Open the flip calculator" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Flip calculator");
  });

  test("sends the security headers", async ({ page }) => {
    const headers = (await page.request.get("/")).headers();
    expect(headers["content-security-policy"]).toContain("default-src 'self'");
    expect(headers["content-security-policy"]).not.toContain("unsafe-eval");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["x-powered-by"]).toBeUndefined();
    expect((await page.request.get("/sw.js")).headers()["cache-control"]).toContain("no-cache");
  });
});
