/** Whole dollars, with a minus sign in front of the dollar sign: "$44,170" or "-$19,955". */
export function formatMoney(value: number): string {
  const whole = Math.round(value);
  return `${whole < 0 ? "-" : ""}$${Math.abs(whole).toLocaleString("en-US")}`;
}

/** A decimal as a percent: 0.0700 becomes "7.0%". */
export function formatPercent(value: number, digits = 1): string {
  const scaled = Number((value * 100).toFixed(digits));
  return `${(Object.is(scaled, -0) ? 0 : scaled).toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })}%`;
}

/** A percent as someone would say it: 0.15 becomes "15%", 0.015 becomes "1.5%". */
export function formatRate(value: number): string {
  return `${plainNumber(value * 100, 3)}%`;
}

export function plainNumber(value: number, digits = 2): string {
  return Number(value.toFixed(digits)).toLocaleString("en-US", { maximumFractionDigits: digits });
}

export function plural(count: number, one: string, many = `${one}s`): string {
  return `${plainNumber(count)} ${count === 1 ? one : many}`;
}

/** Reads "YYYY-MM-DD" as a day on the user's own calendar. Null when it is not a real date. */
export function parseDay(text: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!match) return null;
  const [year, month, day] = match.slice(1).map(Number);
  const date = new Date(year, month - 1, day);
  return date.getMonth() === month - 1 && date.getDate() === day ? date : null;
}

/** A day as "YYYY-MM-DD", the way date fields hold it. */
export function dayText(date: Date): string {
  const two = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

export function formatDay(date: Date): string {
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

/** Adds months to a date. Part months count as days. Jan 31 plus one month is the last day of February. */
export function addMonths(date: Date, months: number): Date {
  const whole = Math.floor(months);
  const lastDay = new Date(date.getFullYear(), date.getMonth() + whole + 1, 0).getDate();
  const result = new Date(date.getFullYear(), date.getMonth() + whole, Math.min(date.getDate(), lastDay));
  result.setDate(result.getDate() + Math.round((months - whole) * 30.4));
  return result;
}

export type ParsedNumber = { ok: true; value: number | null } | { ok: false };

const UNITS: Record<string, number> = { "": 1, k: 1_000, m: 1_000_000 };

/**
 * Reads what people really type or paste: "$250,000", "250k", "1.2m", "13 %", "(5,000)".
 * Blank is a valid answer and comes back as null.
 */
export function parseNumber(text: string): ParsedNumber {
  let clean = text.replace(/[\s\u00a0$%]/g, "").replace(/[\u2212\u2013\u2014]/g, "-").toLowerCase();
  if (clean === "") return { ok: true, value: null };

  const inBrackets = /^\((.*)\)$/.exec(clean);
  if (inBrackets) clean = `-${inBrackets[1]}`;

  // "1,5" is a decimal comma. "250,000" is thousands.
  if (/^-?\d+,\d{1,2}$/.test(clean)) clean = clean.replace(",", ".");
  clean = clean.replace(/,/g, "");

  const match = /^([+-]?(?:\d+\.?\d*|\.\d+))([km]?)$/.exec(clean);
  if (!match) return { ok: false };
  const value = Number(match[1]) * UNITS[match[2]];
  return Number.isFinite(value) ? { ok: true, value: value === 0 ? 0 : value } : { ok: false };
}
