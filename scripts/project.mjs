import { randomInt } from "node:crypto";
import { existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

/** The project these commands work on: whatever .env.local says. Its keys are never printed. */
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

export function setting(name) {
  const value = process.env[name]?.trim();
  if (!value) stop(`${name} is missing. Put it in .env.local. SETUP.md says where to find it.`);
  return value;
}

export function stop(message) {
  console.error(`\n${message}\n`);
  process.exit(1);
}

export const connect = (key) => createClient(setting("SUPABASE_URL"), setting(key), { auth: { persistSession: false, autoRefreshToken: false } });

/** The answer, or a stop with the reason. */
export async function must(call) {
  const { data, error } = await call;
  if (error) stop(error.message || "Could not reach the Supabase project. Check SUPABASE_URL in .env.local.");
  return data;
}

/** The same kind the admin page makes: easy to read, with no letters that look alike. */
export function temporaryPassword() {
  const letters = "abcdefghjkmnpqrstuvwxyz23456789";
  const group = () => Array.from({ length: 4 }, () => letters[randomInt(letters.length)]).join("");
  return [group(), group(), group()].join("-");
}
