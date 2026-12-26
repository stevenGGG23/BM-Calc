import { cookies } from "next/headers";
import { getHouse } from "@/lib/server/houses";
import { getStages } from "@/lib/server/progress";
import { requirePerson } from "@/lib/server/session";
import { Workspace } from "./workspace";

const isId = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f-]{36}$/.test(value);

/**
 * What every calculator's address shows: the house in the address, or else the last one open on this device.
 * `?house=new` starts a blank one.
 */
export async function CalculatorPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const person = await requirePerson();
  const { house: wanted } = await searchParams;
  const asked = isId(wanted) ? wanted : null;
  const last = (await cookies()).get("house")?.value;
  // The last house may be one that was typed without signal, so it is only on their device. The browser looks there.
  const open = asked ?? (wanted === undefined && isId(last) ? last : null);
  const house = open ? await getHouse(open) : null;
  const stages = house && !house.deletedAt ? await getStages(house.id) : null;
  return <Workspace key={house?.id ?? open ?? "new"} person={person.id} house={house} asked={open} fromAddress={asked !== null} stages={stages} />;
}
