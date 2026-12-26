import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies, headers } from "next/headers";
import type { Database } from "./database.types";
import { sessionCookie, supabaseSettings } from "./settings";

/** Acts as the person who is signed in, so every rule in the database applies to what it does. */
export async function asPerson() {
  const { url, publishableKey } = supabaseSettings();
  const [jar, sent] = await Promise.all([cookies(), headers()]);
  return createServerClient<Database>(url, publishableKey, {
    cookieOptions: sessionCookie(sent.get("x-forwarded-proto")),
    cookies: {
      getAll: () => jar.getAll(),
      setAll(changed) {
        try {
          changed.forEach(({ name, value, options }) => jar.set(name, value, options));
        } catch {
          // Pages cannot set cookies. src/proxy.ts already renewed them before the page started.
        }
      },
    },
  });
}

/**
 * Acts as the site itself, with the secret key, which goes around every rule. Only for what nobody can do as
 * themselves: making logins and passwords, counting wrong tries, and the daily cleanup.
 */
export function asSite() {
  const { url, secretKey } = supabaseSettings();
  return createClient<Database>(url, secretKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
}
