import { billTotals, needsW9, paidIn, subTotals, type ContactBook } from "./contacts";
import { cell } from "./csv";
import { cash, day, list, type Value } from "./expense-excel";
import { saveFile } from "./save-file";
import { houseName } from "./house";

const w9 = (received: boolean) => (received ? "Yes" : "No");
const fileName = (year: string, ext: string) => `subs-and-lenders-${year}.${ext}`;

/** The same lines for both kinds of file: subs, their bills, and lenders. */
function parts({ subs, lenders }: ContactBook, year: string) {
  return {
    subs: subs.map((sub) => ({ ...sub, ...subTotals(sub, year), missing: needsW9(sub) })),
    bills: subs.flatMap((sub) => sub.bills.map((bill) => ({ ...bill, sub: sub.name, place: houseName(bill.address), ...billTotals(bill), paidInYear: paidIn(bill, year) }))),
    lenders,
  };
}

export function buildContactsCsv(book: ContactBook, year: string): string {
  const { subs, bills, lenders } = parts(book, year);
  const row = (...values: (string | number)[]) => values.map((value) => (typeof value === "string" ? cell(value) : (value / 100).toFixed(2))).join(",");
  const sections = [
    [row("Subs and lenders", year)],
    [
      row("Subs"), row("Name", "Company", "Trade", "Phone", "Email", "W-9 received", "W-9 date", `Paid in ${year}`, "Still owe", "Paid without a W-9", "Notes"),
      ...subs.map((sub) => row(sub.name, sub.business, sub.trade, sub.phone, sub.email, w9(sub.w9), sub.w9On, sub.paidInYear, sub.stillOwe, sub.missing ? "Yes" : "", sub.note)),
    ],
    [
      row("Bills of subs"), row("Sub", "House", "Date", "Description", "Total bill", `Paid in ${year}`, "Still owe"),
      ...bills.map((bill) => row(bill.sub, bill.place, bill.date, bill.description, bill.net, bill.paidInYear, bill.stillOwe)),
    ],
    [
      row("Lenders"), row("Name", "Company", "Loan type", "Phone", "Email", "W-9 received", "W-9 date", "Notes"),
      ...lenders.map((lender) => row(lender.name, lender.business, lender.trade, lender.phone, lender.email, w9(lender.w9), lender.w9On, lender.note)),
    ],
  ];
  return "\uFEFF" + sections.map((lines) => lines.join("\n")).join("\n\n") + "\n";
}
export const downloadContactsCsv = (book: ContactBook, year: string) => saveFile(buildContactsCsv(book, year), "text/csv;charset=utf-8", fileName(year, "csv"));

export async function buildContactsExcel(book: ContactBook, year: string): Promise<ArrayBuffer> {
  const loaded = await import("exceljs");
  const wb = new (loaded.default ?? loaded).Workbook();
  wb.creator = "M&B Development";
  wb.created = new Date();
  wb.calcProperties.fullCalcOnLoad = true;
  const { subs, bills, lenders } = parts(book, year);
  const sum = (amounts: number[]) => amounts.reduce((all, each) => all + each, 0);
  const people = (trade: string) => [
    { name: "Name", width: 28 }, { name: "Company", width: 26 }, { name: trade, width: 18 }, { name: "Phone", width: 18 }, { name: "Email", width: 28 }, { name: "W-9 received", width: 12 }, { name: "W-9 date", width: 14 },
  ];
  list(
    wb.addWorksheet("Subs"), `Subs, ${year}`,
    [
      ...people("Trade"), { name: `Paid in ${year}`, width: 16, total: sum(subs.map(({ paidInYear }) => paidInYear)) }, { name: "Still owe", width: 16, total: sum(subs.map(({ stillOwe }) => stillOwe)) },
      { name: "Paid without a W-9", width: 14 }, { name: "Notes", width: 36 },
    ],
    subs.map((sub): Value[] => [sub.name, sub.business, sub.trade, sub.phone, sub.email, w9(sub.w9), day(sub.w9On), cash(sub.paidInYear), cash(sub.stillOwe), sub.missing ? "Yes" : "", sub.note]),
  );
  list(
    wb.addWorksheet("Bills"), `Bills of subs, ${year}`,
    [
      { name: "Sub", width: 28 }, { name: "House", width: 28 }, { name: "Date", width: 14 }, { name: "Description", width: 36 }, { name: "Total bill", width: 16, total: sum(bills.map(({ net }) => net)) },
      { name: `Paid in ${year}`, width: 16, total: sum(bills.map(({ paidInYear }) => paidInYear)) }, { name: "Still owe", width: 16, total: sum(bills.map(({ stillOwe }) => stillOwe)) },
    ],
    bills.map((bill): Value[] => [bill.sub, bill.place, day(bill.date), bill.description, cash(bill.net), cash(bill.paidInYear), cash(bill.stillOwe)]),
  );
  list(wb.addWorksheet("Lenders"), "Lenders", [...people("Loan type"), { name: "Notes", width: 36 }], lenders.map((lender): Value[] => [lender.name, lender.business, lender.trade, lender.phone, lender.email, w9(lender.w9), day(lender.w9On), lender.note]));
  return (await wb.xlsx.writeBuffer()) as ArrayBuffer;
}
export async function downloadContactsExcel(book: ContactBook, year: string): Promise<void> {
  saveFile(await buildContactsExcel(book, year), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", fileName(year, "xlsx"));
}
