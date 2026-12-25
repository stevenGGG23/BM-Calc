import { emptyFlip, emptyLoan, type FlipInput } from "@/lib/calc";

/** Test A: the spreadsheet deal. */
export const dealA: FlipInput = {
  ...emptyFlip,
  arv: 675_000,
  purchasePrice: 330_000,
  rehabCost: 210_000,
  months: 6,
  taxesPerYear: 15_000,
  insurancePerYear: 1_500,
  utilitiesPerMonth: 200,
  titleFixed: 500,
  titlePct: 0.025,
  titleBase: "purchasePrice",
  agentPct: 0.05,
  loans: [
    { ...emptyLoan, size: { basis: "purchasePlusRehab", pct: 0.9 }, annualRate: 0.13, pointsPct: 0.015 },
  ],
};

/** Test B: price plus rehab, capped by value, with draws. */
export const dealB: FlipInput = {
  ...emptyFlip,
  arv: 526_000,
  purchasePrice: 241_000,
  rehabCost: 100_000,
  months: 3,
  taxesPerYear: 1_500,
  insurancePerYear: 2_100,
  titlePct: 0.02,
  titleBase: "loanAmount",
  agentPct: 0.04,
  concessionPct: 0.02,
  loans: [
    {
      ...emptyLoan,
      size: { basis: "purchaseAndRehab", purchasePct: 0.9, rehabPct: 1 },
      maxPctOfArv: 0.65,
      annualRate: 0.13,
      pointsPct: 0.02,
      draws: 3,
      feePerDraw: 200,
    },
  ],
};
