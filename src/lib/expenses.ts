import { percentOf } from "./cents";

/** The bills of one house, what was paid on them, and everything worked out from that. All money is in whole cents. */
export const jobStatuses = ["Not started", "In progress", "Done"] as const;
export type JobStatus = (typeof jobStatuses)[number];

export const methods = ["Cash", "Zelle", "Venmo", "Check", "Card", "Other"] as const;
export type Method = (typeof methods)[number];

export interface Payment {
  id: string;
  /** Dates are plain text like 2026-03-15, because a bill has a day and not a time. */
  date: string;
  cents: number;
  method: Method;
  /** The number of a check, or the nickname of a card. Never a card number. */
  detail: string;
  draw: number | null;
  note: string;
}

/** Something that went back to the store. It lowers the bill right away, and what was paid once the money is back. */
export interface Refund extends Payment {
  received: boolean;
}

export interface Receipt {
  id: string;
  name: string;
  type: string;
  bytes: number;
}

export interface Bill {
  id: string;
  /** Goes up with every save, so two people cannot write over each other. */
  revision: number;
  date: string;
  vendor: string | null;
  description: string;
  cents: number;
  category: string | null;
  status: JobStatus;
  note: string;
  payments: Payment[];
  refunds: Refund[];
  receipts: Receipt[];
  createdAt: string;
}

export interface Vendor {
  id: string;
  name: string;
  /** Other names that were merged into this one. */
  aliases: string[];
  /** Someone put it in the list of subs, on the page with subs and lenders. */
  sub?: boolean;
  trade?: string;
}

export interface Category {
  id: string;
  name: string;
  /** What this house may spend on it. Null when nobody set one. */
  budget: number | null;
}

export interface Draw {
  number: number;
  requested: number | null;
  received: number | null;
  date: string;
  note: string;
}

/** Everything the Expenses tab of one house shows. */
export interface Book {
  house: string;
  address: string;
  budget: number | null;
  bills: Bill[];
  vendors: Vendor[];
  categories: Category[];
  draws: Draw[];
}

const sum = (amounts: number[]) => amounts.reduce((total, amount) => total + amount, 0);
const centsOf = (rows: { cents: number }[]) => sum(rows.map(({ cents }) => cents));

// ---------------------------------------------------------------- one bill

export interface BillMath {
  /** The bill after returns. */
  net: number;
  paid: number;
  stillOwe: number;
  /** Money the store still has to give back for a return. */
  refundDue: number;
  /** Paid by mistake: more than the bill, apart from a refund that is on its way. */
  overpaid: number;
}

export function billMath({ cents, payments, refunds }: Pick<Bill, "cents" | "payments" | "refunds">): BillMath {
  const net = cents - centsOf(refunds);
  const paid = centsOf(payments) - centsOf(refunds.filter(({ received }) => received));
  const extra = Math.max(0, paid - net);
  const refundDue = Math.min(extra, centsOf(refunds.filter(({ received }) => !received)));
  return { net, paid, stillOwe: Math.max(0, net - paid), refundDue, overpaid: extra - refundDue };
}

/** Worked out from the payments, so nobody has to type it or keep it right. */
export function paymentStatus(bill: Pick<Bill, "cents" | "payments" | "refunds">): string {
  const { net, paid, stillOwe, refundDue, overpaid } = billMath(bill);
  if (overpaid > 0) return "Overpaid";
  if (refundDue > 0) return "Refund due";
  if (stillOwe > 0) return paid > 0 ? "Partly paid" : "Not paid";
  return net === 0 && bill.refunds.length > 0 ? "Refunded" : "Paid";
}

/** "Percent now, rest when done": what to pay today and what is left. The two always add up to the bill. */
export function splitDeposit(cents: number, percentNow: number): { now: number; later: number } {
  const now = percentOf(cents, percentNow);
  return { now, later: cents - now };
}

// ---------------------------------------------------------------- the whole house

export interface Totals {
  totalBills: number;
  paid: number;
  stillOwe: number;
  refundDue: number;
}

export function totalsOf(bills: Pick<Bill, "cents" | "payments" | "refunds">[]): Totals {
  const each = bills.map(billMath);
  return {
    totalBills: sum(each.map(({ net }) => net)),
    paid: sum(each.map(({ paid }) => paid)),
    stillOwe: sum(each.map(({ stillOwe }) => stillOwe)),
    refundDue: sum(each.map(({ refundDue }) => refundDue)),
  };
}

export const leftInBudget = (budget: number, totalBills: number) => budget - totalBills;

// ---------------------------------------------------------------- finding things

export interface Filter {
  search: string;
  draw: number | "none" | null;
  category: string | "none" | null;
  vendor: string | null;
  status: JobStatus | null;
  method: Method | null;
  noReceipt: boolean;
  owing: boolean;
  /** First and last payment date, both included. */
  from: string;
  to: string;
}

export const everything: Filter = {
  search: "", draw: null, category: null, vendor: null, status: null, method: null, noReceipt: false, owing: false, from: "", to: "",
};

export const isFiltered = (filter: Filter) => Object.entries(filter).some(([name, value]) => value !== everything[name as keyof Filter]);

/** True when a filter is about single payments. The totals then count only the payments that fit it. */
export const picksPayments = ({ draw, method, from, to }: Filter) => draw !== null || method !== null || from !== "" || to !== "";

const fits = ({ draw, method, from, to }: Filter) => (payment: Payment) =>
  (draw === null || (payment.draw ?? "none") === draw) &&
  (method === null || payment.method === method) &&
  (from === "" || payment.date >= from) &&
  (to === "" || payment.date <= to);

/** Money that moved: payments, and refunds that arrived. A refund counts as less spent. */
export interface Movement extends Payment {
  bill: Bill;
  kind: "Payment" | "Refund";
  /** Below zero for a refund. */
  signed: number;
}

export function movements(bills: Bill[], filter: Filter = everything): Movement[] {
  const fit = fits(filter);
  return bills
    .flatMap((bill) => [
      ...bill.payments.filter(fit).map((payment): Movement => ({ ...payment, bill, kind: "Payment", signed: payment.cents })),
      ...bill.refunds.filter((refund) => refund.received && fit(refund)).map((refund): Movement => ({ ...refund, bill, kind: "Refund", signed: -refund.cents })),
    ])
    .sort((a, b) => a.date.localeCompare(b.date) || a.bill.createdAt.localeCompare(b.bill.createdAt));
}

/** What is on screen for a filter. Paid counts only the payments that fit, so one draw shows what that draw paid. */
export function shownTotals(bills: Bill[], filter: Filter): Totals {
  const totals = totalsOf(bills);
  return picksPayments(filter) ? { ...totals, paid: sum(movements(bills, filter).map(({ signed }) => signed)) } : totals;
}

const plain = (text: string) => text.toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "");

export function filterBills({ bills, vendors, categories }: Pick<Book, "bills" | "vendors" | "categories">, filter: Filter): Bill[] {
  const words = plain(filter.search).split(/\s+/).filter(Boolean);
  const names = new Map([...vendors, ...categories].map(({ id, name }) => [id, name]));
  const fit = fits(filter);
  return bills.filter((bill) => {
    if (filter.category !== null && (bill.category ?? "none") !== filter.category) return false;
    if (filter.vendor !== null && bill.vendor !== filter.vendor) return false;
    if (filter.status !== null && bill.status !== filter.status) return false;
    if (filter.noReceipt && bill.receipts.length > 0) return false;
    if (filter.owing && billMath(bill).stillOwe === 0) return false;
    if (picksPayments(filter) && ![...bill.payments, ...bill.refunds.filter(({ received }) => received)].some(fit)) return false;
    if (words.length === 0) return true;
    const paid = [...bill.payments, ...bill.refunds].flatMap(({ method, detail, note }) => [method, detail, note]);
    const amount = `${bill.cents / 100} ${(bill.cents / 100).toLocaleString("en-US")}`;
    const text = plain([names.get(bill.vendor ?? ""), names.get(bill.category ?? ""), bill.description, bill.note, amount, ...paid].join(" "));
    return words.every((word) => text.includes(word));
  });
}

export const sorts = {
  newest: "Newest first",
  oldest: "Oldest first",
  largest: "Largest bill",
  owing: "Most owed",
  vendor: "Store or sub",
  category: "Category",
} as const;
export type Sort = keyof typeof sorts;

export function sortBills({ vendors, categories }: Pick<Book, "vendors" | "categories">, bills: Bill[], sort: Sort): Bill[] {
  const names = new Map([...vendors, ...categories].map(({ id, name }) => [id, name]));
  // Bills without a name go last.
  const name = (id: string | null) => names.get(id ?? "") ?? "\uffff";
  const newest = (a: Bill, b: Bill) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt);
  const by: Record<Sort, (a: Bill, b: Bill) => number> = {
    newest,
    oldest: (a, b) => -newest(a, b),
    largest: (a, b) => billMath(b).net - billMath(a).net,
    owing: (a, b) => billMath(b).stillOwe - billMath(a).stillOwe,
    vendor: (a, b) => name(a.vendor).localeCompare(name(b.vendor)),
    category: (a, b) => name(a.category).localeCompare(name(b.category)),
  };
  return [...bills].sort((a, b) => by[sort](a, b) || newest(a, b));
}

// ---------------------------------------------------------------- totals by category, sub and draw

export interface Group extends Totals {
  id: string | null;
  name: string;
  bills: number;
  budget: number | null;
}

/** One line for each category or sub that has a bill, largest first. Categories with a budget are always listed. */
export function groupBills({ vendors, categories }: Pick<Book, "vendors" | "categories">, bills: Bill[], by: "category" | "vendor", filter: Filter = everything): Group[] {
  const all: { id: string | null; name: string; budget: number | null }[] =
    by === "category"
      ? [...categories, { id: null, name: "No category", budget: null }]
      : [...vendors.map(({ id, name }) => ({ id, name, budget: null })), { id: null, name: "No name", budget: null }];
  return all
    .map(({ id, name, budget }) => {
      const mine = bills.filter((bill) => bill[by] === id);
      return { id, name, budget, bills: mine.length, ...shownTotals(mine, filter) };
    })
    .filter(({ bills: count, budget }) => count > 0 || budget !== null)
    .sort((a, b) => b.totalBills - a.totalBills || a.name.localeCompare(b.name));
}

export interface DrawTotal extends Draw {
  spent: number;
}

/** Every draw that has a payment or a line of its own, in order. */
export function drawTotals({ draws, bills }: Pick<Book, "draws" | "bills">, filter: Filter = everything): { draws: DrawTotal[]; noDraw: number } {
  const moved = movements(bills, filter);
  const spentIn = (draw: number | null) => sum(moved.filter((movement) => movement.draw === draw).map(({ signed }) => signed));
  const numbers = new Set([...draws.map(({ number }) => number), ...moved.flatMap(({ draw }) => draw ?? [])]);
  return {
    draws: [...numbers]
      .sort((a, b) => a - b)
      .map((number) => ({ number, requested: null, received: null, date: "", note: "", ...draws.find((draw) => draw.number === number), spent: spentIn(number) })),
    noDraw: spentIn(null),
  };
}

// ---------------------------------------------------------------- stores and subs

const squash = (name: string) => plain(name).replace(/&/g, "and").replace(/[^a-z0-9]/g, "");
const initials = (name: string) => plain(name).split(/[^a-z0-9]+/).map((word) => word[0] ?? "").join("");

/** The store or sub someone means by exactly this name, also under a name that was merged into it. */
export const findVendor = (vendors: Vendor[], name: string): Vendor | undefined =>
  squash(name) ? vendors.find((vendor) => [vendor.name, ...vendor.aliases].some((known) => squash(known) === squash(name))) : undefined;

/** Ones that may be the same under another name: "HD" and "Home Depot", or a slip of one letter. */
export function similarVendors(vendors: Vendor[], name: string): Vendor[] {
  const typed = squash(name);
  if (typed.length < 2) return [];
  return vendors.filter((vendor) =>
    [vendor.name, ...vendor.aliases].some((known) => {
      const other = squash(known);
      if (other === typed || other.length < 2) return false;
      const [short, long] = typed.length < other.length ? [typed, other] : [other, typed];
      return (short.length >= 4 && long.startsWith(short)) || initials(known) === typed || initials(name) === other || (short.length >= 5 && isOneSlip(short, long));
    }),
  );
}

/** True when one letter was missed, added, changed or swapped with the next. */
function isOneSlip(short: string, long: string): boolean {
  if (long.length - short.length > 1) return false;
  let i = 0;
  while (i < short.length && short[i] === long[i]) i++;
  if (long.length > short.length) return short.slice(i) === long.slice(i + 1);
  return short.slice(i + 1) === long.slice(i + 1) || (short[i] === long[i + 1] && short[i + 1] === long[i] && short.slice(i + 2) === long.slice(i + 2));
}
