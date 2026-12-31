import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  // "server-only" only means something to Next.js, which stops such a file from reaching the browser.
  resolve: { alias: { "server-only": fileURLToPath(new URL("./src/lib/not-used.ts", import.meta.url)), "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: { include: ["tests/*.test.ts", "tests/proof/*.test.ts"] },
});
