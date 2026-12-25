import { describe, expect, it } from "vitest";
import { dealNumbers } from "@/lib/deal";
import { buildCsv } from "@/lib/csv";
import { buildExcel } from "@/lib/excel";
import { reportFilename } from "@/lib/filename";
import { exampleDeal, newDeal } from "@/lib/saved-deal";
import { spreadsheetHouse } from "./fixtures";

describe("reportFilename", () => {
  it("slugifies the address and appends today's date", () => {
    const name = reportFilename("123 Main St., Unit #4", "pdf");
    expect(name).toMatch(/^123-main-st-unit-4-\d{4}-\d{2}-\d{2}\.pdf$/);
  });

  it("falls back to house-flip when the address is empty", () => {
    const name = reportFilename("", "xlsx");
    expect(name).toMatch(/^house-flip-\d{4}-\d{2}-\d{2}\.xlsx$/);
  });

  it("strips characters that are unsafe on Windows and Mac", () => {
    const name = reportFilename("123: Main/St\\Sub?*|\"<>", "csv");
    // Should only contain alphanumeric, hyphens, and the dot before the extension
    expect(name).toMatch(/^[a-z0-9-]+-\d{4}-\d{2}-\d{2}\.csv$/);
  });
});

describe("the CSV export", () => {
  it("starts with a UTF-8 BOM", () => {
    const csv = buildCsv(spreadsheetHouse, dealNumbers(spreadsheetHouse));
    expect(csv.charCodeAt(0)).toBe(0xfeff);
  });

  it("contains the main sections for a fully-entered deal", () => {
    const csv = buildCsv(spreadsheetHouse, dealNumbers(spreadsheetHouse));
    for (const part of [
      "Purchase and deal analysis",
      "Returns and key numbers",
      "Cash at closing",
      "Cash after closing",
      "If things go wrong",
      "Financing detail",
      "Holding costs detail",
    ]) {
      expect(csv, part).toContain(part);
    }
  });

  it("omits sections that need data not yet entered", () => {
    const blank = buildCsv(newDeal(), dealNumbers(newDeal()));
    expect(blank).not.toContain("Purchase and deal analysis");
    expect(blank).not.toContain("Cash at closing");
  });

  it("includes rehab tables when rehab items are entered", () => {
    const deal = { ...spreadsheetHouse, rehabFrom: "list" as const, rehabItems: { roof: 12_500, cabinets: 14_000 } };
    const csv = buildCsv(deal, dealNumbers(deal));
    expect(csv).toContain("Rehab estimate");
  });

  it("guards against CSV formula injection", () => {
    const deal = { ...spreadsheetHouse, address: "=cmd|' /C calc'!A0" };
    const csv = buildCsv(deal, dealNumbers(deal));
    // The injected address should not appear as-is — it should be prefixed with '
    expect(csv).not.toContain("=cmd");
  });

  it("produces parseable CSV (no unbalanced quotes)", () => {
    const csv = buildCsv(exampleDeal(), dealNumbers(exampleDeal()));
    // A simple heuristic: every row should have balanced quotes
    for (const line of csv.split("\n")) {
      const unquoted = line.replace(/""/g, "").replace(/"[^"]*"/g, "");
      expect(unquoted.split('"').length % 2, `unbalanced quotes in: ${line}`).toBe(1);
    }
  });
});

describe("the Excel export", () => {
  it("produces a non-empty XLSX blob", async () => {
    const blob = await buildExcel(spreadsheetHouse, dealNumbers(spreadsheetHouse));
    expect(blob.size).toBeGreaterThan(1_000);
    expect(blob.type).toContain("spreadsheetml");
  });

  it("produces a valid workbook with the expected sheets", async () => {
    const ExcelJSModule = await import("exceljs");
    const ExcelJS = (ExcelJSModule as unknown as { default: typeof ExcelJSModule }).default ?? ExcelJSModule;
    const blob = await buildExcel(spreadsheetHouse, dealNumbers(spreadsheetHouse));
    const buffer = await blob.arrayBuffer();
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer);
    const names = wb.worksheets.map((ws) => ws.name);
    expect(names).toContain("Summary");
    expect(names).toContain("Costs");
    expect(names).toContain("What-if");
    expect(names).toContain("Inputs");
  });

  it("includes a Rehab sheet only when rehab items are present", async () => {
    const ExcelJSModule = await import("exceljs");
    const ExcelJS = (ExcelJSModule as unknown as { default: typeof ExcelJSModule }).default ?? ExcelJSModule;

    const withRehab = { ...spreadsheetHouse, rehabFrom: "list" as const, rehabItems: { roof: 12_500 } };
    const withBlob = await buildExcel(withRehab, dealNumbers(withRehab));
    const withBuf = await withBlob.arrayBuffer();
    const withWb = new ExcelJS.Workbook();
    await withWb.xlsx.load(withBuf);
    expect(withWb.worksheets.map((ws) => ws.name)).toContain("Rehab");

    const noRehab = { ...spreadsheetHouse, rehabFrom: "total" as const, rehabCost: 0 };
    const noBlob = await buildExcel(noRehab, dealNumbers(noRehab));
    const noBuf = await noBlob.arrayBuffer();
    const noWb = new ExcelJS.Workbook();
    await noWb.xlsx.load(noBuf);
    expect(noWb.worksheets.map((ws) => ws.name)).not.toContain("Rehab");
  });

  it("works on a blank deal without throwing", async () => {
    await expect(buildExcel(newDeal(), dealNumbers(newDeal()))).resolves.toBeTruthy();
  });
});
