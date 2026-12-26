import { notFound } from "next/navigation";
import { DeletedExpenses } from "@/components/expenses/deleted";
import { ExpenseTracker } from "@/components/expenses/tracker";
import { rehabTotal } from "@/lib/deal";
import { pageMetadata } from "@/lib/metadata";
import { getBook } from "@/lib/server/expenses";
import { getHouse } from "@/lib/server/houses";
import { getStages } from "@/lib/server/progress";
import { requirePerson } from "@/lib/server/session";

export const metadata = pageMetadata({ title: "Expenses", description: "Every bill, payment and receipt of a house, with what is left in its budget.", path: "/houses" });

export default async function ExpensesPage({ params }: PageProps<"/houses/[id]/expenses">) {
  const person = await requirePerson();
  const { id } = await params;
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id)) notFound();
  const [book, house, stages] = await Promise.all([getBook(id), getHouse(id), getStages(id)]);
  if (!house) notFound();
  if (!book) return <DeletedExpenses house={id} address={house.deal.address} />;
  return <ExpenseTracker key={id} person={person.id} first={book} stages={stages} rehab={Math.round(rehabTotal(house.deal) * 100)} />;
}
