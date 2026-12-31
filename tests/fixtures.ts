import { emptyFlip, emptyLoan, type FlipInput } from "@/lib/calc";
import type { Deal } from "@/lib/deal";
import { newDeal } from "@/lib/saved-deal";

/** The sample house in the partners' spreadsheet, the way it is typed into the site. Same house as Test A. */
export const spreadsheetHouse: Deal = {
  ...newDeal(),
  addCushion: null,
  loanLength: null,
  insuranceAtClosing: null,
  defaults: [],
  arv: 675_000,
  purchasePrice: 330_000,
  rehabCost: 210_000,
  months: 6,
  taxesPerYear: 15_000,
  insurancePerYear: 1_500,
  gasPerMonth: 100,
  waterPerMonth: 100,
  loanBasis: "purchasePlusRehab",
  loanPct: 0.9,
  maxPctOfArv: null,
  pointsPct: 0.015,
  annualRate: 0.13,
  draws: null,
  feePerDraw: null,
  titleFixed: 500,
  titlePct: 0.025,
  titleBase: "purchasePrice",
  agentPct: 0.05,
  concessionPct: null,
  targetReturn: 0.15,
};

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
