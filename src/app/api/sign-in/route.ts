import type { AuthError } from "@supabase/supabase-js";
import { nextStep, type Person } from "@/lib/person";
import { forAnyone, Problem, run, text } from "@/lib/server/api";
import { Unreachable } from "@/lib/server/session";
import { asPerson } from "@/lib/server/supabase";
import { checkOnce } from "@/lib/server/wrong-tries";

const isDown = ({ status }: AuthError) => !status || status >= 500;

/** The email and password form. The answer is the same whether the email or the password is wrong. */
export const POST = forAnyone(async ({ request, body }) => {
  const email = text(body.email, 254).toLowerCase();
  const password = typeof body.password === "string" ? body.password.slice(0, 200) : "";
  if (!email || !password) throw new Problem("Type your email and your password.");

  const db = await asPerson();
  const check = async () => {
    const { error } = await db.auth.signInWithPassword({ email, password });
    if (error && isDown(error)) throw new Unreachable(error.message);
    if (error?.status === 429) throw new Problem("Too many people are signing in at once. Try again in a few minutes.", 429);
    return !error;
  };
  await checkOnce(request, email, check, "That email and password do not match. Try again, or contact your admin.");

  const person = (await run(db.rpc("my_session"))) as Person | null;
  if (!person) {
    await db.auth.signOut({ scope: "local" });
    throw new Problem("This account is turned off. Contact your admin.", 403);
  }
  return { step: nextStep(person) };
});
