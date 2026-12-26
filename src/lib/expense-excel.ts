import type { Cell, Worksheet } from "exceljs";
import { COLOR, headerFill, headerFont, bodyFont, lossFont, setupSheet } from "./excel";
import { expenseFilename, reportParts, type ExpenseReport, type ReportParts } from "./expense-report";
import { saveFile } from "./save-file";

/** A formula with its answer, so the file also reads right in a viewer that does not calculate. */
interface Live {
  formula: string;
  cents: number;
}
export type Value = string | number | null | Date | { cents: number } | Live;

const MONEY = '$#,##0.00;[Red]-$#,##0.00';
export const day = (date: string) => (date ? new Date(`${date}T00:00:00Z`) : null);
export const cash = (cents: number | null) => (cents === null ? null : { cents });

function put(cell: Cell, value: Value, bold = false) {
  cell.font = bodyFont(bold);
  if (bold) cell.fill = headerFill(COLOR.offWhite);
  if (value === null) return;
  if (value instanceof Date) {
    cell.value = value;
    cell.numFmt = "mmm d, yyyy";
    cell.alignment = { horizontal: "left" };
  } else if (typeof value === "object") {
    cell.value = "formula" in value ? { formula: value.formula, result: value.cents / 100 } : value.cents / 100;
    cell.numFmt = MONEY;
    cell.alignment = { horizontal: "right" };
    if (value.cents < 0) cell.font = { ...lossFont(), bold };
  } else {
    cell.value = value;
    cell.alignment = { horizontal: "left", vertical: "top", wrapText: typeof value === "string" };
  }
}

const FIRST = 4;
interface Column {
  name: string;
  width: number;
  /** Money columns with this get a total under them. */
  total?: number;
}

/** A list with headings on row 3 that stay in view, and totals under it that follow every change. */
export function list(ws: Worksheet, title: string, columns: Column[], rows: Value[][]) {
  setupSheet(ws, title);
  ws.views = [{ state: "frozen", xSplit: 0, ySplit: FIRST - 1 }];
  ws.pageSetup = { ...ws.pageSetup, orientation: columns.length > 6 ? "landscape" : "portrait", printTitlesRow: `${FIRST - 1}:${FIRST - 1}` };
  columns.forEach(({ name, width, total }, i) => {
    ws.getColumn(i + 1).width = width;
    const cell = ws.getCell(FIRST - 1, i + 1);
    cell.value = name;
    cell.font = headerFont();
    cell.fill = headerFill(COLOR.navy);
    cell.alignment = { horizontal: total === undefined ? "left" : "right", vertical: "middle", wrapText: true };
  });
  rows.forEach((row, r) => row.forEach((value, i) => put(ws.getCell(FIRST + r, i + 1), value)));
  if (rows.length === 0) return;
  const last = FIRST + rows.length - 1;
  ws.autoFilter = { from: { row: FIRST - 1, column: 1 }, to: { row: last, column: columns.length } };
  columns.forEach(({ total }, i) => {
    const letter = ws.getColumn(i + 1).letter;
    put(ws.getCell(last + 1, i + 1), i === 0 ? "Total" : total === undefined ? null : { formula: `SUM(${letter}${FIRST}:${letter}${last})`, cents: total }, true);
  });
}

const sum = (amounts: number[]) => amounts.reduce((all, each) => all + each, 0);

function sheetNames({ lines, payments }: ReportParts) {
  // An empty list still needs one row to point at.
  const span = (sheet: string, count: number) => (column: string) => `${sheet}!$${column}$${FIRST}:$${column}$${FIRST + Math.max(1, count) - 1}`;
  return { bills: span("Bills", lines.length), payments: span("Payments", payments.length) };
}

export async function buildExpenseExcel(report: ExpenseReport): Promise<ArrayBuffer> {
  const loaded = await import("exceljs");
  const wb = new (loaded.default ?? loaded).Workbook();
  wb.creator = "M&B Development";
  wb.created = new Date();
  // Excel works every formula out again when it opens the file.
  wb.calcProperties.fullCalcOnLoad = true;

  const parts = reportParts(report);
  const { house, words, filtered, somePayments, budget, wholeHouse, left, totals, lines, payments, draws, noDraw, byCategory, byVendor } = parts;
  const from = sheetNames(parts);
  /** Adds up one column where another is exactly this cell. SUMIFS would read a name with a star in it as a pattern. */
  const sumWhere = (where: string, is: string, what: string, cents: number): Live => ({ formula: `SUMPRODUCT((${where}=${is})*${what})`, cents });

  // Sheets are made in the order they show.
  const [summary, billSheet, paymentSheet, drawSheet, vendorSheet, categorySheet] = ["Summary", "Bills", "Payments", "Draws", "Totals by sub", "Totals by category"].map((name) => wb.addWorksheet(name));

  // Paid is added up from the Payments sheet. A filter can leave payments out of it, and those are in a column of their own.
  const o = somePayments ? 1 : 0;
  const [paidColumn, otherColumn, oweColumn] = ["J", "K", o ? "L" : "K"];
  list(
    billSheet, `Bills of ${house}`,
    [
      { name: "Bill", width: 7 }, { name: "Date", width: 14 }, { name: "Store or sub", width: 24 }, { name: "Description", width: 36 }, { name: "Category", width: 20 }, { name: "Job status", width: 13 },
      { name: "Total bill", width: 15, total: sum(lines.map(({ bill }) => bill.cents)) }, { name: "Returns", width: 14, total: sum(lines.map(({ returned }) => returned)) },
      { name: "Bill after returns", width: 16, total: totals.totalBills }, { name: somePayments ? "Paid, shown" : "Paid", width: 15, total: totals.paid },
      ...(somePayments ? [{ name: "Paid, not shown", width: 15, total: sum(lines.map(({ paidOther }) => paidOther)) }] : []),
      { name: "Still owe", width: 15, total: totals.stillOwe }, { name: "Payment status", width: 15 }, { name: "Receipts", width: 10 }, { name: "Note", width: 36 },
    ],
    lines.map((line, i): Value[] => {
      const r = FIRST + i;
      return [
        line.number, day(line.bill.date), line.vendor, line.bill.description, line.category, line.bill.status, cash(line.bill.cents), cash(line.returned),
        { formula: `G${r}-H${r}`, cents: line.net }, sumWhere(from.payments("A"), `A${r}`, from.payments("H"), line.paidShown), ...(somePayments ? [cash(line.paidOther)] : []),
        { formula: `MAX(0,I${r}-${paidColumn}${r}${o ? `-${otherColumn}${r}` : ""})`, cents: line.stillOwe }, line.paymentStatus, line.bill.receipts.length, line.bill.note,
      ];
    }),
  );
  list(
    paymentSheet, `Payments of ${house}`,
    [
      { name: "Bill", width: 7 }, { name: "Date", width: 14 }, { name: "Store or sub", width: 24 }, { name: "Kind", width: 11 }, { name: "Paid by", width: 11 }, { name: "Check or card", width: 18 },
      { name: "Draw", width: 9 }, { name: "Amount", width: 15, total: totals.paid }, { name: "Note", width: 36 },
    ],
    payments.map((payment) => [payment.number, day(payment.date), payment.vendor, payment.kind, payment.method, payment.detail, payment.draw ?? "None", cash(payment.signed), payment.note]),
  );
  const inDraws = [...draws.map((draw) => ({ ...draw, name: draw.number as number | string })), ...(noDraw !== 0 ? [{ name: "None", spent: noDraw, requested: null, received: null, date: "", note: "" }] : [])];
  list(
    drawSheet, `Draws of ${house}`,
    [
      { name: "Draw", width: 10 }, { name: "Spent", width: 16, total: sum(inDraws.map(({ spent }) => spent)) }, { name: "Requested", width: 16, total: sum(inDraws.map(({ requested }) => requested ?? 0)) },
      { name: "Received", width: 16, total: sum(inDraws.map(({ received }) => received ?? 0)) }, { name: "Date received", width: 16 }, { name: "Note", width: 36 },
    ],
    inDraws.map((draw, i) => [draw.name, sumWhere(from.payments("G"), `A${FIRST + i}`, from.payments("H"), draw.spent), cash(draw.requested), cash(draw.received), day(draw.date), draw.note]),
  );
  const groups = (ws: Worksheet, title: string, first: string, column: string, all: typeof byVendor, budgets: boolean) =>
    list(
      ws, title,
      [
        { name: first, width: 30 }, { name: "Total bills", width: 16, total: totals.totalBills }, { name: somePayments ? "Paid, shown" : "Paid", width: 16, total: totals.paid }, { name: "Still owe", width: 16, total: totals.stillOwe },
        ...(budgets ? [{ name: "Budget", width: 16, total: sum(all.map(({ budget: each }) => each ?? 0)) }, { name: "Left in budget", width: 16 }] : []),
      ],
      all.map((group, i): Value[] => {
        const r = FIRST + i;
        const where = (what: string, cents: number) => sumWhere(from.bills(column), `A${r}`, from.bills(what), cents);
        return [
          group.name, where("I", group.totalBills), where(paidColumn, group.paid), where(oweColumn, group.stillOwe),
          ...(budgets ? [cash(group.budget), group.budget === null ? null : { formula: `E${r}-B${r}`, cents: group.budget - group.totalBills }] : []),
        ];
      }),
    );
  groups(vendorSheet, `Totals by store or sub of ${house}`, "Store or sub", "C", byVendor, false);
  // What is left of a category only makes sense with every bill in the file.
  groups(categorySheet, `Totals by category of ${house}`, "Category", "E", byCategory, !filtered);

  // The summary points at the other sheets, so a change in a bill or payment reaches it.
  setupSheet(summary, `Expenses of ${house}`);
  let r = 3;
  const line = (label: string, value: Value, bold = false) => {
    put(summary.getCell(r, 1), label, bold);
    put(summary.getCell(r, 2), value, bold);
    return r++;
  };
  if (words) line("Only", words);
  const budgetRow = line("Budget", budget === null ? "Not set" : cash(budget));
  const totalRow = line("Total bills", { formula: `SUM(${from.bills("I")})`, cents: totals.totalBills });
  line(somePayments ? "Paid, shown" : "Paid", { formula: `SUM(${from.payments("H")})`, cents: totals.paid });
  line("Still owe", { formula: `SUM(${from.bills(oweColumn)})`, cents: totals.stillOwe });
  const wholeRow = filtered ? line("Total bills of the whole house", cash(wholeHouse)) : totalRow;
  line("Left in budget", left === null ? "No budget" : { formula: `B${budgetRow}-B${wholeRow}`, cents: left }, true);

  return (await wb.xlsx.writeBuffer()) as ArrayBuffer;
}

export async function downloadExpenseExcel(report: ExpenseReport): Promise<void> {
  saveFile(await buildExpenseExcel(report), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", expenseFilename(report, "xlsx"));
}
