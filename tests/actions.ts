import { readFileSync } from "node:fs";

/** The name of every admin action, read from the file that holds them, so a new one is always tested. */
export const adminActions = [...readFileSync("src/lib/server/admin-actions.ts", "utf8").matchAll(/^ {2}"([a-z-]+)": async/gm)].map(([, name]) => name);
if (adminActions.length < 14) throw new Error("The admin actions were not found.");
