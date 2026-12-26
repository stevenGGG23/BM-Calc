import { cell } from "./csv";
import { expenseFilename, paidBy, reportParts, type ExpenseReport } from "./expense-report";
import { saveFile } from "./save-file";

/** A plain number, so a spreadsheet can add it up. Words are guarded against being read as a formula. */
const amount = (cents: number | null) => (cents === null ? "" : (cents / 100).toFixed(2));
type Value = string | { cents: number | null };
const row = (...values: Value[]) => values.map((value) => (typeof value === "string" ? cell(value) : amount(value.cents))).join(",");
const c = (cents: number | null) => ({ cents });

export function buildExpenseCsv(report: ExpenseReport): string {
  const { house, words, filtered, budget, wholeHouse, left, totals, lines, payments, draws, noDraw, byCategory, byVendor } = reportParts(report);
  const groups = (title: string, first: string, list: typeof byCategory) => [
    row(title), row(first, "Bills", "Total bills", "Paid", "Still owe", "Budget"),
    ...list.map((group) => row(group.name, String(group.bills), c(group.totalBills), c(group.paid), c(group.stillOwe), c(group.budget))),
  ];
  const sections = [
    [row("Expenses", house), ...(words ? [row("Only", words)] : [])],
    [
      row("Summary"), row("Budget", c(budget)), row("Total bills", c(totals.totalBills)), row("Paid", c(totals.paid)), row("Still owe", c(totals.stillOwe)),
      ...(filtered ? [row("Total bills of the whole house", c(wholeHouse))] : []), row("Left in budget", c(left)),
    ],
    [
      row("Bills"), row("Bill", "Date", "Store or sub", "Description", "Category", "Job status", "Total bill", "Returns", "Bill after returns", "Paid", "Still owe", "Payment status", "Receipts", "Note"),
      ...lines.map((line) =>
        row(String(line.number), line.bill.date, line.vendor, line.bill.description, line.category, line.bill.status, c(line.bill.cents), c(line.returned), c(line.net), c(line.paid), c(line.stillOwe), line.paymentStatus, String(line.bill.receipts.length), line.bill.note),
      ),
    ],
    [
      row("Payments"), row("Bill", "Date", "Store or sub", "Kind", "Paid by", "Draw", "Amount", "Note"),
      ...payments.map((payment) => row(String(payment.number), payment.date, payment.vendor, payment.kind, paidBy(payment), payment.draw === null ? "" : String(payment.draw), c(payment.signed), payment.note)),
    ],
    [
      row("Draws"), row("Draw", "Spent", "Requested", "Received", "Date received", "Note"),
      ...draws.map((draw) => row(String(draw.number), c(draw.spent), c(draw.requested), c(draw.received), draw.date, draw.note)),
      ...(noDraw !== 0 ? [row("Not in a draw", c(noDraw))] : []),
    ],
    groups("Totals by category", "Category", byCategory),
    groups("Totals by store or sub", "Store or sub", byVendor).map((line) => line.replace(/,(Budget)?$/, "")),
  ];
  // The mark at the start tells Excel that the letters are UTF-8.
  return "\uFEFF" + sections.map((lines) => lines.join("\n")).join("\n\n") + "\n";
}

export const downloadExpenseCsv = (report: ExpenseReport) => saveFile(buildExpenseCsv(report), "text/csv;charset=utf-8", expenseFilename(report, "csv"));
