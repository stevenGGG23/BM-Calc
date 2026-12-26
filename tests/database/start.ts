import { execFileSync } from "node:child_process";

/** Reads the address and keys of the Supabase on this computer, unless the environment already has them. */
export default function start() {
  if (process.env.SUPABASE_URL) return;
  const found = Object.fromEntries(
    execFileSync("npx", ["supabase", "status", "-o", "env"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })
      .split("\n")
      .flatMap((line) => /^(\w+)="?(.*?)"?$/.exec(line)?.slice(1, 3) ?? [])
      .reduce<string[][]>((pairs, part, i) => (i % 2 ? pairs.at(-1)!.push(part) : pairs.push([part]), pairs), []),
  );
  if (!found.API_URL) throw new Error("Start the local database first: npx supabase start");
  Object.assign(process.env, { SUPABASE_URL: found.API_URL, SUPABASE_PUBLISHABLE_KEY: found.PUBLISHABLE_KEY, SUPABASE_SECRET_KEY: found.SECRET_KEY });
}
