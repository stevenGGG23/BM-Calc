import { existsSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";

// The tests make their own companies and people in the same database the site uses.
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

/** Runs against the production build, so run `npm run build` first. */
const port = 3100;

export default defineConfig({
  testDir: "tests/browser",
  fullyParallel: true,
  /** A whole flip on a slow machine takes most of the usual 30 seconds. */
  timeout: 60_000,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: { baseURL: `http://localhost:${port}`, trace: "retain-on-failure", serviceWorkers: "block" },
  webServer: { command: `npm run start -- -p ${port}`, port, reuseExistingServer: !process.env.CI },
  projects: [
    { name: "iphone", use: devices["iPhone 15"] },
    { name: "android", use: devices["Pixel 7"] },
    { name: "laptop", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } } },
  ],
});
