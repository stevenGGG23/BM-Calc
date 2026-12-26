import type { PDFDocument, PDFFont } from "pdf-lib";
import { brand } from "@/config/brand";
import { money } from "./cents";
import { dayWords, expenseFilename, owedWords, paidBy, reportParts, type ExpenseReport } from "./expense-report";
import type { Receipt } from "./expenses";
import { plural } from "./format";
import { pdfLogo, printable, Report } from "./pdf";
import { fetchReceipt } from "./receipt-fetch";
import { kindOf, openPhoto, shrink } from "./receipt-files";
import { saveFile } from "./save-file";
import type { Table } from "./tables";

export function buildExpensePdf(input: ExpenseReport, logo: Uint8Array | null) {
  const { house, words, somePayments, budget, wholeHouse, left, totals, lines, draws, noDraw, byCategory, byVendor, filtered } = reportParts(input);
  const report = new Report();
  report.doc.setProperties({ title: printable(`Expenses of ${house}`), author: brand.name, creator: brand.name });
  const paid = somePayments ? "Paid, shown" : "Paid so far";
  const days = lines.map(({ bill }) => bill.date).sort();
  const range = days.length === 0 ? "" : days[0] === days.at(-1) ? `Bills from ${dayWords(days[0])}` : `Bills from ${dayWords(days[0])} to ${dayWords(days.at(-1)!)}`;
  report.addTop(
    house, range, logo,
    [["Budget", budget === null ? "Not set" : money(budget)], ["Total bills", money(totals.totalBills)], [paid, money(totals.paid)], ["Still owe", money(totals.stillOwe)], ["Left in budget", left === null ? "No budget" : money(left)]],
    null, "Expense report",
  );
  if (words) {
    report.addText("What this report shows", `Only: ${words}. ${plural(lines.length, "bill")} of ${input.book.bills.length}. Left in budget is for the whole house, with ${money(wholeHouse)} in bills.`);
  }
  if (left !== null && left < 0) report.add({ title: "Over budget", rows: [{ label: "The bills come to more than the budget by", values: [money(-left)], kind: "total" }] }, true);

  const groups = (title: string, first: string, list: typeof byCategory, budgets: boolean): Table => ({
    title,
    columns: [first, ...(budgets ? ["Budget"] : []), "Bills", paid, "Still owe"],
    rows: list.map((group) => ({ label: group.name, detail: plural(group.bills, "bill"), values: [...(budgets ? [group.budget === null ? "" : money(group.budget)] : []), money(group.totalBills), money(group.paid), money(group.stillOwe)] })),
  });
  report.add(groups("Totals by category", "Category", byCategory, !filtered && byCategory.some((group) => group.budget !== null)), true);
  report.add(groups("Totals by store or sub", "Store or sub", byVendor, false), true);
  report.add(
    {
      title: "Draws",
      columns: ["Draw", "Spent", "Requested", "Received"],
      rows: [
        ...draws.map((draw) => ({
          label: `Draw ${draw.number}`, detail: [draw.date && `Received ${dayWords(draw.date)}`, draw.note].filter(Boolean).join(". "),
          values: [money(draw.spent), draw.requested === null ? "" : money(draw.requested), draw.received === null ? "" : money(draw.received)],
        })),
        ...(noDraw !== 0 ? [{ label: "Not in a draw", values: [money(noDraw), "", ""] }] : []),
      ],
    },
    true,
  );
  report.add(
    { title: "Still owed", total: money(totals.stillOwe), rows: lines.filter(({ stillOwe }) => stillOwe > 0).map((line) => ({ label: line.vendor, detail: [`Bill ${line.number}`, line.bill.description].filter(Boolean).join(", "), values: [money(line.stillOwe)] })) },
    true,
  );
  report.add(
    {
      title: `Every bill (${lines.length})`,
      columns: ["Bill", "Total", "Paid", "Still owe"],
      rows: lines.map((line) => ({
        label: `${line.number}. ${line.vendor}`,
        detail: [
          [dayWords(line.bill.date), line.category, line.bill.status, owedWords(line)].join(", "),
          line.bill.description,
          ...line.bill.payments.map((payment) => `${dayWords(payment.date)}: ${money(payment.cents)}, ${paidBy(payment)}${payment.draw ? `, draw ${payment.draw}` : ""}${payment.note ? `, ${payment.note}` : ""}`),
          ...line.bill.refunds.map((refund) => `${dayWords(refund.date)}: returned ${money(refund.cents)}, ${refund.received ? `money back by ${paidBy(refund)}` : "money not back yet"}${refund.note ? `, ${refund.note}` : ""}`),
          line.bill.note && `Note: ${line.bill.note}`,
          line.bill.receipts.length ? plural(line.bill.receipts.length, "receipt") : "No receipt",
        ].filter(Boolean).join("\n"),
        values: [money(line.net), money(line.paid), money(line.stillOwe)],
      })),
      note: somePayments ? "Each bill is shown with all of its payments, also those outside the filter." : undefined,
    },
    true,
  );
  report.finish("Made from the bills and payments that were entered.");
  return report.doc;
}

// ---------------------------------------------------------------- receipts at the end

const PAGE = [612, 792] as const;
const EDGE = 36;

/** A photo as a JPG the right way up. Phones can store a photo on its side with a note to turn it, which a PDF ignores. */
async function upright(bytes: Uint8Array, type: "image/jpeg" | "image/png" | "image/heic"): Promise<Uint8Array> {
  const turned = type === "image/jpeg" && new TextDecoder("latin1").decode(bytes.subarray(0, 65_536)).includes("Exif\0\0");
  if (type !== "image/heic" && !turned) return bytes;
  const photo = await openPhoto(new Blob([bytes as BlobPart], { type }), type);
  return new Uint8Array(await (await shrink(photo)).arrayBuffer());
}

/** One receipt on pages of its own. Throws when the file cannot be read. */
async function append(pdf: PDFDocument, font: PDFFont, caption: string, bytes: Uint8Array) {
  const kind = kindOf(bytes);
  if (!kind) throw new Error("Not a receipt file.");
  if (kind === "application/pdf") {
    const { PDFDocument: Pdf } = await import("pdf-lib");
    const source = await Pdf.load(bytes);
    for (const page of await pdf.copyPages(source, source.getPageIndices())) pdf.addPage(page);
    return;
  }
  const fixed = await upright(bytes, kind);
  const image = kindOf(fixed) === "image/png" ? await pdf.embedPng(fixed) : await pdf.embedJpg(fixed);
  const page = pdf.addPage([...PAGE]);
  page.drawText(caption, { x: EDGE, y: PAGE[1] - EDGE, size: 10, font });
  const { width, height } = image.scaleToFit(PAGE[0] - EDGE * 2, PAGE[1] - EDGE * 2 - 20);
  page.drawImage(image, { x: (PAGE[0] - width) / 2, y: PAGE[1] - EDGE - 14 - height, width, height });
}

export async function addReceipts(report: ArrayBuffer, receipts: { caption: string; receipt: Receipt }[], fetcher: (receipt: Receipt) => Promise<Uint8Array> = fetchReceipt): Promise<Uint8Array> {
  const { PDFDocument: Pdf, StandardFonts } = await import("pdf-lib");
  const pdf = await Pdf.load(report);
  const font = await pdf.embedFont(StandardFonts.HelveticaBold);
  for (const { caption, receipt } of receipts) {
    // Without a connection there is no whole report, so this one is not caught.
    const bytes = await fetcher(receipt);
    try {
      await append(pdf, font, caption, bytes);
    } catch {
      const page = pdf.addPage([...PAGE]);
      page.drawText(caption, { x: EDGE, y: PAGE[1] - EDGE, size: 10, font });
      page.drawText("This receipt cannot be put in a PDF, for example because it has a password.", { x: EDGE, y: PAGE[1] - EDGE - 22, size: 10, font });
      page.drawText("Download it from the site, on its bill.", { x: EDGE, y: PAGE[1] - EDGE - 36, size: 10, font });
    }
  }
  return pdf.save();
}

export async function downloadExpensePdf(input: ExpenseReport, withReceipts: boolean): Promise<void> {
  const report = buildExpensePdf(input, await pdfLogo()).output("arraybuffer");
  const receipts = reportParts(input).lines.flatMap((line) =>
    line.bill.receipts.map((receipt, i) => ({
      receipt,
      caption: printable(`Bill ${line.number}, ${line.vendor}, ${dayWords(line.bill.date)}, ${money(line.bill.cents)}`).slice(0, 80) + (line.bill.receipts.length > 1 ? ` (${i + 1} of ${line.bill.receipts.length})` : ""),
    })),
  );
  const done = withReceipts && receipts.length > 0 ? await addReceipts(report, receipts) : report;
  saveFile(done as BlobPart, "application/pdf", expenseFilename(input, "pdf"));
}
