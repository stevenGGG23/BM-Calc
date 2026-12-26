import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/** Runs against the Supabase on this computer. Start it first with `npx supabase start`. */
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: { include: ["tests/database/*.test.ts"], globalSetup: "tests/database/start.ts", testTimeout: 20_000, hookTimeout: 40_000 },
});
