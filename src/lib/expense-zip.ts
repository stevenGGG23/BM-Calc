import { zipSync } from "fflate";
import { expenseFilename, reportParts, type ExpenseReport } from "./expense-report";
import type { Receipt } from "./expenses";
import { fetchReceipt } from "./receipt-fetch";
import { saveFile } from "./save-file";

const endings: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/heic": "heic", "application/pdf": "pdf" };

/** "2026-10-05 Home Depot 1500.00.jpg", with a number behind it when a bill has more than one. */
export function receiptNames(report: ExpenseReport): { name: string; receipt: Receipt }[] {
  const used = new Map<string, number>();
  return reportParts(report).lines.flatMap(({ bill, vendor }) =>
    bill.receipts.map((receipt) => {
      // Letters that Windows or a Mac do not allow in a file name.
      const store = vendor.normalize("NFC").replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
      const base = `${bill.date} ${store || "Receipt"} ${(bill.cents / 100).toFixed(2)}`;
      const count = (used.get(base.toLowerCase()) ?? 0) + 1;
      used.set(base.toLowerCase(), count);
      return { receipt, name: `${base}${count > 1 ? ` (${count})` : ""}.${endings[receipt.type] ?? "jpg"}` };
    }),
  );
}

export async function downloadReceiptZip(report: ExpenseReport, onStep: (count: number) => void): Promise<void> {
  const files: Record<string, Uint8Array> = {};
  const list = receiptNames(report);
  for (const [i, { name, receipt }] of list.entries()) {
    onStep(i + 1);
    files[name] = await fetchReceipt(receipt);
  }
  // Photos and PDFs are packed already. Doing it again takes time and saves nothing.
  saveFile(zipSync(files, { level: 0 }) as BlobPart, "application/zip", expenseFilename(report, "zip", "receipts"));
}
