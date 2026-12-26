import { centsText, moneyCents, toCents } from "./cents";
import { dayWords } from "./expense-report";
import { billMath, splitDeposit, type Bill, type Book, type JobStatus, type Method, type Payment, type Refund } from "./expenses";
import { parseDay } from "./format";
import { newId } from "./house";

/** A bill while someone types it: amounts are still text, exactly as typed. It is plain data, so a browser can keep it. */
export interface PaymentRow {
  id: string;
  date: string;
  amount: string;
  method: Method;
  detail: string;
  draw: string;
  note: string;
  received: boolean;
}

/** How a new bill was paid. Bills that are saved already have rows instead. */
export type PayPlan = "full" | "part" | "percent" | "later" | "rows";

export interface BillDraft {
  id: string;
  revision: number;
  date: string;
  vendorName: string;
  description: string;
  total: string;
  category: string;
  status: JobStatus;
  note: string;
  /** Puts the name in the list of subs with this bill. */
  asSub?: boolean;
  plan: PayPlan;
  percent: string;
  /** For the plan "part": what is paid now. Empty is nothing. */
  paidNow: string;
  /** The one payment a new bill makes. */
  first: PaymentRow;
  payments: PaymentRow[];
  refunds: PaymentRow[];
}

/** What gets sent. */
export interface BillToSave {
  id: string;
  revision: number;
  date: string;
  vendorName: string;
  description: string;
  cents: number;
  category: string | null;
  status: JobStatus;
  note: string;
  payments: Payment[];
  refunds: Refund[];
}

/** Most people pay the same way as last time, so a new payment starts like the last one. */
export function newRow(book: Pick<Book, "bills">, today: string): PaymentRow {
  const last = [...book.bills].sort((a, b) => a.createdAt.localeCompare(b.createdAt)).findLast(({ payments }) => payments.length > 0)?.payments.at(-1);
  const detail = last?.method === "Card" ? last.detail : "";
  return { id: newId(), date: today, amount: "", method: last?.method ?? "Card", detail, draw: last?.draw ? String(last.draw) : "", note: "", received: true };
}

export function newDraft(book: Pick<Book, "bills">, today: string): BillDraft {
  return {
    id: newId(), revision: 0, date: today, vendorName: "", description: "", total: "", category: "", status: "Not started", note: "",
    plan: "full", percent: "80", paidNow: "", first: newRow(book, today), payments: [], refunds: [],
  };
}

const toRow = (payment: Payment, received = true): PaymentRow => ({ ...payment, amount: centsText(payment.cents), draw: payment.draw ? String(payment.draw) : "", received });

export function draftOf(book: Pick<Book, "bills" | "vendors">, bill: Bill, today: string): BillDraft {
  return {
    ...newDraft(book, today), id: bill.id, revision: bill.revision, date: bill.date, vendorName: book.vendors.find(({ id }) => id === bill.vendor)?.name ?? "",
    description: bill.description, total: centsText(bill.cents), category: bill.category ?? "", status: bill.status, note: bill.note, plan: "rows",
    payments: bill.payments.map((payment) => toRow(payment)), refunds: bill.refunds.map((refund) => toRow(refund, refund.received)),
  };
}

/** The same bill again, dated today. What was paid on the first one is not copied. */
export const copyOf = (book: Pick<Book, "bills" | "vendors">, bill: Bill, today: string): BillDraft => {
  const { vendorName, description, total, category } = draftOf(book, bill, today);
  return { ...newDraft(book, today), vendorName, description, total, category };
};

class Wrong extends Error {}

function readRow(row: PaymentRow, what: string): Payment {
  const cents = toCents(row.amount);
  if (!cents) throw new Wrong(`Type the amount of the ${what}, like 1,250 or 437.90.`);
  if (!parseDay(row.date)) throw new Wrong(`Pick the date of the ${what}.`);
  const detail = takesDetail(row.method) ? row.detail.trim() : "";
  if (detail.replace(/\D/g, "").length >= 12) throw new Wrong("Never type a full card number. A nickname, such as Blue card, is enough.");
  const draw = row.draw.trim() ? Number(row.draw) : null;
  if (draw !== null && !(Number.isInteger(draw) && draw >= 1 && draw <= 99)) throw new Wrong("A draw is a number from 1 to 99.");
  return { id: row.id, date: row.date, cents, method: row.method, detail, draw, note: row.note.trim() };
}

export const takesDetail = (method: Method) => method === "Check" || method === "Card" || method === "Other";

/** What a bill that is being typed pays right away. Null when it is not an amount. */
export function paidNow({ plan, percent, paidNow: typed }: Pick<BillDraft, "plan" | "percent" | "paidNow">, cents: number): number | null {
  if (plan === "full") return cents;
  if (plan === "percent") return splitDeposit(cents, Number(percent)).now;
  return plan === "part" && typed.trim() ? toCents(typed) : 0;
}

/** Turns what was typed into a bill, or says in plain words what is missing. */
export function readDraft(draft: BillDraft): { bill: BillToSave } | { problem: string } {
  try {
    const cents = toCents(draft.total);
    if (cents === null) throw new Wrong("Type the total of the bill, like 1,250 or 437.90.");
    if (!draft.vendorName.trim() && !draft.description.trim()) throw new Wrong("Type a store or sub, or a description.");
    if (!parseDay(draft.date)) throw new Wrong("Pick the date of the bill.");
    const payments: Payment[] = draft.payments.map((row) => readRow(row, "payment"));
    if (draft.plan === "percent" && !/^\d{1,2}$/.test(draft.percent.trim())) throw new Wrong("The percent to pay now is a whole number from 1 to 99.");
    const now = paidNow(draft, cents);
    if (now === null) throw new Wrong("Type what is paid now, like 1,250 or 437.90.");
    // A new bill is paid on its own date. One that was saved before is paid on the day that was picked.
    if (now > 0) payments.push(readRow({ ...draft.first, date: draft.revision > 0 ? draft.first.date : draft.date, amount: centsText(now) }, "payment"));
    const refunds = draft.refunds.map((row): Refund => ({ ...readRow(row, "return"), received: row.received }));
    if (refunds.reduce((sum, refund) => sum + refund.cents, 0) > cents) throw new Wrong("The returns add up to more than the bill.");
    return {
      bill: {
        id: draft.id, revision: draft.revision, date: draft.date, vendorName: draft.vendorName.trim(), description: draft.description.trim(), cents,
        category: draft.category || null, status: draft.status, note: draft.note.trim(), payments, refunds,
      },
    };
  } catch (error) {
    if (error instanceof Wrong) return { problem: error.message };
    throw error;
  }
}

/** How much more than the bill the typed payments come to. Zero when they do not, or when something is not filled in yet. */
export function typedTooMuch(draft: BillDraft): number {
  const read = readDraft(draft);
  return "bill" in read ? billMath(read.bill).overpaid : 0;
}

// ---------------------------------------------------------------- one cell of the table

export type Column = "date" | "vendorName" | "description" | "category" | "total" | "paid" | "method" | "status" | "draw" | "note";

/** True when a cell only shows a list of payments. Those are changed one by one, in the details of the bill. */
export function needsDetails({ payments, refunds }: Pick<Bill, "payments" | "refunds">, column: Column): boolean {
  if (column === "paid") return payments.length > 1 || refunds.length > 0;
  return (column === "method" || column === "draw") && (payments.length !== 1 || refunds.length > 0);
}

/** What a cell holds when someone starts to type in it. */
export function cellText(draft: BillDraft, column: Column): string {
  if (column === "paid") return draft.payments[0]?.amount ?? "0";
  if (column === "method" || column === "draw") return draft.payments[0]?.[column] ?? "";
  return draft[column];
}

/** Puts one cell on a saved bill. A bill without a payment gets its first one from the Paid cell. */
export function withCell(draft: BillDraft, column: Column, typed: string, fresh: PaymentRow): BillDraft | { problem: string } {
  if (column !== "paid" && column !== "method" && column !== "draw") return { ...draft, [column]: typed };
  const [payment] = draft.payments;
  if (draft.payments.length > 1 || draft.refunds.length > 0) return { problem: "This bill has more than one payment. Change them in its details." };
  if (column !== "paid") return payment ? { ...draft, payments: [{ ...payment, ...(column === "method" ? { method: typed as Method, detail: "" } : { draw: typed }) }] } : draft;
  const nothing = typed.trim() === "" || toCents(typed) === 0;
  if (nothing) return payment ? { problem: "To take a payment off, open the details of this bill." } : draft;
  return { ...draft, payments: [{ ...(payment ?? fresh), amount: typed }] };
}

/** How a cell looks when nobody is typing in it. */
export function cellWords(column: Column, typed: string, categories: Book["categories"]): string {
  if (column === "date") return dayWords(typed);
  if (column === "category") return categories.find(({ id }) => id === typed)?.name ?? "";
  if (column === "total" || column === "paid") return moneyCents(toCents(typed) ?? 0);
  return column === "draw" && typed ? `Draw ${typed}` : typed;
}
