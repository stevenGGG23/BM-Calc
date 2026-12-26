import { readFileSync } from "node:fs";
import ExcelJS from "exceljs";
import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { buildExpenseCsv } from "@/lib/expense-csv";
import { buildExpenseExcel } from "@/lib/expense-excel";
import { addReceipts, buildExpensePdf } from "@/lib/expense-pdf";
import { filterWords, type ExpenseReport } from "@/lib/expense-report";
import { receiptNames } from "@/lib/expense-zip";
import { everything, filterBills, type Filter } from "@/lib/expenses";
import { billB, book } from "./expense-fixtures";

const all: ExpenseReport = { book, bills: book.bills, filter: everything };
const only = (change: Partial<Filter>): ExpenseReport => {
  const filter = { ...everything, ...change };
  return { book, bills: filterBills(book, filter), filter };
};

async function sheets(report: ExpenseReport) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(await buildExpenseExcel(report));
  return workbook;
}
type Sheet = ExcelJS.Worksheet;
const under = (sheet: Sheet, label: string, column = 2) => {
  for (let r = 1; r <= sheet.rowCount; r++) if (sheet.getCell(r, 1).value === label) return sheet.getCell(r, column);
  throw new Error(`${label} is not on ${sheet.name}`);
};

/** Works out a workbook's own formulas, to prove they give what is on screen, also after someone changes a cell. */
function calculate(workbook: ExcelJS.Workbook, sheet: string, address: string): number | string {
  const range = (text: string) => {
    const [, name, column, from, to] = /^(\w+)!\$([A-Z]+)\$(\d+):\$[A-Z]+\$(\d+)$/.exec(text)!;
    return Array.from({ length: Number(to) - Number(from) + 1 }, (_, i) => calculate(workbook, name, `${column}${Number(from) + i}`));
  };
  const cell = workbook.getWorksheet(sheet)!.getCell(address);
  if (!cell.formula) return (cell.value ?? "") as number | string;
  const one = (text: string) => Number(calculate(workbook, sheet, text));
  const cents = (value: number) => Math.round(value * 100) / 100;
  let found = /^SUMPRODUCT\(\((.+?)=([A-Z]+\d+)\)\*(.+)\)$/.exec(cell.formula);
  if (found) {
    const [wanted, amounts] = [calculate(workbook, sheet, found[2]), range(found[3])];
    return cents(range(found[1]).reduce<number>((sum, value, i) => sum + (value === wanted ? Number(amounts[i]) : 0), 0));
  }
  found = /^SUM\((\w+!.+)\)$/.exec(cell.formula);
  if (found) return cents(range(found[1]).reduce<number>((sum, value) => sum + Number(value || 0), 0));
  found = /^SUM\(([A-Z]+)(\d+):[A-Z]+(\d+)\)$/.exec(cell.formula);
  if (found) return cents(Array.from({ length: Number(found[3]) - Number(found[2]) + 1 }, (_, i) => one(`${found![1]}${Number(found![2]) + i}`)).reduce((a, b) => a + b, 0));
  const max = /^MAX\(0,(.+)\)$/.exec(cell.formula);
  const minus = (max?.[1] ?? cell.formula).split("-").map(one).reduce((a, b) => a - b);
  return cents(max ? Math.max(0, minus) : minus);
}

const everyFormula = (workbook: ExcelJS.Workbook) => {
  let count = 0;
  workbook.eachSheet((sheet) =>
    sheet.eachRow((row) =>
      row.eachCell((cell) => {
        if (!cell.formula) return;
        count++;
        expect(calculate(workbook, sheet.name, cell.address), `${sheet.name} ${cell.address} ${cell.formula}`).toBeCloseTo(Number(cell.result), 6);
      }),
    ),
  );
  return count;
};

describe("the workbook", () => {
  it("has a sheet for each part, with the totals from the spec as live formulas", async () => {
    const workbook = await sheets(all);
    expect(workbook.worksheets.map(({ name }) => name)).toEqual(["Summary", "Bills", "Payments", "Draws", "Totals by sub", "Totals by category"]);
    const summary = workbook.getWorksheet("Summary")!;
    for (const [label, amount] of [["Total bills", 16_000], ["Paid", 13_800], ["Still owe", 2_200], ["Left in budget", 4_000]] as const) {
      expect(under(summary, label).result, label).toBe(amount);
      expect(under(summary, label).formula, label).toBeTruthy();
    }
    expect(everyFormula(workbook)).toBeGreaterThan(40);
    expect(under(workbook.getWorksheet("Draws")!, "Total").result).toBe(13_800);
  });

  it("follows a change in a payment all the way to the summary", async () => {
    const workbook = await sheets(all);
    const payments = workbook.getWorksheet("Payments")!;
    // Bill A gets the 1,200 that was still owed.
    for (let r = 4; r <= payments.rowCount; r++) if (payments.getCell(r, 8).value === 4_800) payments.getCell(r, 8).value = 6_000;
    const cell = (label: string) => calculate(workbook, "Summary", under(workbook.getWorksheet("Summary")!, label).address);
    expect([cell("Paid"), cell("Still owe"), cell("Left in budget")]).toEqual([15_000, 1_000, 4_000]);
  });

  it("matches the screen when only some payments are shown", async () => {
    const workbook = await sheets(only({ draw: 2 }));
    const summary = workbook.getWorksheet("Summary")!;
    expect(under(summary, "Only").value).toBe("draw 2");
    expect([under(summary, "Total bills").result, under(summary, "Paid, shown").result, under(summary, "Still owe").result, under(summary, "Left in budget").result]).toEqual([8_500, 4_500, 1_000, 4_000]);
    everyFormula(workbook);
  });

  it("works with nothing in it", async () => {
    everyFormula(await sheets(only({ search: "nothing like this" })));
  });

  it("keeps text that looks like a formula as text", async () => {
    const workbook = await sheets({ ...all, book: { ...book, bills: [{ ...billB, description: "=1+1" }] }, bills: [{ ...billB, description: "=1+1" }] });
    expect(workbook.getWorksheet("Bills")!.getCell("D4").formula).toBeUndefined();
    expect(workbook.getWorksheet("Bills")!.getCell("D4").value).toBe("=1+1");
  });
});

describe("the CSV", () => {
  it("has plain numbers that match the screen", () => {
    const csv = buildExpenseCsv(all);
    for (const line of ["Budget,20000.00", "Total bills,16000.00", "Paid,13800.00", "Still owe,2200.00", "Left in budget,4000.00", "Ace Roofing,1,8500.00,7500.00,1000.00"]) expect(csv).toContain(line);
    expect(csv).toContain("3,2026-10-12,Home Depot,Refund,\"Card, Blue card\",,-437.90,");
    expect(csv.charCodeAt(0)).toBe(0xfeff);
  });
  it("guards words, and not amounts, against being read as a formula", () => {
    const csv = buildExpenseCsv({ ...all, bills: [{ ...billB, description: "=HYPERLINK(1)", note: "+1" }] });
    expect(csv).toContain("'=HYPERLINK(1)");
    expect(csv).toContain("'+1");
  });
});

const words = (report: ExpenseReport) => {
  const { pages } = buildExpensePdf(report, new Uint8Array(readFileSync("public/logo/logo-horizontal-white.png"))).internal as unknown as { pages: string[][] };
  return [...pages.flat().join("\n").matchAll(/\((.*?)(?<!\\)\) Tj/g)].map(([, text]) => text.replace(/\\(.)/g, "$1")).join("\n");
};

describe("the PDF", () => {
  it("has the summary, every total, every bill and what is still owed", () => {
    const text = words(all);
    for (const part of [
      "Expense report", "12 Maple St", "$20,000", "$16,000", "$13,800", "$2,200", "$4,000", "Totals by category", "Totals by store or sub", "Draws", "Draw 1", "Requested", "$7,800",
      "Every bill (4)", "Ace Roofing", "Check 1042", "Still owed", "Still owe $1,200", "returned $437.90", "No receipt", "Bills from Oct 1, 2026 to Nov 1, 2026",
    ]) expect(text, part).toContain(part);
  });
  it("says what was left out", () => {
    expect(words(only({ from: "2026-01-01", to: "2026-12-31" }))).toContain("tax year 2026");
    expect(filterWords(only({ vendor: "hd", method: "Card", noReceipt: true }))).toBe("Home Depot, paid by Card, no receipt");
  });
  it("puts receipts at the end, and says so when one cannot be read", async () => {
    const blank = buildExpensePdf(all, null).output("arraybuffer");
    const before = (await PDFDocument.load(blank)).getPageCount();
    const two = await PDFDocument.create();
    two.addPage();
    two.addPage();
    const files: Record<string, Uint8Array> = { pdf: await two.save(), png: new Uint8Array(readFileSync("public/logo/logo-horizontal-white.png")), broken: new TextEncoder().encode("%PDF-nothing") };
    const done = await addReceipts(blank, Object.keys(files).map((id) => ({ caption: id, receipt: { id, name: id, type: "", bytes: 1 } })), async ({ id }) => files[id]);
    expect((await PDFDocument.load(done)).getPageCount()).toBe(before + 4);
    await expect(addReceipts(blank, [{ caption: "x", receipt: { id: "x", name: "x", type: "", bytes: 1 } }], () => Promise.reject(new Error("offline")))).rejects.toThrow("offline");
  });
});

it("gives receipts clear names in the zip, and never the same one twice", () => {
  const extra = { ...billB, receipts: [...billB.receipts, { id: "x", name: "a", type: "application/pdf", bytes: 1 }, { id: "y", name: "b", type: "image/png", bytes: 1 }] };
  expect(receiptNames({ ...all, bills: [extra] }).map(({ name }) => name)).toEqual(["2026-10-05 Home Depot 1500.00.jpg", "2026-10-05 Home Depot 1500.00 (2).pdf", "2026-10-05 Home Depot 1500.00 (3).png"]);
});
