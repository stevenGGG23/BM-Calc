import { billMath, type Payment, type Refund } from "./expenses";

/** Someone who works on the houses or lends money for them. */
export interface Contact {
  id: string;
  name: string;
  business: string;
  /** The trade of a sub, or the kind of loan of a lender. */
  trade: string;
  phone: string;
  email: string;
  note: string;
  w9: boolean;
  w9On: string;
}

/** One bill of a sub, from any house. */
export interface SubBill {
  id: string;
  house: string;
  address: string;
  date: string;
  description: string;
  cents: number;
  payments: Pick<Payment, "date" | "cents">[];
  refunds: Pick<Refund, "date" | "cents" | "received">[];
}

export interface Sub extends Contact {
  bills: SubBill[];
}

export interface ContactBook {
  subs: Sub[];
  lenders: Contact[];
  /** Names on bills that are not in the list of subs, such as stores. */
  others: string[];
}

export type Kind = "sub" | "lender";

export const trades = ["General contractor", "Demolition", "Framing", "Roofing", "Plumbing", "Electrical", "HVAC", "Insulation", "Drywall", "Cabinets", "Tile", "Paint", "Flooring", "Landscaping", "Cleaning", "Handyman"];
export const loanTypes = ["Hard money", "Private money", "Bank loan", "Line of credit", "DSCR loan"];

/** The same math as the Expenses tab, so the two always agree. */
export const billTotals = ({ cents, payments, refunds }: SubBill) => billMath({ cents, payments: payments as Payment[], refunds: refunds as Refund[] });

export interface SubTotals {
  paidInYear: number;
  paidEver: number;
  stillOwe: number;
}

const inYear = (year: string) => (row: { date: string }) => row.date.startsWith(year);

/** Money that moved in one year: payments, less the returns that came back. */
export const paidIn = ({ payments, refunds }: SubBill, year: string): number =>
  payments.filter(inYear(year)).reduce((sum, { cents }) => sum + cents, 0) - refunds.filter((refund) => refund.received && inYear(year)(refund)).reduce((sum, { cents }) => sum + cents, 0);

export function subTotals({ bills }: Pick<Sub, "bills">, year: string): SubTotals {
  const each = bills.map(billTotals);
  return {
    paidInYear: bills.reduce((sum, bill) => sum + paidIn(bill, year), 0),
    paidEver: each.reduce((sum, { paid }) => sum + paid, 0),
    stillOwe: each.reduce((sum, { stillOwe }) => sum + stillOwe, 0),
  };
}

/** Someone who was paid has to give a W-9 for the taxes. */
export const needsW9 = (sub: Sub): boolean => !sub.w9 && sub.bills.some(({ payments }) => payments.length > 0);

/** Every year with a payment, and always this one, the newest first. */
export const yearsOf = (subs: Sub[], thisYear: string): string[] =>
  [...new Set([thisYear, ...subs.flatMap(({ bills }) => bills.flatMap(({ payments, refunds }) => [...payments, ...refunds].map(({ date }) => date.slice(0, 4))))])].sort().reverse();

const plain = (text: string) => text.toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "");
const digits = (text: string) => text.replace(/\D/g, "");

export function findContacts<Each extends Contact>(list: Each[], search: string, trade: string): Each[] {
  const words = plain(search).split(/\s+/).filter(Boolean);
  return list.filter((contact) => {
    if (trade && contact.trade !== trade) return false;
    const text = plain([contact.name, contact.business, contact.trade, contact.phone, contact.email, contact.note].join(" "));
    // A phone number is found however it is typed.
    return words.every((word) => text.includes(word) || (digits(word).length >= 3 && digits(contact.phone).includes(digits(word))));
  });
}

/** What a phone dials. Keeps a plus at the start. */
export const dialed = (phone: string) => phone.trim().replace(/(?!^\+)[^0-9]/g, "");

/** Social Security and tax ID numbers have these shapes. They do not belong on the site. */
export const looksLikeTaxId = (text: string) => /(^|\D)(\d{3}-\d{2}-\d{4}|\d{2}-\d{7})(\D|$)/.test(text);
export const NO_TAX_ID = "Do not type a Social Security or tax ID number here. Keep the W-9 itself somewhere safe, not on this site.";
