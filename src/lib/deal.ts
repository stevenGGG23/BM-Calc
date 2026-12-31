import { rehabCategories } from "@/config/rehab-items";
import {
  calcFlip,
  calcMaxOffer,
  calcWhatIf,
  positive,
  type FlipInput,
  type FlipResult,
  type LoanInput,
  type LoanSize,
  type Target,
  type WhatIfResult,
} from "./calc";
import { addMonths, formatMoney, formatRate, parseDay } from "./format";
import { rateFlip, type Rating } from "./rating";

/** A number field. Null means it was left blank. Percents are decimals. */
export type Num = number | null;

export type CheckStatus = "" | "good" | "problem";

export const loanBases = ["purchaseAndRehab", "purchasePlusRehab", "arv", "purchasePrice", "amount", "approved", "none"] as const;
export type LoanBasis = (typeof loanBases)[number];

/** Everything typed in. All three calculators share it, so a number only has to be entered once. */
export interface Deal {
  address: string;
  beds: Num;
  baths: Num;
  sqft: Num;
  units: Num;
  occupied: "" | "Yes" | "No";
  evaluator: string;
  closingDate: string;
  exitPlan: string;
  notes: string;

  arv: Num;
  asIsValue: Num;
  purchasePrice: Num;
  months: Num;

  /** The last place the rehab was entered: one total, or the list on the Rehab estimator. */
  rehabFrom: "total" | "list";
  rehabCost: Num;
  rehabItems: Record<string, Num>;
  cushionPct: Num;
  /** True (1) = add cushion to a typed total. Null = old save, treat as off. */
  addCushion: Num;

  taxesPerYear: Num;
  insurancePerYear: Num;
  hoaPerMonth: Num;
  gasPerMonth: Num;
  waterPerMonth: Num;
  electricPerMonth: Num;
  otherUtilitiesPerMonth: Num;
  otherPerMonth: Num;

  loanBasis: LoanBasis;
  purchaseLoanPct: Num;
  rehabLoanPct: Num;
  loanPct: Num;
  loanAmount: Num;
  maxPctOfArv: Num;
  pointsPct: Num;
  annualRate: Num;
  interestOn: "full" | "drawn";
  draws: Num;
  feePerDraw: Num;
  rehabMonths: Num;
  secondPct: Num;
  secondPointsPct: Num;
  secondRate: Num;
  thirdPct: Num;
  thirdPointsPct: Num;
  thirdRate: Num;
  lenderFees: Num;
  /** "What the lender approved" loan inputs. */
  approvedPurchaseLoan: Num;
  approvedRehabLoan: Num;
  /** Loan length in months. Null = no enforcement or warning. */
  loanLength: Num;
  /** Extension fee as a percent of the loan per extra month past loanLength, spread over loanLength months. Null/0 = no fee. */
  extensionFeePct: Num;
  /** >0 = first min(6, months) months of insurance are prepaid at closing. Null = old save (off). */
  insuranceAtClosing: Num;

  titleFixed: Num;
  titlePct: Num;
  titleBase: FlipInput["titleBase"];
  escrow: Num;
  recording: Num;
  otherBuying: Num;

  agentPct: Num;
  concessionPct: Num;
  transferPct: Num;
  staging: Num;
  marketing: Num;
  warranty: Num;
  sellingEscrow: Num;
  sellingRecording: Num;
  otherSelling: Num;
  /** Before-you-offer checklist. "" = not checked, "good" = good, "problem" = problem. */
  checkFloodZone: CheckStatus;
  checkHistoric: CheckStatus;
  checkRoad: CheckStatus;
  checkStructure: CheckStatus;
  checkSqft: CheckStatus;
  checkComps: CheckStatus;
  checkWalked: CheckStatus;
  checkLender: CheckStatus;

  targetKind: Target["kind"];
  targetReturn: Num;
  targetProfit: Num;

  /** Fields still holding a rate we filled in. */
  defaults: string[];
}

/** The names of the number fields. */
export type NumberKey = { [Key in keyof Deal]: Deal[Key] extends Num ? Key : never }[keyof Deal];

const n = (value: Num) => value ?? 0;
const sum = (values: Num[]) => values.reduce<number>((total, value) => total + positive(value), 0);

export interface RehabTotals {
  categories: { id: string; label: string; total: number; items: { label: string; cost: number }[] }[];
  beforeCushion: number;
  cushion: number;
  total: number;
}

/** What the list on the Rehab estimator adds up to, whether or not it is the number in use. */
export function rehabList(deal: Pick<Deal, "rehabItems" | "cushionPct">): RehabTotals {
  const categories = rehabCategories.map(({ id, label, items }) => {
    const costs = Object.entries(items).map(([item, name]) => ({ label: name, cost: positive(deal.rehabItems[item]) }));
    return { id, label, items: costs, total: costs.reduce((total, { cost }) => total + cost, 0) };
  });
  const beforeCushion = categories.reduce((total, category) => total + category.total, 0);
  const cushion = beforeCushion * positive(deal.cushionPct);
  return { categories, beforeCushion, cushion, total: beforeCushion + cushion };
}

/** The rehab cost every calculation uses. */
export function rehabTotal(deal: Deal): number {
  if (deal.rehabFrom === "list") return rehabList(deal).total;
  const base = positive(deal.rehabCost);
  return positive(deal.addCushion) > 0 ? base * (1 + positive(deal.cushionPct)) : base;
}

function loanInputs(deal: Deal): LoanInput[] {
  const { loanBasis } = deal;
  if (loanBasis === "none") return [];

  const size: LoanSize =
    loanBasis === "purchaseAndRehab"
      ? { basis: loanBasis, purchasePct: n(deal.purchaseLoanPct), rehabPct: n(deal.rehabLoanPct) }
      : loanBasis === "amount"
        ? { basis: loanBasis, amount: n(deal.loanAmount) }
        : loanBasis === "approved"
          ? { basis: "approved", approvedPurchase: n(deal.approvedPurchaseLoan), approvedRehab: n(deal.approvedRehabLoan) }
          : { basis: loanBasis, pct: n(deal.loanPct) };
  const first: LoanInput = {
    size,
    maxPctOfArv: deal.maxPctOfArv,
    annualRate: n(deal.annualRate),
    pointsPct: n(deal.pointsPct),
    interestOn: deal.interestOn,
    draws: n(deal.draws),
    feePerDraw: n(deal.feePerDraw),
    otherCosts: n(deal.lenderFees),
  };

  // As in the spreadsheet, the other loans are a percent of the same thing the first one is based on.
  const basis = extraLoanBasis(loanBasis);
  const extra = (pct: Num, pointsPct: Num, annualRate: Num): LoanInput[] =>
    positive(pct) === 0
      ? []
      : [
          {
            size: { basis, pct: n(pct) },
            maxPctOfArv: null,
            annualRate: n(annualRate),
            pointsPct: n(pointsPct),
            interestOn: "full",
            draws: 0,
            feePerDraw: 0,
            otherCosts: 0,
          },
        ];
  return [
    first,
    ...extra(deal.secondPct, deal.secondPointsPct, deal.secondRate),
    ...extra(deal.thirdPct, deal.thirdPointsPct, deal.thirdRate),
  ];
}

export function extraLoanBasis(basis: LoanBasis): "arv" | "purchasePrice" | "purchasePlusRehab" {
  return basis === "arv" || basis === "purchasePrice" ? basis : "purchasePlusRehab";
}


export function dealInput(deal: Deal): FlipInput {
  return {
    arv: n(deal.arv),
    purchasePrice: n(deal.purchasePrice),
    rehabCost: rehabTotal(deal),
    months: n(deal.months),
    // Unless told otherwise, the work is taken to last as long as the house is held.
    rehabMonths: deal.rehabMonths ?? n(deal.months),
    loans: loanInputs(deal),
    loanLength: deal.loanLength,
    extensionFeePct: n(deal.extensionFeePct),
    insuranceAtClosing: n(deal.insuranceAtClosing),
    taxesPerYear: n(deal.taxesPerYear),
    insurancePerYear: n(deal.insurancePerYear),
    hoaPerMonth: n(deal.hoaPerMonth),
    utilitiesPerMonth: sum([
      deal.gasPerMonth,
      deal.waterPerMonth,
      deal.electricPerMonth,
      deal.otherUtilitiesPerMonth,
    ]),
    otherPerMonth: n(deal.otherPerMonth),
    titleFixed: n(deal.titleFixed),
    titlePct: n(deal.titlePct),
    titleBase: deal.titleBase,
    escrow: n(deal.escrow),
    recording: n(deal.recording),
    otherBuying: n(deal.otherBuying),
    agentPct: n(deal.agentPct),
    concessionPct: n(deal.concessionPct),
    transferPct: n(deal.transferPct),
    staging: n(deal.staging),
    marketing: n(deal.marketing),
    warranty: n(deal.warranty),
    otherSelling: sum([deal.sellingEscrow, deal.sellingRecording, deal.otherSelling]),
  };
}

/** Everything worked out from what was typed in. */
export interface Numbers {
  input: FlipInput;
  result: FlipResult;
  whatIf: WhatIfResult;
  target: Target;
  /** The most to pay and still reach the target. Null when no price does. */
  maxOffer: number | null;
  /** The whole flip again, bought at the max offer. */
  atMaxOffer: FlipResult | null;
  rehab: RehabTotals;
  saleDate: Date | null;
  /** False until there is a price to buy at and a price to sell at. Profit means nothing before that. */
  ready: boolean;
  /** Green, orange or red. Null until the flip is ready, or when there is no target. */
  rating: Rating | null;
}

export function dealNumbers(deal: Deal): Numbers {
  const input = dealInput(deal);
  const result = calcFlip(input);
  const target: Target =
    deal.targetKind === "profit"
      ? { kind: "profit", value: positive(deal.targetProfit) }
      : deal.targetKind === "salePrice"
        ? { kind: "salePrice", value: positive(deal.targetReturn) }
        : { kind: "returnOnCost", value: positive(deal.targetReturn) };
  const exactOffer = calcMaxOffer(input, target);
  // Rounded down to an even hundred, so it is a number people would say out loud.
  const maxOffer = exactOffer === null ? null : Math.floor(exactOffer / 100) * 100;

  const closing = parseDay(deal.closingDate);
  const months = Math.min(result.months, 600);
  const ready = result.arv > 0 && result.purchasePrice > 0;
  return {
    input,
    result,
    whatIf: calcWhatIf(input),
    target,
    maxOffer,
    atMaxOffer: maxOffer === null ? null : calcFlip({ ...input, purchasePrice: maxOffer }),
    rehab: rehabList(deal),
    saleDate: closing && months > 0 ? addMonths(closing, months) : null,
    ready,
    rating: ready ? rateFlip(result, target) : null,
  };
}

/** "15% return", "$60,000 profit", or "15% of the sale price". */
export function targetText({ kind, value }: Target): string {
  if (kind === "profit") return `${formatMoney(value)} profit`;
  if (kind === "salePrice") return `${formatRate(value)} of the sale price`;
  return `${formatRate(value)} return`;
}

export interface FieldNote {
  text: string;
  /** The id of the field on screen. */
  field: NumberKey;
}

/** Costs that are easy to forget and are still zero. */
export function costChecks(deal: Deal, { input }: Numbers): FieldNote[] {
  const checks: (FieldNote | false)[] = [
    !sum([deal.titleFixed, deal.titlePct, deal.escrow, deal.otherBuying]) && { text: "Title costs", field: "titlePct" },
    !positive(deal.taxesPerYear) && { text: "Property taxes", field: "taxesPerYear" },
    !positive(deal.insurancePerYear) && { text: "Insurance", field: "insurancePerYear" },
    !input.utilitiesPerMonth && { text: "Utilities", field: "gasPerMonth" },
    !positive(deal.agentPct) && { text: "Agent fees", field: "agentPct" },
    !positive(deal.staging) && { text: "Staging", field: "staging" },
  ];
  return checks.filter((check) => check !== false);
}
