import type { Deal, Numbers } from "./deal";
import { reportFilename } from "./filename";
import {
  afterClosingTable,
  buyingTable,
  closingTable,
  dealTable,
  financingTable,
  holdingTable,
  maxOfferTable,
  offersTable,
  propertyTable,
  rehabItemTables,
  rehabTable,
  returnsTable,
  sellingTable,
  whatIfTable,
  workingTable,
  type Table,
} from "./tables";

/** Brand colors for the workbook. */
export const COLOR = {
  navy: "101012",
  gold: "F2AA3B",
  offWhite: "F5F4F0",
  white: "FFFFFF",
  line: "D8D7D4",
  gray: "5B5E64",
  loss: "A3221B",
  profit: "1E6B4A",
};

type ExcelJS = typeof import("exceljs");
type Workbook = InstanceType<ExcelJS["Workbook"]>;
type Worksheet = ReturnType<Workbook["addWorksheet"]>;

export function headerFill(color: string) {
  return { type: "pattern" as const, pattern: "solid" as const, fgColor: { argb: `FF${color}` } };
}

export function headerFont(color = COLOR.white) {
  return { name: "Calibri", size: 11, bold: true, color: { argb: `FF${color}` } };
}

export function bodyFont(bold = false) {
  return { name: "Calibri", size: 11, bold };
}

export function lossFont() {
  return { name: "Calibri", size: 11, color: { argb: `FF${COLOR.loss}` } };
}

/** Dump a Table into a worksheet, starting at the given row. Returns the next free row. */
function writeTable(ws: Worksheet, table: Table, startRow: number): number {
  let r = startRow;

  // Title bar row
  const titleCell = ws.getCell(r, 1);
  titleCell.value = table.title;
  titleCell.font = headerFont();
  titleCell.fill = headerFill(COLOR.navy);
  titleCell.alignment = { vertical: "middle", horizontal: "left" };

  // Merge across the full width (label + value columns)
  const colCount = 1 + (table.columns ? table.columns.length - 1 : 1);
  if (colCount > 1) {
    ws.mergeCells(r, 1, r, colCount);
  }
  ws.getRow(r).height = 18;
  r++;

  // Column headings
  if (table.columns) {
    table.columns.forEach((name, i) => {
      const cell = ws.getCell(r, i + 1);
      cell.value = name;
      cell.font = headerFont(COLOR.offWhite);
      cell.fill = headerFill(COLOR.gray);
      cell.alignment = { horizontal: i === 0 ? "left" : "right" };
    });
    ws.getRow(r).height = 16;
    r++;
  }

  // Data rows
  for (const row of table.rows) {
    const isBold = row.kind === "total";
    const isLossRow = row.loss;

    const labelCell = ws.getCell(r, 1);
    labelCell.value = row.label;
    labelCell.font = isLossRow ? lossFont() : bodyFont(isBold);
    if (isBold) {
      labelCell.fill = headerFill(COLOR.offWhite);
    }

    row.values.forEach((value, i) => {
      const cell = ws.getCell(r, 2 + i);
      cell.value = value;
      cell.alignment = { horizontal: "right" };
      cell.font = isLossRow ? lossFont() : bodyFont(isBold);
      if (isBold) cell.fill = headerFill(COLOR.offWhite);
    });

    ws.getRow(r).height = 15;
    r++;
  }

  if (table.note) {
    const noteCell = ws.getCell(r, 1);
    noteCell.value = table.note;
    noteCell.font = { name: "Calibri", size: 9, color: { argb: `FF${COLOR.gray}` }, italic: true };
    if (colCount > 1) ws.mergeCells(r, 1, r, colCount);
    ws.getRow(r).height = 14;
    r++;
  }

  // Blank spacer
  r++;
  return r;
}

export function setupSheet(ws: Worksheet, title: string) {
  ws.properties.defaultRowHeight = 15;
  ws.views = [{ state: "frozen", xSplit: 0, ySplit: 1 }];
  ws.pageSetup = { orientation: "portrait", fitToPage: true, fitToWidth: 1, fitToHeight: 0 };

  // Sheet title row
  const titleCell = ws.getCell(1, 1);
  titleCell.value = title;
  titleCell.font = { name: "Calibri", size: 13, bold: true, color: { argb: `FF${COLOR.navy}` } };
  ws.getRow(1).height = 22;

  // Gold line under the title
  ws.getRow(1).eachCell((cell) => {
    cell.border = { bottom: { style: "medium", color: { argb: `FF${COLOR.gold}` } } };
  });

  ws.getColumn(1).width = 36;
  ws.getColumn(2).width = 18;
  ws.getColumn(3).width = 16;
  ws.getColumn(4).width = 16;
}

export async function buildExcel(deal: Deal, numbers: Numbers): Promise<Blob> {
  const ExcelJSModule = await import("exceljs");
  const ExcelJS = ExcelJSModule.default ?? ExcelJSModule;
  const wb: Workbook = new ExcelJS.Workbook();
  wb.creator = "M&B Development";
  wb.created = new Date();

  const { result, ready, rehab } = numbers;

  // ── Sheet 1: Summary ──────────────────────────────────────────────
  const summary = wb.addWorksheet("Summary");
  setupSheet(summary, deal.address.trim() || "House Flip Estimate");
  let row = 3;
  if (ready) row = writeTable(summary, dealTable(numbers), row);
  if (ready) row = writeTable(summary, returnsTable(deal, numbers), row);
  if (result.arv > 0) writeTable(summary, maxOfferTable(numbers), row);

  // ── Sheet 2: Costs ────────────────────────────────────────────────
  const costs = wb.addWorksheet("Costs");
  setupSheet(costs, "Costs");
  let costRow = 3;
  if (result.purchasePrice > 0) {
    costRow = writeTable(costs, closingTable(numbers), costRow);
    costRow = writeTable(costs, afterClosingTable(numbers), costRow);
    costRow = writeTable(costs, financingTable(numbers), costRow);
    costRow = writeTable(costs, holdingTable(deal, numbers), costRow);
    costRow = writeTable(costs, buyingTable(deal, numbers), costRow);
  }
  if (ready) writeTable(costs, sellingTable(deal, numbers), costRow);

  // ── Sheet 3: Rehab (only when there is rehab) ────────────────────
  if (rehab.total > 0) {
    const rehabSheet = wb.addWorksheet("Rehab");
    setupSheet(rehabSheet, "Rehab Estimate");
    let rr = 3;
    rr = writeTable(rehabSheet, rehabTable(deal, numbers), rr);
    for (const t of rehabItemTables(numbers)) rr = writeTable(rehabSheet, t, rr);
  }

  // ── Sheet 4: What-if ──────────────────────────────────────────────
  if (ready) {
    const whatIf = wb.addWorksheet("What-if");
    setupSheet(whatIf, "If Things Go Wrong");
    let wr = 3;
    wr = writeTable(whatIf, whatIfTable(numbers), wr);
    writeTable(whatIf, offersTable(numbers), wr);
  }

  // ── Sheet 5: Inputs ───────────────────────────────────────────────
  const inputs = wb.addWorksheet("Inputs");
  setupSheet(inputs, "Property and Inputs");
  let ir = 3;
  ir = writeTable(inputs, propertyTable(deal), ir);
  if (ready) writeTable(inputs, workingTable(deal, numbers), ir);

  const buffer = await wb.xlsx.writeBuffer();
  return new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}

export async function downloadExcel(deal: Deal, numbers: Numbers): Promise<void> {
  const blob = await buildExcel(deal, numbers);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = reportFilename(deal.address, "xlsx");
  a.click();
  URL.revokeObjectURL(url);
}
