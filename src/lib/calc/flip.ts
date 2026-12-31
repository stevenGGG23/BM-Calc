import { divide, positive } from "./number";

/**
 * How a loan is sized. Every percent in this folder is a decimal: 0.9 means 90 percent.
 *
 * - purchaseAndRehab: one percent of the price and another of the rehab
 * - purchasePlusRehab: one percent of both
 * - arv: percent of the after repair value. Pays for rehab first, then the house
 * - purchasePrice: percent of the price only
 * - amount: a set dollar amount. Pays for the house first, then rehab
 */
export type LoanSize =
  | { basis: "purchaseAndRehab"; purchasePct: number; rehabPct: number }
  | { basis: "purchasePlusRehab"; pct: number }
  | { basis: "arv"; pct: number }
  | { basis: "purchasePrice"; pct: number }
  | { basis: "amount"; amount: number }
  | { basis: "approved"; approvedPurchase: number; approvedRehab: number };

export interface LoanInput {
  size: LoanSize;
  /** The most the lender will lend, as a percent of ARV. Null means no cap. */
  maxPctOfArv: number | null;
  annualRate: number;
  pointsPct: number;
  /** "full" charges interest on the whole loan. "drawn" charges it only on money already paid out. */
  interestOn: "full" | "drawn";
  /** How many equal payments the rehab money comes in. */
  draws: number;
  feePerDraw: number;
  otherCosts: number;
}

export interface FlipInput {
  arv: number;
  purchasePrice: number;
  /** Total repair cost, with any cushion already added. */
  rehabCost: number;
  months: number;
  /** How long the repairs take. Used for draws and for the month by month cash. */
  rehabMonths: number;
  loans: LoanInput[];
  /** Loan length in months. Null = no enforcement. */
  loanLength: number | null;
  /** Extension fee as percent of the loan per extra month past loanLength, spread over loanLength months. */
  extensionFeePct: number;
  /** >0 = first min(6, months) months of insurance are paid at closing instead of month-by-month. */
  insuranceAtClosing: number;

  taxesPerYear: number;
  insurancePerYear: number;
  hoaPerMonth: number;
  utilitiesPerMonth: number;
  otherPerMonth: number;

  titleFixed: number;
  titlePct: number;
  titleBase: "purchasePrice" | "loanAmount";
  escrow: number;
  recording: number;
  otherBuying: number;

  agentPct: number;
  concessionPct: number;
  transferPct: number;
  staging: number;
  marketing: number;
  warranty: number;
  otherSelling: number;
}

/** The two parts of a loan, once the lender has agreed to them. */
export interface AgreedLoan {
  purchaseLoan: number;
  rehabLoan: number;
}

export interface LoanResult extends AgreedLoan {
  loan: number;
  points: number;
  interest: number;
  drawFees: number;
  otherCosts: number;
  /** Why the loan is smaller than its percents allow: the ARV cap, or there is nothing left to pay for. */
  limitedBy: "arvCap" | "cost" | null;
}

export interface FlipResult {
  arv: number;
  purchasePrice: number;
  rehab: number;
  months: number;

  loans: LoanResult[];
  purchaseLoan: number;
  rehabLoan: number;
  loan: number;
  points: number;
  interest: number;
  drawFees: number;
  otherLoanCosts: number;
  extensionFee: number;
  /** Points, interest, draw fees and other lender costs together. */
  loanCosts: number;
  /** Insurance prepaid at closing: insurancePerYear/12 × min(6, months) when insuranceAtClosing is on. */
  insuranceAtClosing: number;

  holdingPerMonth: number;
  holding: number;
  buying: number;
  /** Selling costs that rise and fall with the sale price, as a percent of it. */
  sellingPct: number;
  /** Paid before the sale: staging and marketing. */
  preSale: number;
  selling: number;

  totalCost: number;
  profit: number;
  returnOnCost: number | null;
  breakEvenSalePrice: number | null;

  downPayment: number;
  rehabNotCovered: number;
  cashAtClosing: number;
  cashDuringJob: number;
  cashNeeded: number;
  /** Rehab money to pay up front before the lender's first draw. It comes back, so it is not a cost. */
  cashToFrontFirstDraw: number | null;
}

export const emptyLoan: LoanInput = {
  size: { basis: "purchaseAndRehab", purchasePct: 0, rehabPct: 0 },
  maxPctOfArv: null,
  annualRate: 0,
  pointsPct: 0,
  interestOn: "full",
  draws: 0,
  feePerDraw: 0,
  otherCosts: 0,
};

export const emptyFlip: FlipInput = {
  arv: 0,
  purchasePrice: 0,
  rehabCost: 0,
  months: 0,
  rehabMonths: 0,
  loans: [],
  loanLength: null,
  extensionFeePct: 0,
  insuranceAtClosing: 0,
  taxesPerYear: 0,
  insurancePerYear: 0,
  hoaPerMonth: 0,
  utilitiesPerMonth: 0,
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

/** What a loan's percents or amount come to, before the ARV cap. */
function requestedLoan(size: LoanSize, price: number, rehab: number, arv: number): AgreedLoan {
  switch (size.basis) {
    case "purchaseAndRehab":
      return { purchaseLoan: price * positive(size.purchasePct), rehabLoan: rehab * positive(size.rehabPct) };
    case "purchasePlusRehab":
      return { purchaseLoan: price * positive(size.pct), rehabLoan: rehab * positive(size.pct) };
    case "purchasePrice":
      return { purchaseLoan: price * positive(size.pct), rehabLoan: 0 };
    case "arv": {
      const total = arv * positive(size.pct);
      const rehabLoan = Math.min(total, rehab);
      return { purchaseLoan: total - rehabLoan, rehabLoan };
    }
    case "amount": {
      const total = positive(size.amount);
      const purchaseLoan = Math.min(total, price);
      return { purchaseLoan, rehabLoan: total - purchaseLoan };
    }
    case "approved":
      return {
        purchaseLoan: Math.min(positive(size.approvedPurchase), price),
        rehabLoan: Math.min(positive(size.approvedRehab), rehab),
      };
  }
}

/**
 * Turns each loan's terms into dollars. The purchase loan and rehab loan stay separate, because the
 * rehab money does not arrive at closing. When the ARV cap applies, the purchase loan is filled first
 * up to its own uncapped limit, and rehab gets whatever is left under the cap.
 */
export function sizeLoans(input: FlipInput): (AgreedLoan & Pick<LoanResult, "limitedBy">)[] {
  const arv = positive(input.arv);
  let priceLeft = positive(input.purchasePrice);
  let rehabLeft = positive(input.rehabCost);

  return input.loans.map((terms) => {
    let { purchaseLoan, rehabLoan } = requestedLoan(
      terms.size,
      positive(input.purchasePrice),
      positive(input.rehabCost),
      arv,
    );
    let limitedBy: LoanResult["limitedBy"] = null;

    if (terms.maxPctOfArv !== null && terms.maxPctOfArv !== undefined && terms.size.basis !== "approved") {
      const maxLoan = arv * positive(terms.maxPctOfArv);
      if (purchaseLoan + rehabLoan > maxLoan) {
        // Fill purchase first up to its uncapped limit; rehab gets what remains under the cap.
        purchaseLoan = Math.min(purchaseLoan, maxLoan);
        rehabLoan = Math.min(rehabLoan, Math.max(0, maxLoan - purchaseLoan));
        limitedBy = "arvCap";
      }
    }

    // A loan can only pay for what is still unpaid, so the down payment never goes below zero.
    if (purchaseLoan > priceLeft || rehabLoan > rehabLeft) {
      const wanted = purchaseLoan + rehabLoan;
      purchaseLoan = Math.min(purchaseLoan, priceLeft);
      rehabLoan = Math.min(rehabLoan, rehabLeft);
      // Unless its terms tie the money to one part, what cannot be used on the rehab goes to the house, and the reverse.
      if (terms.size.basis !== "purchaseAndRehab" && terms.size.basis !== "purchasePrice") {
        const spare = wanted - purchaseLoan - rehabLoan;
        const toHouse = Math.min(spare, priceLeft - purchaseLoan);
        purchaseLoan += toHouse;
        rehabLoan += Math.min(spare - toHouse, rehabLeft - rehabLoan);
      }
      if (wanted - purchaseLoan - rehabLoan > 0.005) limitedBy = "cost";
    }
    priceLeft -= purchaseLoan;
    rehabLeft -= rehabLoan;

    return { purchaseLoan, rehabLoan, limitedBy };
  });
}

function loanInterest(terms: LoanInput, agreed: AgreedLoan, months: number, rehabMonths: number): number {
  const perMonth = positive(terms.annualRate) / 12;
  const draws = Math.floor(positive(terms.draws));
  const full = (agreed.purchaseLoan + agreed.rehabLoan) * perMonth * months;
  if (terms.interestOn === "full" || draws < 1) return full;

  // Draw k of n arrives at rehabMonths * k / n. Added up, the rehab money is on loan for this long on average.
  const averageMonths = months - (Math.min(rehabMonths, months) * (draws + 1)) / (2 * draws);
  return perMonth * (agreed.purchaseLoan * months + agreed.rehabLoan * averageMonths);
}

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

/**
 * The full flip calculation.
 *
 * Pass `agreed` to hold the loan amounts still while other numbers change, as the what-if tests do.
 */
export function calcFlip(input: FlipInput, agreed?: AgreedLoan[]): FlipResult {
  const arv = positive(input.arv);
  const purchasePrice = positive(input.purchasePrice);
  const rehab = positive(input.rehabCost);
  const months = positive(input.months);
  const rehabMonths = positive(input.rehabMonths);

  const sized = sizeLoans(input);
  const loans: LoanResult[] = input.loans.map((terms, i) => {
    const { limitedBy } = sized[i];
    const { purchaseLoan, rehabLoan } = agreed?.[i] ?? sized[i];
    const loan = purchaseLoan + rehabLoan;
    return {
      purchaseLoan,
      rehabLoan,
      loan,
      limitedBy,
      points: loan * positive(terms.pointsPct),
      interest: loanInterest(terms, { purchaseLoan, rehabLoan }, months, rehabMonths),
      drawFees: rehabLoan > 0 ? Math.floor(positive(terms.draws)) * positive(terms.feePerDraw) : 0,
      otherCosts: positive(terms.otherCosts),
    };
  });

  const purchaseLoan = sum(loans.map((l) => l.purchaseLoan));
  const rehabLoan = sum(loans.map((l) => l.rehabLoan));
  const loan = purchaseLoan + rehabLoan;
  const points = sum(loans.map((l) => l.points));
  const interest = sum(loans.map((l) => l.interest));
  const drawFees = sum(loans.map((l) => l.drawFees));
  const otherLoanCosts = sum(loans.map((l) => l.otherCosts));
  const extensionFee =
    input.loanLength !== null && input.loanLength > 0 && months > input.loanLength
      ? (loan * positive(input.extensionFeePct) / input.loanLength) * (months - input.loanLength)
      : 0;
  const loanCosts = points + interest + drawFees + otherLoanCosts + extensionFee;

  const holdingPerMonth =
    positive(input.taxesPerYear) / 12 +
    positive(input.insurancePerYear) / 12 +
    positive(input.hoaPerMonth) +
    positive(input.utilitiesPerMonth) +
    positive(input.otherPerMonth);
  const holding = months * holdingPerMonth;

  const titleBase = input.titleBase === "loanAmount" ? loan : purchasePrice;
  const buying =
    positive(input.titleFixed) +
    positive(input.titlePct) * titleBase +
    positive(input.escrow) +
    positive(input.recording) +
    positive(input.otherBuying);

  const sellingPct = positive(input.agentPct) + positive(input.concessionPct) + positive(input.transferPct);
  const preSale = positive(input.staging) + positive(input.marketing);
  const selling = arv * sellingPct + preSale + positive(input.warranty) + positive(input.otherSelling);

  const totalCost = purchasePrice + rehab + loanCosts + holding + buying + selling;
  const profit = arv - totalCost;

  const downPayment = purchasePrice - purchaseLoan;
  const rehabNotCovered = rehab - rehabLoan;
  const insuranceAtClosing =
    positive(input.insuranceAtClosing) > 0
      ? (positive(input.insurancePerYear) / 12) * Math.min(6, months)
      : 0;
  const cashAtClosing = downPayment + points + otherLoanCosts + buying + insuranceAtClosing;
  const cashDuringJob = rehabNotCovered + interest + drawFees + holding - insuranceAtClosing + preSale + extensionFee;

  const firstDraws = input.loans.map((terms, i) => {
    const draws = Math.floor(positive(terms.draws));
    return draws > 0 ? loans[i].rehabLoan / draws : 0;
  });

  const priceGap = sellingPct < 1 ? divide(profit, 1 - sellingPct) : null;

  return {
    arv,
    purchasePrice,
    rehab,
    months,
    loans,
    purchaseLoan,
    rehabLoan,
    loan,
    points,
    interest,
    drawFees,
    otherLoanCosts,
    extensionFee,
    loanCosts,
    insuranceAtClosing,
    holdingPerMonth,
    holding,
    buying,
    sellingPct,
    preSale,
    selling,
    totalCost,
    profit,
    returnOnCost: divide(profit, totalCost),
    breakEvenSalePrice: priceGap === null ? null : arv - priceGap,
    downPayment,
    rehabNotCovered,
    cashAtClosing,
    cashDuringJob,
    cashNeeded: cashAtClosing + cashDuringJob,
    cashToFrontFirstDraw: sum(firstDraws) || null,
  };
}

/** The same loans, as fixed dollar amounts. */
export function agreedLoans(result: FlipResult): AgreedLoan[] {
  return result.loans.map(({ purchaseLoan, rehabLoan }) => ({ purchaseLoan, rehabLoan }));
}
