import { houseName, sameName } from "@/lib/house";
import { readChanges, readDeal } from "@/lib/saved-deal";
import { forPerson, id, Problem, run, text } from "@/lib/server/api";
import { getHouse, toHouse } from "@/lib/server/houses";
import { asPerson } from "@/lib/server/supabase";

async function find(house: string) {
  const found = await getHouse(id(house));
  if (!found) throw new Problem("That house is not in your list.", 404);
  return found;
}

export const GET = forPerson(["ready"], async (input) => find(input.id));

/** Saves what was typed. A new house sends everything, and after that only the fields that changed. */
export const PUT = forPerson(["ready"], async ({ body, ...input }) => {
  const isNew = body.isNew === true;
  const changes = isNew ? readDeal(body.changes) : readChanges(body.changes);
  if (!changes) throw new Problem("There is nothing to save.");
  const rows = await run((await asPerson()).rpc("save_house", { house: id(input.id), changes: changes as never, is_new: isNew }));
  if (!rows?.[0]) throw new Problem("That house is not in your list.", 404);
  return toHouse(rows[0]);
});

/** Deletes a house, or brings it back. */
export const PATCH = forPerson(["ready"], async ({ body, ...input }) => {
  const house = await find(input.id);
  const remove = body.deleted === true;
  if (remove && !sameName(text(body.typedName, 200), houseName(house.deal.address))) {
    throw new Problem("The name does not match. Type it exactly to delete the house.");
  }
  const deleted_at = remove ? new Date().toISOString() : null;
  await run((await asPerson()).from("houses").update({ deleted_at }).eq("id", house.id));
});
