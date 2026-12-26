/** Money for the expense tracker: whole cents only, so nothing is ever off by a fraction. */
export const MOST_CENTS = 100_000_000_000;

/** Reads what someone typed, such as "$1,234.5", as cents. Null when it is not an amount of money. */
export function toCents(typed: string): number | null {
  const found = /^\$?(\d*)(?:\.(\d{0,2}))?$/.exec(typed.replace(/[\s,]/g, ""));
  if (!found || (!found[1] && !found[2])) return null;
  const cents = parseInt(found[1] || "0", 10) * 100 + parseInt((found[2] ?? "").padEnd(2, "0"), 10);
  return cents <= MOST_CENTS ? cents : null;
}

/** For a text box: 123400 is "1,234" and 123450 is "1,234.50". */
export function centsText(cents: number): string {
  const [whole, rest] = [Math.trunc(Math.abs(cents) / 100), Math.abs(cents) % 100];
  return `${cents < 0 ? "-" : ""}${whole.toLocaleString("en-US")}${rest ? `.${String(rest).padStart(2, "0")}` : ""}`;
}

/** For everywhere else: $1,234 or $1,234.50, and -$20. */
export const money = (cents: number): string => (cents < 0 ? `-$${centsText(-cents)}` : `$${centsText(cents)}`);

/** For columns of amounts, where the cents have to line up: $1,234.00. */
export const moneyCents = (cents: number): string => {
  const [whole, rest = "00"] = money(cents).split(".");
  return `${whole}.${rest}`;
};

/** Whole percents of an amount, rounded to the nearest cent. */
export function percentOf(cents: number, percent: number): number {
  const hundredths = cents * percent;
  const rest = hundredths % 100;
  return (hundredths - rest) / 100 + (rest >= 50 ? 1 : 0);
}
