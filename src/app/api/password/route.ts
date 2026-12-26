import { createClient } from "@supabase/supabase-js";
import { nextStep, passwordProblem } from "@/lib/person";
import { forPerson, Problem, run } from "@/lib/server/api";
import { supabaseSettings } from "@/lib/server/settings";
import { asPerson, asSite } from "@/lib/server/supabase";
import { checkOnce } from "@/lib/server/wrong-tries";

/** Supabase Auth checks and keeps passwords. Here one only passes through. */
export const POST = forPerson(["password", "ready"], async ({ request, body, person }) => {
  const [current, password] = [body.current, body.password].map((value) => (typeof value === "string" ? value : ""));
  const problem = passwordProblem(password);
  if (problem) throw new Problem(problem);

  // A phone left unlocked should not be enough to take over someone's account.
  if (nextStep(person) === "ready") {
    const { url, publishableKey } = supabaseSettings();
    const apart = createClient(url, publishableKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const check = async () => !(await apart.auth.signInWithPassword({ email: person.email, password: current })).error;
    await checkOnce(request, person.email, check, "That is not your current password.");
    await apart.auth.signOut({ scope: "local" });
  }

  const db = await asPerson();
  const { error } = await db.auth.updateUser({ password });
  if (error?.code === "same_password") throw new Problem("Choose a different password from the one you have now.");
  if (error?.code === "weak_password") throw new Problem("That password is too easy to guess. Make it longer or less common.");
  if (error) throw new Error(error.message);
  await run(asSite().rpc("password_was_chosen", { person: person.id }));
  await db.auth.signOut({ scope: "others" });
});
