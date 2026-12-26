/** Fails when a file in the project contains an emoji. Runs as part of `npm run lint`. */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const emoji = /(?![\u00a9\u00ae\u2122])[\p{Extended_Pictographic}\p{Regional_Indicator}\u{fe0f}\u{20e3}]/u;
const notText = /\.(png|ico|jpe?g|webp|woff2?|pdf|zip|xlsx|docx)$/;

const files = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard", "--deduplicate"], { encoding: "utf8" });
const found = [];
for (const file of files.split("\0")) {
  if (!file || notText.test(file)) continue;
  let text;
  try {
    text = readFileSync(file, "utf8");
  } catch {
    continue; // Deleted, but not committed yet.
  }
  text.split("\n").forEach((line, i) => {
    if (emoji.test(line)) found.push(`${file}:${i + 1}`);
  });
}

if (found.length > 0) {
  console.error(`Emoji found. Please remove them:\n${found.join("\n")}`);
  process.exit(1);
}
