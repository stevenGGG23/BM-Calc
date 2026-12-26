import { forPerson, id, Problem } from "@/lib/server/api";
import { expenseActions, getBook, openHouse, type ExpenseAction } from "@/lib/server/expenses";
import { asPerson } from "@/lib/server/supabase";

async function book(house: string) {
  const found = await getBook(id(house));
  if (found) return found;
  await openHouse(await asPerson(), house);
  throw new Problem("That house is not in your list.", 404);
}

export const GET = forPerson(["ready"], async (input) => book(input.id));

/** Makes one change, and answers with everything as it is afterwards. */
export const POST = forPerson(["ready"], async ({ body, ...input }) => {
  const action = String(body.action);
  if (!Object.hasOwn(expenseActions, action)) throw new Problem("There is no such action.", 404);
  await openHouse(await asPerson(), id(input.id));
  await expenseActions[action as ExpenseAction](await asPerson(), id(input.id), body);
  return book(input.id);
});
