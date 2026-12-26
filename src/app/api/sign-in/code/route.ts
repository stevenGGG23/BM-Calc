import { nextStep } from "@/lib/person";
import { forPerson, Problem, text } from "@/lib/server/api";
import { asPerson } from "@/lib/server/supabase";
import { checkOnce } from "@/lib/server/wrong-tries";

/** The six digits from an admin's authenticator app, at every sign-in and once more when the app is being set up. */
export const POST = forPerson(["code", "authenticator"], async ({ request, body, person }) => {
  const code = text(body.code, 12).replace(/\D/g, "");
  if (code.length !== 6) throw new Problem("Type the 6 digits from your authenticator app.");

  const db = await asPerson();
  const { data } = await db.auth.mfa.listFactors();
  const wanted = nextStep(person) === "code" ? "verified" : "unverified";
  const factor = data?.all.find(({ factor_type, status }) => factor_type === "totp" && status === wanted);
  if (!factor) throw new Problem("Refresh the page and try again.");
  const check = async () => !(await db.auth.mfa.challengeAndVerify({ factorId: factor.id, code })).error;
  await checkOnce(request, `code ${person.id}`, check, "That code does not match. The app shows a new one every 30 seconds, so use the newest.");
});
