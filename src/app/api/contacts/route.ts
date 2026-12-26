import { forPerson, Problem } from "@/lib/server/api";
import { contactActions, getContacts, type ContactAction } from "@/lib/server/contacts";
import { asPerson } from "@/lib/server/supabase";

/** Makes one change, and answers with the whole page as it is afterwards. */
export const POST = forPerson(["ready"], async ({ body }) => {
  const action = String(body.action);
  if (!Object.hasOwn(contactActions, action)) throw new Problem("There is no such action.", 404);
  await contactActions[action as ContactAction](await asPerson(), body);
  return getContacts();
});
