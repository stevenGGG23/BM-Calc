import { calcFlip, type FlipInput } from "./flip";
import { positive } from "./number";

/** What makes a deal worth doing: a return on total cost, or a dollar profit. */
export type Target = { kind: "returnOnCost"; value: number } | { kind: "profit"; value: number };

/**
 * The highest price that still meets the target, or null when no price does.
 *
 * The loan and its costs change with the price, so this repeats the full calculation, halving the
 * range between zero and the ARV each time.
 */
export function calcMaxOffer(input: FlipInput, target: Target): number | null {
  const arv = positive(input.arv);
  if (arv === 0) return null;

  const goal = positive(target.value);
  const meetsTarget = (purchasePrice: number) => {
    const { profit, totalCost } = calcFlip({ ...input, purchasePrice });
    return profit >= (target.kind === "returnOnCost" ? goal * totalCost : goal);
  };

  if (!meetsTarget(0)) return null;
  if (meetsTarget(arv)) return arv;

  let low = 0;
  let high = arv;
  for (let round = 0; round < 60; round++) {
    const middle = (low + high) / 2;
    if (meetsTarget(middle)) low = middle;
    else high = middle;
  }
  return low;
}

/** The common quick check: 70 percent of the after repair value, less repairs. Can be below zero. */
export function seventyPercentRule(arv: number, rehabCost: number): number {
  return positive(arv) * 0.7 - positive(rehabCost);
}
