import { calcFlip, sizeLoans, type FlipInput, type LoanInput } from "./flip";
import { positive } from "./number";

export interface OutOfPocketInput {
  arv: number;
  purchasePrice: number;
  rehabCost: number;
  months: number;

  purchasePct: number;
  rehabPct: number;
  maxLoanPct: number;
  pointsPct: number;
  /** Lender closing/origination fee as a percent of the loan. */
  closingPct: number;
  annualRate: number;
  interestOn: "full" | "drawn";
  rehabMonths: number;
  draws: number;
  feePerDraw: number;

  taxesPerYear: number;
  insurancePerYear: number;
  utilitiesPerMonth: number;
  hoaPerMonth: number;
}

export interface OutOfPocketResult {
  loan: number;
  purchaseLoan: number;
  rehabLoan: number;
  downPayment: number;
  rehabGap: number;
  points: number;
  closingCosts: number;

  atClosing: number;

  interest: number;
  drawFees: number;
  holdingCosts: number;
  afterClosing: number;

  outOfPocket: number;
  /** First draw the borrower fronts before the lender reimburses — not counted in total. */
  cashToFrontFirstDraw: number | null;
  arvCapApplied: boolean;
  /** Human-readable note when the ARV cap limits the loan. */
  arvCapNote: string | null;
}

function fmt(n: number): string {
  return n.toLocaleString("en-US", { maximumFractionDigits: 0 });
}

export function calcOutOfPocket(input: OutOfPocketInput): OutOfPocketResult {
  const draws = Math.max(0, Math.floor(positive(input.draws)));
  const effectiveDraws = draws > 0 ? draws : (input.interestOn === "drawn" ? 3 : 0);

  const loanTerms: LoanInput = {
    size: { basis: "purchaseAndRehab", purchasePct: input.purchasePct, rehabPct: input.rehabPct },
    maxPctOfArv: input.maxLoanPct,
    annualRate: input.annualRate,
    pointsPct: input.pointsPct,
    interestOn: input.interestOn,
    draws: effectiveDraws,
    feePerDraw: input.feePerDraw,
    otherCosts: 0,
  };

  const flipBase: FlipInput = {
    arv: input.arv,
    purchasePrice: input.purchasePrice,
    rehabCost: input.rehabCost,
    months: input.months,
    rehabMonths: input.rehabMonths,
    loans: [loanTerms],
    taxesPerYear: input.taxesPerYear,
    insurancePerYear: input.insurancePerYear,
    hoaPerMonth: input.hoaPerMonth,
    utilitiesPerMonth: input.utilitiesPerMonth,
    otherPerMonth: 0,
    titleFixed: 0,
    titlePct: 0,
    titleBase: "purchasePrice",
    escrow: 0,
    recording: 0,
    otherBuying: 0,
    agentPct: 0,
    concessionPct: 0,
    transferPct: 0,
    staging: 0,
    marketing: 0,
    warranty: 0,
    otherSelling: 0,
  };

  // Size the loan to find the total amount, then apply the closing-cost percent.
  const sized = sizeLoans(flipBase);
  const loan = sized[0].purchaseLoan + sized[0].rehabLoan;
  flipBase.loans[0].otherCosts = loan * positive(input.closingPct);

  const result = calcFlip(flipBase);
  const arvCapApplied = result.loans[0].limitedBy === "arvCap";
  const maxLoanPct = Math.round(positive(input.maxLoanPct) * 100);

  return {
    loan: result.loan,
    purchaseLoan: result.purchaseLoan,
    rehabLoan: result.rehabLoan,
    downPayment: Math.max(0, result.downPayment),
    rehabGap: Math.max(0, result.rehabNotCovered),
    points: result.points,
    closingCosts: result.otherLoanCosts,
    atClosing: result.cashAtClosing,
    interest: result.interest,
    drawFees: result.drawFees,
    holdingCosts: result.holding,
    afterClosing: result.cashDuringJob,
    outOfPocket: Math.max(0, result.cashNeeded),
    cashToFrontFirstDraw: result.cashToFrontFirstDraw,
    arvCapApplied,
    arvCapNote: arvCapApplied
      ? `The lender's limit is ${maxLoanPct} percent of ARV, so you cover $${fmt(Math.max(0, result.rehabNotCovered))} of the rehab.`
      : null,
  };
}
