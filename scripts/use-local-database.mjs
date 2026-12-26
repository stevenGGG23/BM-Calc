import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { stop } from "./project.mjs";

/** Points this computer's copy of the site at the test database started with `npx supabase start`. */
const file = ".env.local";
if (existsSync(file) && !/^SUPABASE_URL="?http:\/\/(127\.0\.0\.1|localhost)[:/]/m.test(readFileSync(file, "utf8"))) {
  stop(".env.local belongs to another project. Rename it first, so its keys are not lost. Nothing was changed.");
}
const answer = execFileSync("npx", ["supabase", "status", "-o", "env"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
const value = (name) => new RegExp(`^${name}="?(.*?)"?$`, "m").exec(answer)?.[1] ?? stop("Start the test database first: npx supabase start");
writeFileSync(
  file,
  `SUPABASE_URL=${value("API_URL")}\nSUPABASE_PUBLISHABLE_KEY=${value("PUBLISHABLE_KEY")}\nSUPABASE_SECRET_KEY=${value("SECRET_KEY")}\nCRON_SECRET=${randomUUID()}\n`,
);
console.log("Done. .env.local now uses the test database on this computer.");
