import "server-only";
import { createHmac } from "node:crypto";
import { Problem, run } from "./api";
import { supabaseSettings } from "./settings";
import { asSite } from "./supabase";

const scramble = (value: string) => createHmac("sha256", supabaseSettings().secretKey).update(value).digest("base64url");
const placeOf = (request: Request) => request.headers.get("x-forwarded-for")?.split(",")[0].trim() || request.headers.get("x-real-ip") || "unknown";

/** Every wrong answer takes at least this long, so how fast it comes back says nothing about whether an email exists. */
const WRONG_TAKES_MS = 900;

/**
 * Runs one check of a password or code. Too many wrong ones in a row means waiting 15 minutes. `who` is what
 * the tries are counted under, whether or not it exists.
 */
export async function checkOnce(request: Request, who: string, check: () => Promise<boolean>, wrong: string): Promise<void> {
  const started = Date.now();
  const keys = { email_key: scramble(who), place_key: scramble(placeOf(request)) };
  if (!(await run(asSite().rpc("start_sign_in", keys)))) {
    throw new Problem("Too many wrong tries. Wait 15 minutes and try again, or ask your admin for help.", 429);
  }
  if (await check()) {
    await run(asSite().rpc("finish_sign_in", { email_key: keys.email_key }));
    return;
  }
  await new Promise((resolve) => setTimeout(resolve, started + WRONG_TAKES_MS - Date.now()));
  throw new Problem(wrong);
}
