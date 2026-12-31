import { jsPDF } from "jspdf";
import { brand, disclaimer } from "@/config/brand";
import { targetText, type Deal, type Numbers } from "./deal";
import { formatDay, formatMoney, formatPercent, plainNumber } from "./format";
import { gold, gray, ink, line, navy, soft } from "./pdf-colors";
import { drawMap, mapHeight } from "./pdf-map";
import type { Stage } from "./progress";
import { levelColors, type Level, type Rating } from "./rating";
import {
  afterClosingTable,
  buyingTable,
  checklistTable,
  closingTable,
  dealTable,
  financingTable,
  holdingTable,
  maxOfferTable,
  offersTable,
  progressTable,
  propertyTable,
  rehabItemTables,
  rehabTable,
  returnsTable,
  saleShares,
  sellingTable,
  whatIfTable,
  workingTable,
  type Table,
  type TableRow,
} from "./tables";

/** One report with the numbers from all three calculators. Sizes are in points, on US Letter paper. */
const PAGE = { width: 612, height: 792 };
const MARGIN = 36;
const GAP = 16;
const FULL = PAGE.width - MARGIN * 2;
const HALF = (FULL - GAP) / 2;
const TOP = MARGIN;
const BOTTOM = PAGE.height - 62;

const BAR = 18;
const LINE = 10.5;
const ROW_PADDING = 4.5;
/** How wide each column of values is. A table with three of them has less room for each. */
const valueColumn = (count: number) => (count > 2 ? 63 : 74);

/** The built-in PDF fonts cover English and Western European letters. Anything else would print as noise. */
export function printable(text: string): string {
  return text
    .normalize("NFC")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2010-\u2015\u2212]/g, "-")
    .replace(/[^\n\u0020-\u007e\u00a0-\u00ff]/g, "?");
}

interface MeasuredRow {
  row: TableRow;
  label: string[];
  detail: string[];
  values: string[][];
  height: number;
}

export class Report {
  readonly doc = new jsPDF({ unit: "pt", format: "letter", compress: true });
  /** How far down each of the two columns has been filled. */
  private filled = [TOP, TOP];

  private font(size: number, color: string, bold = false) {
    this.doc.setFont("helvetica", bold ? "bold" : "normal").setFontSize(size).setTextColor(color);
  }

  private wrap(text: string, width: number, size: number, bold = false): string[] {
    this.font(size, ink, bold);
    return text ? this.doc.splitTextToSize(printable(text), width) : [];
  }

  private measure({ rows, columns }: Table, width: number): MeasuredRow[] {
    return rows.map((row) => {
      const bold = row.kind === "total";
      const single = !columns;
      const column = valueColumn(row.values.length);
      const values = row.values.map((value) => this.wrap(value, single ? width * 0.5 : column, 8.5, bold));
      this.font(8.5, ink, bold);
      const valueWidth = single
        ? Math.max(0, ...values.flat().map((text) => this.doc.getTextWidth(text)))
        : column * row.values.length;
      const labelWidth = width - valueWidth - 26 - (row.color ? 12 : 0);
      const label = this.wrap(row.label, labelWidth, 8.5, bold);
      const detail = this.wrap(row.detail ?? "", labelWidth, 7.5);
      const lines = Math.max(label.length + detail.length * 0.9, ...values.map((text) => text.length));
      return { row, label, detail, values, height: lines * LINE + ROW_PADDING * 2 - 2 };
    });
  }

  private titleBar(title: string, x: number, top: number, width: number, total?: string) {
    this.doc.setFillColor(gold).rect(x, top, width, BAR, "F");
    this.font(9, navy, true);
    this.doc.text(printable(title), x + 8, top + 12.2);
    if (total) this.doc.text(total, x + width - 8, top + 12.2, { align: "right" });
  }

  /** A word on its own color, such as "Good" on green. `right` is where the text ends. */
  private pill(text: string, level: Level, right: number, baseline: number, size: number) {
    const { doc } = this;
    this.font(size, ink, true);
    const width = doc.getTextWidth(text);
    doc.setFillColor(levelColors[level].tint).roundedRect(right - width - 14, baseline - size, width + 19, size + 3.5, 5, 5, "F");
    doc.setFillColor(levelColors[level].strong).circle(right - width - 7, baseline - size * 0.36, 2.2, "F");
    doc.text(text, right, baseline, { align: "right" });
  }

  private drawTable(table: Table, rows: MeasuredRow[], x: number, top: number, width: number): number {
    const { doc } = this;
    this.titleBar(table.title, x, top, width, table.total);

    let y = top + BAR;
    const valueX = (i: number, count: number) => x + width - 8 - (count - 1 - i) * valueColumn(count);
    if (table.columns) {
      this.font(7.5, gray, true);
      table.columns.forEach((name, i) => {
        if (i === 0) doc.text(printable(name), x + 8, y + 10);
        else doc.text(printable(name), valueX(i - 1, table.columns!.length - 1), y + 10, { align: "right" });
      });
      y += 14;
      doc.setDrawColor(line).line(x, y, x + width, y);
    }

    rows.forEach(({ row, label, detail, values, height }, index) => {
      const bold = row.kind === "total";
      if (bold) doc.setFillColor(soft).rect(x, y, width, height, "F");
      const textTop = y + ROW_PADDING + 7;
      let textX = x + 8;
      if (row.color) {
        doc.setFillColor(row.color).rect(textX, textTop - 6.5, 7, 7, "F");
        textX += 12;
      }
      this.font(8.5, bold ? navy : ink, bold);
      label.forEach((text, i) => doc.text(text, textX, textTop + i * LINE));
      this.font(7.5, gray);
      detail.forEach((text, i) => doc.text(text, textX, textTop + label.length * LINE + i * LINE * 0.9 - 1));
      values.forEach((lines, i) => {
        if (row.level && i === values.length - 1) return this.pill(lines.join(" "), row.level, valueX(i, values.length), textTop, 8);
        const loss = row.loss && lines[0]?.startsWith("-");
        this.font(8.5, loss ? "#A3221B" : bold ? navy : ink, bold);
        lines.forEach((text, j) => doc.text(text, valueX(i, values.length), textTop + j * LINE, { align: "right" }));
      });
      y += height;
      if (index < rows.length - 1) doc.setDrawColor(line).setLineWidth(0.5).line(x, y, x + width, y);
    });
    doc.setDrawColor(line).setLineWidth(0.75).rect(x, top, width, y - top);

    if (table.note) {
      const note = this.wrap(table.note, width - 4, 7.5);
      this.font(7.5, gray);
      note.forEach((text, i) => doc.text(text, x + 2, y + 10 + i * 9));
      y += 6 + note.length * 9;
    }
    return y;
  }

  private newPage() {
    this.doc.addPage();
    this.filled = [TOP, TOP];
  }

  /** Puts a table in the emptier column, or across the page. A table too long for the room left is split. */
  add(table: Table, across = false) {
    if (table.rows.length === 0) return;
    const width = across ? FULL : HALF;
    const note = this.wrap(table.note ?? "", width - 4, 7.5).length;
    const extra = BAR + (table.columns ? 14 : 0) + (note > 0 ? 6 + note * 9 : 0);
    const rows = this.measure(table, width);
    const height = extra + rows.reduce((sum, row) => sum + row.height, 0);

    const pick = () => (across ? 0 : this.filled[0] <= this.filled[1] ? 0 : 1);
    const start = () => (across ? Math.max(...this.filled) : this.filled[pick()]);
    if (start() > TOP && start() + height > BOTTOM) this.newPage();

    let left = rows;
    let part = table;
    while (left.length > 0) {
      const column = pick();
      const top = start();
      let used = extra;
      let count = 0;
      while (count < left.length && top + used + left[count].height <= BOTTOM) used += left[count++].height;
      count = Math.max(1, count);
      const end = this.drawTable(part, left.slice(0, count), MARGIN + column * (HALF + GAP), top, width);
      if (across) this.filled = [end + 14, end + 14];
      else this.filled[column] = end + 14;
      left = left.slice(count);
      part = { ...table, title: `${table.title} (continued)`, total: undefined };
      if (left.length > 0) this.newPage();
    }
  }

  /** The navy band, the name of the house and the headline figures. */
  addTop(title: string, facts: string, logo: Uint8Array | null, figures: [string, string][], rating: Rating | null, kind = "House flip report") {
    const { doc } = this;
    doc.setFillColor(navy).rect(0, 0, PAGE.width, 78, "F");
    if (logo) {
      const { width, height } = doc.getImageProperties(logo);
      doc.addImage(logo, "PNG", MARGIN, 21, (36 * width) / height, 36);
    } else {
      this.font(18, "#FFFFFF", true);
      doc.text(brand.name, MARGIN, 45);
    }
    this.font(15, "#FFFFFF", true);
    doc.text(kind, PAGE.width - MARGIN, 38, { align: "right" });
    this.font(9, "#FFFFFF");
    doc.text(`Made ${formatDay(new Date())}`, PAGE.width - MARGIN, 53, { align: "right" });

    let y = 104;
    const lines = this.wrap(title, FULL, 15, true);
    this.font(15, navy, true);
    lines.forEach((text, i) => doc.text(text, MARGIN, y + i * 18));
    y += lines.length * 18;
    if (facts) {
      this.font(9, gray);
      doc.text(printable(facts), MARGIN, y - 3);
      y += 12;
    }

    const width = (FULL - 8 * (figures.length - 1)) / figures.length;
    figures.forEach(([label, value], i) => {
      const x = MARGIN + i * (width + 8);
      // The first figure is the profit. Its ring is green, orange or red, like the one on screen.
      if (i === 0 && rating) doc.setDrawColor(levelColors[rating.level].strong).setLineWidth(1.75);
      else doc.setDrawColor(line).setLineWidth(0.75);
      doc.setFillColor(soft).rect(x, y, width, 44, "FD");
      this.font(8, gray);
      doc.text(printable(label), x + 9, y + 15);
      this.font(15, navy, true);
      // A very large amount is printed smaller, so it stays in its box.
      this.font(Math.min(15, (15 * (width - 18)) / doc.getTextWidth(value)), navy, true);
      doc.text(value, x + 9, y + 34);
    });
    this.filled = [y + 58, y + 58];
  }

  /** The bar that shows where the sale price goes. The colors match the squares in the table under it. */
  addSaleBar({ result }: Numbers) {
    const shares = saleShares(result).filter(({ amount }) => amount > 0);
    const total = shares.reduce((sum, { amount }) => sum + amount, 0);
    const y = this.filled[0];
    let x = MARGIN;
    for (const { amount, color } of shares) {
      const width = (amount / total) * FULL;
      this.doc.setFillColor(color).rect(x, y, Math.max(0.5, width - 1), 12, "F");
      x += width;
    }
    this.font(8, gray);
    this.doc.text("Where the sale price goes. Each color matches a line in the first table.", MARGIN, y + 23);
    this.filled = [y + 36, y + 36];
  }

  /** The whole flip as boxes and arrows, across the page. */
  addMap(numbers: Numbers) {
    const height = BAR + mapHeight(numbers);
    if (Math.max(...this.filled) + height > BOTTOM) this.newPage();
    const top = Math.max(...this.filled);
    this.titleBar("Map of the whole flip", MARGIN, top, FULL);
    drawMap(this.doc, numbers, MARGIN, top + BAR, FULL);
    this.doc.setDrawColor(line).setLineWidth(0.75).rect(MARGIN, top, FULL, height);
    this.filled = [top + height + 14, top + height + 14];
  }

  addText(title: string, text: string) {
    this.add({ title, rows: text.split(/\n+/).map((label) => ({ label, values: [] })) }, true);
  }

  /** The same footer on every page, once the number of pages is known. */
  finish(small: string = disclaimer) {
    const { doc } = this;
    const pages = doc.getNumberOfPages();
    const contacts = brand.contacts.map(({ name, phone }) => `${name} ${phone}`).join("   ");
    for (let page = 1; page <= pages; page++) {
      doc.setPage(page);
      const y = PAGE.height - 42;
      doc.setDrawColor(line).setLineWidth(0.75).line(MARGIN, y, PAGE.width - MARGIN, y);
      this.font(8, navy, true);
      doc.text(`${brand.name}   ${contacts}`, MARGIN, y + 13);
      doc.text(`Page ${page} of ${pages}`, PAGE.width - MARGIN, y + 13, { align: "right" });
      this.font(7.5, gray);
      doc.text(small, MARGIN, y + 24);
    }
  }
}

function headlines({ result, maxOffer, target, rehab, ready }: Numbers): [string, string][] {
  const offer: [string, string] = [
    `Max offer, ${targetText(target)}`,
    maxOffer === null ? "None" : formatMoney(maxOffer),
  ];
  if (ready) {
    return [
      [result.profit < 0 ? "Net loss" : "Net profit", formatMoney(result.profit)],
      ["Return on total cost", formatPercent(result.returnOnCost ?? 0)],
      ["Cash needed", formatMoney(result.cashNeeded)],
      offer,
    ];
  }
  return [
    ["Rehab", formatMoney(result.rehab || rehab.total)],
    ...(result.purchasePrice > 0 ? [["Cash to close", formatMoney(result.cashAtClosing)] as [string, string]] : []),
    ...(result.arv > 0 ? [offer] : []),
  ];
}

export function buildReport(deal: Deal, numbers: Numbers, logo: Uint8Array | null, stages: Stage[] = []): jsPDF {
  const { result, ready, rehab } = numbers;
  const report = new Report();
  const title = deal.address.trim() || "House flip estimate";
  const facts = [
    result.purchasePrice > 0 && `Price ${formatMoney(result.purchasePrice)}`,
    result.rehab > 0 && `Rehab ${formatMoney(result.rehab)}`,
    result.arv > 0 && `ARV ${formatMoney(result.arv)}`,
    result.months > 0 && `${plainNumber(result.months)} months`,
  ];
  report.doc.setProperties({ title: printable(title), author: brand.name, creator: brand.name });
  report.addTop(title, facts.filter(Boolean).join("   "), logo, headlines(numbers), numbers.rating);

  // Parts with nothing in them yet are left out, so a report made halfway is still worth reading.
  if (ready) report.addSaleBar(numbers);
  if (ready) report.add(dealTable(numbers));
  if (ready) report.add(returnsTable(deal, numbers));
  if (result.purchasePrice > 0) {
    report.add(closingTable(numbers));
    report.add(afterClosingTable(numbers));
  }
  if (result.arv > 0) report.add(offersTable(numbers));
  if (result.arv > 0) report.add(maxOfferTable(numbers));
  if (ready) report.addMap(numbers);
  if (ready) report.add(whatIfTable(numbers));
  if (result.purchasePrice > 0) {
    report.add(financingTable(numbers));
    report.add(holdingTable(deal, numbers));
    report.add(buyingTable(deal, numbers));
  }
  if (ready) report.add(sellingTable(deal, numbers));
  report.add(propertyTable(deal));
  const checks = checklistTable(deal);
  if (checks) report.add(checks);
  if (stages.length > 0) report.add(progressTable(stages));
  if (rehab.total > 0) {
    report.add({ ...rehabTable(deal, numbers), title: "Rehab estimate" });
    rehabItemTables(numbers).forEach((table) => report.add(table));
  }
  if (deal.notes.trim()) report.addText("Description and notes", deal.notes.trim());
  if (ready) report.add(workingTable(deal, numbers), true);
  report.finish();
  return report.doc;
}

export function reportName(deal: Deal): string {
  const place = printable(deal.address)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);
  return `house-flip-report${place && `-${place}`}.pdf`;
}

/** Null when it cannot be reached. The report then prints the name instead. */
export async function pdfLogo(): Promise<Uint8Array | null> {
  const logo = await fetch(brand.logo.forPdf)
    .then((response) => (response.ok ? response.arrayBuffer() : null))
    .catch(() => null);
  return logo && new Uint8Array(logo);
}

export async function downloadReport(deal: Deal, numbers: Numbers, stages: Stage[]): Promise<void> {
  buildReport(deal, numbers, await pdfLogo(), stages).save(reportName(deal));
}
