import type { Deal } from "@/lib/deal";

/**
 * What a blank calculator starts with. The rates are the ones in the partners' own calculators, and each
 * one says "Default" on screen until it is changed. Dollar amounts start empty, because they differ from
 * house to house.
 */
export const startingRates = {
  months: 6,
  cushionPct: 0.1,
  loanBasis: "purchaseAndRehab",
  purchaseLoanPct: 0.9,
  rehabLoanPct: 1,
  loanPct: 0.9,
  maxPctOfArv: 0.65,
  pointsPct: 0.02,
  annualRate: 0.13,
  draws: 3,
  feePerDraw: 200,
  agentPct: 0.05,
  concessionPct: 0.02,
  targetReturn: 0.15,
} satisfies Partial<Deal>;

/** The sample house in the partners' spreadsheet. "Try an example" fills it in. */
export const example = {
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
  agentPct: 0.05,
  concessionPct: null,
  targetReturn: 0.15,
} satisfies Partial<Deal>;
