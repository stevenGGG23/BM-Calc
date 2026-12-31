import ExcelJS from "exceljs";
import { expect, it } from "vitest";
import { buildCsv } from "@/lib/csv";
import { dealNumbers, loanBases, type Deal } from "@/lib/deal";
import { buildExcel } from "@/lib/excel";
import { formatMoney } from "@/lib/format";
import { buildReport } from "@/lib/pdf";
import { newDeal } from "@/lib/saved-deal";
import * as tables from "@/lib/tables";

let seed = 41;
const roll = () => (seed = (seed * 1_664_525 + 1_013_904_223) % 4_294_967_296) / 4_294_967_296;
const pick = <T,>(list: readonly T[]) => list[Math.floor(roll() * list.length)];
const money = (low: number, high: number) => Math.round(low + roll() * (high - low));
const house = (): Deal => ({
  ...newDeal(), arv: money(90_000, 1_200_000), purchasePrice: money(30_000, 700_000), months: pick([2, 4.5, 6, 8, 11]), rehabCost: money(5_000, 250_000),
  addCushion: pick([0, 1]), loanBasis: pick(loanBases), approvedPurchaseLoan: money(20_000, 500_000), approvedRehabLoan: money(0, 200_000), loanAmount: money(0, 700_000),
  interestOn: pick(["full", "drawn"] as const), insurancePerYear: money(0, 7_000), taxesPerYear: money(0, 9_000), insuranceAtClosing: pick([0, 1]),
  staging: money(0, 4_000), targetKind: pick(["returnOnCost", "salePrice"] as const),
});
const number = (text: string) => Number(text.replace(/[^0-9.-]/g, ""));

it("200 houses show the same loan, cash and profit in the PDF, the Excel file and the CSV", async () => {
  for (let i = 0; i < 200; i++) {
    const deal = house();
    const numbers = dealNumbers(deal);
    const { result } = numbers;
    const wanted = { "Net profit": result.profit, "Total at closing": result.cashAtClosing, "Total after closing": result.cashDuringJob, "Total financing costs": result.loanCosts };

    const csv = buildCsv(deal, numbers).split(/\r?\n/);
    const doc = buildReport(deal, numbers, null);
    const { pages } = doc.internal as unknown as { pages: string[][] };
    const pdf = pages.slice(1).flatMap((page) => [...page.join("\n").matchAll(/\((.*?)(?<!\\)\) Tj/g)].map(([, text]) => text.replace(/\\(.)/g, "$1")));
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(await (await buildExcel(deal, numbers)).arrayBuffer());
    const cells: string[][] = [];
    book.eachSheet((sheet) => sheet.eachRow((row) => cells.push((row.values as unknown[]).slice(1).map((value) => String(value ?? "")))));

    for (const [label, value] of Object.entries(wanted)) {
      if (label === "Net profit" && Math.round(value) < 0) continue;
      const shown = formatMoney(value);
      expect(csv.some((line) => line.includes(label) && line.includes(shown)), `CSV ${label} ${shown}`).toBe(true);
      expect(pdf, `PDF ${label}`).toContain(shown);
      expect(cells.some((row) => row.includes(label) && row.some((cell) => cell !== label && Math.abs(number(cell) - value) <= 1)), `Excel ${label} ${shown}`).toBe(true);
    }
    expect(pdf.join(" ")).toContain(formatMoney(result.loan));
  }
}, 120_000);

it("every table adds up to its total on 5,000 houses, to within a dollar a line for rounding", () => {
  for (let i = 0; i < 5_000; i++) {
    const deal = house();
    const numbers = dealNumbers(deal);
    for (const table of [tables.closingTable(numbers), tables.afterClosingTable(numbers)]) {
      const lines = table.rows.filter(({ kind }) => kind !== "total");
      const sum = lines.reduce((all, { values }) => all + number(values[0]), 0);
      expect(Math.abs(sum - number(table.rows.at(-1)!.values[0])), table.title).toBeLessThanOrEqual(lines.length / 2 + 0.5);
      expect(table.total).toBe(table.rows.at(-1)!.values[0]);
    }
  }
});
