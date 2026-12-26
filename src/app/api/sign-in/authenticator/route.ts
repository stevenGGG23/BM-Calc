import { brand } from "@/config/brand";
import { forPerson } from "@/lib/server/api";
import { asPerson } from "@/lib/server/supabase";

/** Starts setting up an authenticator app. It only counts once the first code from it has been checked. */
export const POST = forPerson(["authenticator"], async () => {
  const db = await asPerson();
  const { data: found } = await db.auth.mfa.listFactors();
  // Left over from a time they opened this page and did not finish.
  for (const { id, status } of found?.all ?? []) if (status === "unverified") await db.auth.mfa.unenroll({ factorId: id });
  const { data, error } = await db.auth.mfa.enroll({ factorType: "totp", issuer: brand.name, friendlyName: "Authenticator app" });
  if (error) throw new Error(error.message);
  return { picture: data.totp.qr_code, key: data.totp.secret };
});
