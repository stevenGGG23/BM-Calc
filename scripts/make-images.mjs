/**
 * Makes every browser icon from the files in public/logo. Run with `npm run images` after changing the logo.
 * The link preview picture makes itself, in src/app/opengraph-image.tsx.
 */
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { chromium } from "@playwright/test";

const BLACK = "#101012";

const asUrl = (svg) => `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
const appIcon = await readFile("public/logo/app-icon.svg", "utf8");
const markOnly = appIcon.replace(/<rect[^>]*\/>/, "");

const browser = await chromium.launch();

async function render(html, width, height = width) {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.setContent(
    `<style>*{margin:0;box-sizing:border-box}body{width:${width}px;height:${height}px;overflow:hidden}img{display:block}</style>${html}`,
    { waitUntil: "networkidle" },
  );
  await page.evaluate(() => document.fonts.ready);
  const png = await page.screenshot({ omitBackground: true });
  await page.close();
  return png;
}

/** The icon with its own rounded corners. */
const rounded = (size) => render(`<img src="${asUrl(appIcon)}" width="${size}" height="${size}">`, size);

/** The logo on a full black square, for phones that cut their own shape. */
const square = (size, logoShare) => {
  const logo = Math.round(size * logoShare);
  return render(
    `<body style="background:${BLACK};display:grid;place-items:center"><img src="${asUrl(markOnly)}" width="${logo}" height="${logo}">`,
    size,
  );
};

/** An .ico file is a short index followed by ordinary PNG files. */
function makeIco(images) {
  const header = Buffer.alloc(6 + images.length * 16);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  images.forEach(({ size, png }, i) => {
    const at = 6 + i * 16;
    header.writeUInt8(size, at);
    header.writeUInt8(size, at + 1);
    header.writeUInt16LE(1, at + 4);
    header.writeUInt16LE(32, at + 6);
    header.writeUInt32LE(png.length, at + 8);
    header.writeUInt32LE(offset, at + 12);
    offset += png.length;
  });
  return Buffer.concat([header, ...images.map(({ png }) => png)]);
}

await mkdir("public/icons", { recursive: true });
const icoSizes = await Promise.all([16, 32, 48].map(async (size) => ({ size, png: await rounded(size) })));
await writeFile("src/app/favicon.ico", makeIco(icoSizes));
await copyFile("public/logo/app-icon.svg", "src/app/icon.svg");
await writeFile("src/app/apple-icon.png", await square(180, 1));
await writeFile("public/icons/icon-192.png", await rounded(192));
await writeFile("public/icons/icon-512.png", await rounded(512));
// Android can crop a maskable icon to a circle, so the logo stays well inside the middle.
await writeFile("public/icons/icon-maskable-512.png", await square(512, 0.8));

await browser.close();
