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
} from "./tables";

/** Guard against CSV injection: prefix dangerous leading characters. */
function safe(text: string): string {
  const danger = /^[=+\-@\t\r|]/;
  return danger.test(text) ? `'${text}` : text;
}

function quote(text: string): string {
  const escaped = text.replace(/"/g, '""');
  return /[,"\n\r]/.test(escaped) ? `"${escaped}"` : escaped;
}

export function cell(text: string): string {
  return quote(safe(text));
}

function row(...cols: string[]): string {
  return cols.map(cell).join(",");
}

function tableToRows(title: string, table: ReturnType<typeof dealTable>): string[] {
  const lines: string[] = [];
  lines.push(row(title));
  if (table.columns) lines.push(row(...table.columns));
  for (const r of table.rows) {
    lines.push(row(r.label, ...r.values));
  }
  return lines;
}

export function buildCsv(deal: Deal, numbers: Numbers): string {
  const { result, ready, rehab } = numbers;
  const sections: string[] = [];

  const add = (title: string, table: ReturnType<typeof dealTable>) => {
    sections.push(...tableToRows(title, table), "");
  };

  if (ready) add("Purchase and deal analysis", dealTable(numbers));
  if (ready) add("Returns and key numbers", returnsTable(deal, numbers));
  if (result.purchasePrice > 0) {
    add("Cash at closing", closingTable(numbers));
    add("Cash after closing", afterClosingTable(numbers));
  }
  if (result.arv > 0) add("Offer suggestions", offersTable(numbers));
  if (result.arv > 0) add("Max offer", maxOfferTable(numbers));
  if (ready) add("If things go wrong", whatIfTable(numbers));
  if (result.purchasePrice > 0) {
    add("Financing detail", financingTable(numbers));
    add("Holding costs detail", holdingTable(deal, numbers));
    add("Buying costs detail", buyingTable(deal, numbers));
  }
  if (ready) add("Selling costs detail", sellingTable(deal, numbers));
  add("Property and project", propertyTable(deal));
  if (rehab.total > 0) {
    add("Rehab estimate", rehabTable(deal, numbers));
    for (const t of rehabItemTables(numbers)) add(t.title, t);
  }
  if (ready) add("How each number is worked out", workingTable(deal, numbers));

  // UTF-8 BOM so Excel opens it correctly
  return "\uFEFF" + sections.join("\n");
}

export function downloadCsv(deal: Deal, numbers: Numbers): void {
  const content = buildCsv(deal, numbers);
  const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = reportFilename(deal.address, "csv");
  a.click();
  URL.revokeObjectURL(url);
}
