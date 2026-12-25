/** The largest value any input can hold. Keeps every sum far away from Infinity. */
const LIMIT = 1e12;

/** Blank, negative and non-number inputs count as zero. */
export function positive(value: number | null | undefined): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return 0;
  return Math.min(value, LIMIT);
}

/** Division that reports "no answer" as null, never as Infinity or NaN. */
export function divide(top: number, bottom: number): number | null {
  if (bottom === 0) return null;
  const result = top / bottom;
  return Number.isFinite(result) ? result : null;
}
