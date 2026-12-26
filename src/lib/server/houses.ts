import "server-only";
import type { House } from "@/lib/house";
import { newDeal, readDeal } from "@/lib/saved-deal";
import { run } from "./api";
import { asPerson } from "./supabase";

const columns = "id, deal, revision, updated_at, deleted_at, editor:people(name)";

interface Row {
  id: string;
  deal: unknown;
  revision: number;
  updated_at: string;
  deleted_at: string | null;
  editor?: { name: string } | null;
}

export const toHouse = ({ id, deal, revision, updated_at, deleted_at, editor }: Row): House => ({
  id,
  deal: readDeal(deal) ?? newDeal(),
  revision,
  updatedAt: updated_at,
  updatedBy: editor?.name ?? null,
  deletedAt: deleted_at,
});

/** Null when there is no such house, or it belongs to another company. Nobody can tell the two apart. */
export async function getHouse(id: string): Promise<House | null> {
  const row = await run((await asPerson()).from("houses").select(columns).eq("id", id).maybeSingle());
  return row && toHouse(row);
}

/** Every house of the person's own company, the last one worked on first. */
export async function listHouses(): Promise<House[]> {
  const rows = await run((await asPerson()).from("houses").select(columns).order("updated_at", { ascending: false }).limit(1000));
  return (rows ?? []).map(toHouse);
}
