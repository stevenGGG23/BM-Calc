import { HouseList, type HouseRow } from "@/components/house-list";
import { dealNumbers } from "@/lib/deal";
import { pageMetadata } from "@/lib/metadata";
import { listHouses } from "@/lib/server/houses";
import { requirePerson } from "@/lib/server/session";

export const metadata = pageMetadata({ title: "Houses", description: "Every house your company is working on, with its profit and the cash it needs.", path: "/houses" });

export default async function HousesPage() {
  const person = await requirePerson();
  const rows = (await listHouses()).map(({ deal, ...house }): HouseRow => {
    const { ready, result, rating } = dealNumbers(deal);
    return {
      ...house,
      address: deal.address,
      profit: ready ? result.profit : null,
      cash: ready ? result.cashNeeded : null,
      rating: rating && { level: rating.level, words: rating.words },
    };
  });
  return <HouseList company={person.company.name} houses={rows} />;
}
