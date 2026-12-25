import { readdir, readFile } from "node:fs/promises";
import { brand } from "@/config/brand";
import { calculators } from "@/config/calculators";
import { siteVersion } from "@/config/version";

/** Made once, while the site is being built. */
export const dynamic = "force-static";

/** Every script, style and font of this build, including the PDF maker that only loads when it is needed. */
async function builtFiles(): Promise<string[]> {
  const found = await readdir(".next/static", { recursive: true }).catch(() => []);
  return found.filter((file) => /\.(js|css|woff2)$/.test(file) && !/Manifest\.js$/.test(file)).map((file) => `/_next/static/${file}`);
}

export async function GET() {
  const source = await readFile("src/service-worker.js", "utf8");
  const files = [...(await builtFiles()), brand.logo.horizontal, brand.logo.horizontalWhite, brand.logo.forPdf];
  const script = source
    .replace("__VERSION__", siteVersion)
    .replace('["__PAGES__"]', JSON.stringify(calculators.map(({ path }) => path)))
    .replace('["__FILES__"]', JSON.stringify(files));
  return new Response(script, { headers: { "Content-Type": "text/javascript; charset=utf-8" } });
}
