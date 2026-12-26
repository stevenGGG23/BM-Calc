import { forPerson, run } from "@/lib/server/api";
import { asPerson } from "@/lib/server/supabase";

/**
 * Open pages ask this every few seconds. A 401 sends them to the sign-in page, and the number tells them when
 * someone else in the company has changed the house on screen.
 */
export const GET = forPerson(["ready"], async ({ request }) => {
  const house = new URL(request.url).searchParams.get("house");
  if (!house) return { revision: null };
  const row = await run((await asPerson()).from("houses").select("revision").eq("id", house).maybeSingle());
  return { revision: row?.revision ?? null };
});
