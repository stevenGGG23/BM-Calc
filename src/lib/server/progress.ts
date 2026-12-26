import "server-only";
import { parseDay } from "@/lib/format";
import type { Stage, StageLine } from "@/lib/progress";
import { id, Problem, run, text } from "./api";
import { asPerson } from "./supabase";

type Db = Awaited<ReturnType<typeof asPerson>>;
type Fields = Record<string, unknown>;

/** The stages of one house, in order. */
export async function getStages(house: string): Promise<Stage[]> {
  const rows = await run((await asPerson()).from("stages").select("id, name, worth, done_on, note").eq("house_id", house).order("position").order("name"));
  return (rows ?? []).map(({ done_on, ...stage }) => ({ ...stage, date: done_on ?? "" }));
}

/** The stages of every house of the company, by house. */
export async function allStages(): Promise<Record<string, StageLine[]>> {
  return (await run((await asPerson()).rpc("house_progress"))) as unknown as Record<string, StageLine[]>;
}

function readStage(body: Fields) {
  const name = text(body.name, 80);
  if (!name) throw new Problem("Type a name for the stage.");
  if (!Number.isInteger(body.worth) || (body.worth as number) < 0 || (body.worth as number) > 1000) throw new Problem("The worth is a whole number from 0 to 1,000.");
  const date = text(body.date, 10);
  const day = parseDay(date);
  if (date && !(day && day.getFullYear() >= 2000 && day.getFullYear() < 2100)) throw new Problem("Pick a real date.");
  return { name, worth: body.worth as number, done_on: date || null, note: text(body.note, 500) };
}

/** Everything that can change about the stages. Each runs with the person's own rights. */
export const stageActions = {
  save: async (db: Db, house: string, body: Fields) => {
    const done = await run(db.from("stages").update(readStage(body)).eq("house_id", house).eq("id", id(body.id)).select("id"));
    if (done?.length !== 1) throw new Problem("Someone took this stage off the list.", 404);
  },
  add: async (db: Db, house: string, body: Fields) => {
    const { data } = await db.from("stages").select("position").eq("house_id", house).order("position", { ascending: false }).limit(200);
    if ((data?.length ?? 0) >= 100) throw new Problem("A house can have up to 100 stages.");
    await run(db.from("stages").insert({ ...readStage(body), id: id(body.id), house_id: house, position: (data?.[0]?.position ?? 0) + 1 }));
  },
  remove: async (db: Db, house: string, body: Fields) => run(db.from("stages").delete().eq("house_id", house).eq("id", id(body.id))),
  order: async (db: Db, house: string, body: Fields) => {
    if (!Array.isArray(body.ids) || body.ids.length > 100) throw new Problem("The order was not understood. Refresh the page and try again.");
    await run(db.rpc("order_stages", { house, stage_ids: body.ids.map(id) }));
  },
} satisfies Record<string, (db: Db, house: string, body: Fields) => Promise<unknown>>;
export type StageAction = keyof typeof stageActions;
