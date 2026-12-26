import { forPerson, id, Problem } from "@/lib/server/api";
import { openHouse } from "@/lib/server/expenses";
import { getStages, stageActions, type StageAction } from "@/lib/server/progress";
import { asPerson } from "@/lib/server/supabase";

export const GET = forPerson(["ready"], async (input) => {
  await openHouse(await asPerson(), id(input.id));
  return getStages(input.id);
});

/** Makes one change, and answers with all stages as they are afterwards. */
export const POST = forPerson(["ready"], async ({ body, ...input }) => {
  const action = String(body.action);
  if (!Object.hasOwn(stageActions, action)) throw new Problem("There is no such action.", 404);
  const db = await asPerson();
  await openHouse(db, id(input.id));
  await stageActions[action as StageAction](db, input.id, body);
  return getStages(input.id);
});
