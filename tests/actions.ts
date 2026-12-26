import { readFileSync } from "node:fs";

/** The name of every admin action, read from the file that holds them, so a new one is always tested. */
export const adminActions = [...readFileSync("src/lib/server/admin-actions.ts", "utf8").matchAll(/^ {2}"([a-z-]+)": async/gm)].map(([, name]) => name);
if (adminActions.length !== 13) throw new Error("The list of admin actions changed. Check that each one is tested, then change this number.");
