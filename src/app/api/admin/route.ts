import { adminActions, type AdminAction } from "@/lib/server/admin-actions";
import { forAdmin, Problem, run } from "@/lib/server/api";
import { asPerson, asSite } from "@/lib/server/supabase";

/** Older lines of the log. */
export const GET = forAdmin(async ({ request }) => {
  const before = Number(new URL(request.url).searchParams.get("before"));
  return { log: await run((await asPerson()).rpc("admin_read_log", Number.isSafeInteger(before) && before > 0 ? { before } : {})) };
});

/** The one way in for every action on the admin page, so the check for an admin cannot be forgotten on any of them. */
export const POST = forAdmin(async ({ body }) => {
  const action = String(body.action);
  if (!Object.hasOwn(adminActions, action)) throw new Problem("There is no such action.", 404);
  return adminActions[action as AdminAction]({ body, db: await asPerson(), site: asSite() });
});
