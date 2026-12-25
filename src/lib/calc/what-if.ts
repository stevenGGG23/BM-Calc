import { agreedLoans, calcFlip, type FlipInput, type FlipResult } from "./flip";
import { positive } from "./number";

export interface WhatIfChange {
  salePriceDropPct: number;
  rehabOverrunPct: number;
  extraMonths: number;
}

export const defaultWhatIf: WhatIfChange = { salePriceDropPct: 0.1, rehabOverrunPct: 0.2, extraMonths: 3 };

export interface WhatIfResult {
  plan: FlipResult;
  salePriceLower: FlipResult;
  rehabHigher: FlipResult;
  monthsLonger: FlipResult;
  allThree: FlipResult;
}

/** Runs the deal with changed numbers while the loan stays as agreed. Changes are decimals and can be negative. */
export function simulate(
  input: FlipInput,
  change: { salePrice?: number; rehab?: number; months?: number },
): FlipResult {
  const finite = (value: number | undefined) => (Number.isFinite(value) ? (value as number) : 0);
  return calcFlip(
    {
      ...input,
      arv: positive(input.arv) * Math.max(0, 1 + finite(change.salePrice)),
      rehabCost: positive(input.rehabCost) * Math.max(0, 1 + finite(change.rehab)),
      months: Math.max(0, positive(input.months) + finite(change.months)),
    },
    agreedLoans(calcFlip(input)),
  );
}

export function calcWhatIf(input: FlipInput, change: WhatIfChange = defaultWhatIf): WhatIfResult {
  const salePrice = -Math.min(1, positive(change.salePriceDropPct));
  const rehab = positive(change.rehabOverrunPct);
  const months = positive(change.extraMonths);
  return {
    plan: calcFlip(input),
    salePriceLower: simulate(input, { salePrice }),
    rehabHigher: simulate(input, { rehab }),
    monthsLonger: simulate(input, { months }),
    allThree: simulate(input, { salePrice, rehab, months }),
  };
}
