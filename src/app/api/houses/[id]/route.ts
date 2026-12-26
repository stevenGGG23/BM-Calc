import { canRestore, DAYS_TO_RESTORE, houseName, sameName } from "@/lib/house";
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
  // A deleted house is read-only until it is restored.
  const known = await getHouse(id(input.id));
  if (known?.deletedAt) throw new Problem("This house was deleted. Restore it to change it.", 423);
  const rows = await run((await asPerson()).rpc("save_house", { house: id(input.id), changes: changes as never, is_new: isNew }));
  if (!rows?.[0]) throw new Problem("That house is not in your list.", 404);
  return toHouse(rows[0]);
});

/** Deletes a house, or brings it back. Answers with the house as it is afterwards. */
export const PATCH = forPerson(["ready"], async ({ body, ...input }) => {
  const house = await find(input.id);
  const remove = body.deleted === true;
  if (remove && !sameName(text(body.typedName, 200), houseName(house.deal.address))) {
    throw new Problem("The name does not match. Type it exactly to delete the house.");
  }
  if (!remove && house.deletedAt && !canRestore(house.deletedAt)) throw new Problem(`It was deleted more than ${DAYS_TO_RESTORE} days ago.`);
  // Twice is the same as once.
  if (remove === (house.deletedAt !== null)) return house;
  const deleted_at = remove ? new Date().toISOString() : null;
  const done = await run((await asPerson()).from("houses").update({ deleted_at }).eq("id", house.id).select("id"));
  if (done?.length !== 1) throw new Problem("That house is not in your list.", 404);
  return find(house.id);
});
