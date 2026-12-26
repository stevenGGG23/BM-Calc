import { money } from "./cents";
import {
  billMath, drawTotals, groupBills, isFiltered, leftInBudget, movements, paymentStatus, picksPayments, shownTotals, totalsOf,
  type Bill, type Book, type Filter, type Payment,
} from "./expenses";
import { formatDay, parseDay } from "./format";
import { reportFilename } from "./filename";
import { houseName } from "./house";

/** What every download is made from: the house, the bills on screen in their order, and the filter that picked them. */
export interface ExpenseReport {
  book: Book;
  bills: Bill[];
  filter: Filter;
}

export const dayWords = (date: string) => (parseDay(date) ? formatDay(parseDay(date)!) : "");

/** "Check 1042", "Card, Blue card" or "Zelle". */
export const paidBy = ({ method, detail }: Pick<Payment, "method" | "detail">) => (!detail ? method : method === "Check" ? `Check ${detail}` : `${method}, ${detail}`);

/** The filter in words, so a file says by itself what was left out of it. Empty when everything is in it. */
export function filterWords({ book, filter }: Pick<ExpenseReport, "book" | "filter">): string {
  const { search, draw, category, vendor, status, method, noReceipt, owing, from, to } = filter;
  const year = from.slice(0, 4);
  const dates = year && from === `${year}-01-01` && to === `${year}-12-31` ? `tax year ${year}` : [from && `paid from ${dayWords(from)}`, to && `paid through ${dayWords(to)}`].filter(Boolean).join(" ");
  return [
    dates,
    draw !== null && (draw === "none" ? "not in a draw" : `draw ${draw}`),
    category !== null && (book.categories.find(({ id }) => id === category)?.name ?? "no category"),
    vendor !== null && book.vendors.find(({ id }) => id === vendor)?.name,
    status !== null && `job ${status.toLowerCase()}`,
    method !== null && `paid by ${method}`,
    owing && "still owe",
    noReceipt && "no receipt",
    search.trim() && `search for "${search.trim()}"`,
  ]
    .filter(Boolean)
    .join(", ");
}

/** The same numbers for the PDF, the workbook and the CSV, so they cannot differ from each other or from the screen. */
export function reportParts({ book, bills, filter }: ExpenseReport) {
  const vendors = new Map(book.vendors.map(({ id, name }) => [id, name]));
  const categories = new Map(book.categories.map(({ id, name }) => [id, name]));
  const filtered = isFiltered(filter);
  const wholeHouse = totalsOf(book.bills).totalBills;
  const moved = movements(bills, filter);
  const numberOf = new Map(bills.map((bill, i) => [bill.id, i + 1]));
  const keep = <T extends { bills: number }>(groups: T[]) => groups.filter((group) => !filtered || group.bills > 0);
  const { draws, noDraw } = drawTotals({ draws: book.draws, bills }, filter);
  return {
    house: houseName(book.address),
    filtered,
    words: filterWords({ book, filter }),
    budget: book.budget,
    wholeHouse,
    left: book.budget === null ? null : leftInBudget(book.budget, wholeHouse),
    totals: shownTotals(bills, filter),
    /** True when only some payments of a bill may be in the file. */
    somePayments: picksPayments(filter),
    lines: bills.map((bill, i) => {
      const math = billMath(bill);
      const shown = moved.filter((movement) => movement.bill === bill).reduce((sum, { signed }) => sum + signed, 0);
      return {
        bill,
        number: i + 1,
        vendor: vendors.get(bill.vendor ?? "") ?? "No name",
        category: categories.get(bill.category ?? "") ?? "No category",
        ...math,
        returned: bill.cents - math.net,
        paidShown: shown,
        paidOther: math.paid - shown,
        paymentStatus: paymentStatus(bill),
      };
    }),
    payments: moved.map((movement) => ({ ...movement, number: numberOf.get(movement.bill.id)!, vendor: vendors.get(movement.bill.vendor ?? "") ?? "No name" })),
    draws: filtered ? draws.filter(({ number }) => moved.some(({ draw }) => draw === number)) : draws,
    noDraw,
    byCategory: keep(groupBills(book, bills, "category", filter)),
    byVendor: groupBills(book, bills, "vendor", filter),
  };
}
export type ReportParts = ReturnType<typeof reportParts>;

export const expenseFilename = ({ book }: Pick<ExpenseReport, "book">, extension: string, what = "expenses") => reportFilename(`${houseName(book.address)} ${what}`, extension);

/** "Still owe $1,200", as on the row of the bill. */
export function owedWords({ stillOwe, refundDue, overpaid, paymentStatus: status }: ReportParts["lines"][number]): string {
  if (stillOwe > 0) return `Still owe ${money(stillOwe)}`;
  if (refundDue > 0) return `Refund due ${money(refundDue)}`;
  return overpaid > 0 ? `Paid ${money(overpaid)} too much` : status;
}
