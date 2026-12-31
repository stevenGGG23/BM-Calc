import { describe, expect, it } from "vitest";
import { dealNumbers, type Deal, type Num } from "@/lib/deal";
import { newDeal } from "@/lib/saved-deal";
import { spreadsheetHouse } from "./fixtures";

/**
 * The partners' two old calculators, compared line by line with this one.
 *
 * Both have mistakes that this site fixes on purpose. Each comparison first puts the mistake back, to show
 * that every other line matches to the dollar, and then checks the corrected answer.
 */
const near = (actual: number | null | undefined, expected: number) => expect(actual).toBeCloseTo(expected, 2);
const v = (value: Num) => value ?? 0;
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

/**
 * The formulas in the spreadsheet's "Deal Analyzer for Flips" tab. Cells D19, D24 and D29 divide the points
 * by 100, although the cell already holds a percent, so points come out 100 times too small.
 */
function spreadsheet(d: Deal, pointsDividedBy: 1 | 100) {
  const [arv, repairs, price, months] = [d.arv, d.rehabCost, d.purchasePrice, d.months].map(v);
  const base = { arv, purchasePrice: price }[d.loanBasis as string] ?? price + repairs;
  const loans = [
    [d.loanPct, d.pointsPct, d.annualRate],
    [d.secondPct, d.secondPointsPct, d.secondRate],
    [d.thirdPct, d.thirdPointsPct, d.thirdRate],
  ].map(([share, points, rate]) => {
    const amount = base * v(share);
    return { amount, points: (v(points) / pointsDividedBy) * amount, interest: ((amount * v(rate)) / 12) * months };
  });
  const points = sum(loans.map((loan) => loan.points));
  const interest = sum(loans.map((loan) => loan.interest));

  const financing = points + interest + v(d.lenderFees);
  const monthlyHolding =
    v(d.taxesPerYear) / 12 + v(d.insurancePerYear) / 12 +
    sum([d.hoaPerMonth, d.gasPerMonth, d.waterPerMonth, d.electricPerMonth, d.otherUtilitiesPerMonth, d.otherPerMonth].map(v));
  const holding = months * monthlyHolding;
  const buying = v(d.escrow) + (500 + v(d.titlePct) * price) + v(d.otherBuying);
  const beforeSale = v(d.staging) + v(d.marketing);
  const selling =
    v(d.sellingEscrow) + v(d.sellingRecording) + (v(d.agentPct) + v(d.transferPct)) * arv + v(d.warranty) + beforeSale + v(d.otherSelling);

  const totalCost = price + repairs + financing + holding + buying + selling;
  const profit = arv - totalCost;
  const committedCapital =
    price + repairs + points + holding + buying + beforeSale + v(d.otherSelling) - sum(loans.map((loan) => loan.amount));
  return { loans, interest, financing, monthlyHolding, holding, buying, selling, totalCost, profit, committedCapital };
}

function expectSame(deal: Deal, sheet: ReturnType<typeof spreadsheet>) {
  const { result } = dealNumbers(deal);
  sheet.loans.filter(({ amount }) => amount > 0).forEach((loan, i) => {
    near(result.loans[i].loan, loan.amount);
    near(result.loans[i].points, loan.points);
    near(result.loans[i].interest, loan.interest);
  });
  near(result.loanCosts, sheet.financing);
  near(result.holdingPerMonth, sheet.monthlyHolding);
  near(result.holding, sheet.holding);
  near(result.buying, sheet.buying);
  near(result.selling, sheet.selling);
  near(result.totalCost, sheet.totalCost);
  near(result.profit, sheet.profit);
  // "My Committed Capital" leaves out interest and lender fees, and counts one cost that is paid from the sale.
  near(result.cashNeeded - result.interest - result.otherLoanCosts + v(deal.otherSelling), sheet.committedCapital);
}

/** Puts the spreadsheet's points mistake into a deal. */
const smallPoints = (deal: Deal): Deal => ({
  ...deal,
  pointsPct: v(deal.pointsPct) / 100,
  secondPointsPct: v(deal.secondPointsPct) / 100,
  thirdPointsPct: v(deal.thirdPointsPct) / 100,
});

/** A number in every cell of the "Deal Information" tab that the math uses. */
const everyCell: Partial<Deal> = {
  sqft: 1_850, hoaPerMonth: 85, electricPerMonth: 140, otherUtilitiesPerMonth: 60, otherPerMonth: 75,
  secondPct: 0.1, secondPointsPct: 0.01, secondRate: 0.12, thirdPct: 0.05, thirdPointsPct: 0.02, thirdRate: 0.14, lenderFees: 950,
  escrow: 600, otherBuying: 425, transferPct: 0.01, otherSelling: 350, staging: 2_400, sellingEscrow: 700, sellingRecording: 90,
  warranty: 550, marketing: 800,
};

describe("the spreadsheet", () => {
  it("gives the figures on its sample house", () => {
    const deal = spreadsheetHouse;
    const old = spreadsheet(deal, 100);
    near(old.profit, 51_387.1);
    near(old.committedCapital, 72_272.9);
    expect(old.profit / old.totalCost).toBeCloseTo(0.08240224024, 8);
    expectSame(smallPoints(deal), old);

    const { result } = dealNumbers(smallPoints(deal));
    expect(result.returnOnCost).toBeCloseTo(0.08240224024, 8);
    expect(result.profit / (result.purchasePrice + result.rehab)).toBeCloseTo(0.0951612963, 8);
  });

  it("is corrected to 44,170 once the points are right", () => {
    expectSame(spreadsheetHouse, spreadsheet(spreadsheetHouse, 1));
    near(dealNumbers(spreadsheetHouse).result.profit, 44_170);
  });

  it.each([
    ["purchasePlusRehab", 0.75],
    ["arv", 0.5],
    ["purchasePrice", 0.8],
  ] as const)("matches with every cell filled in and the loan based on %s", (loanBasis, loanPct) => {
    const deal: Deal = { ...spreadsheetHouse, ...everyCell, loanBasis, loanPct };
    expectSame(smallPoints(deal), spreadsheet(deal, 100));
    expectSame(deal, spreadsheet(deal, 1));
  });
});

/** The house in the photos of the black calculator. */
const photographed: Deal = {
  ...newDeal(),
  addCushion: null, loanLength: null, insuranceAtClosing: null,
  sqft: 1_000, arv: 526_000, purchasePrice: 241_000, rehabCost: 100_000, months: 3, taxesPerYear: 1_500, insurancePerYear: 2_100,
  loanBasis: "purchaseAndRehab", purchaseLoanPct: 0.9, rehabLoanPct: 1, maxPctOfArv: 0.65, pointsPct: 0.02, annualRate: 0.13,
  interestOn: "full", draws: 3, feePerDraw: 200, titleFixed: null, titlePct: 0.02, titleBase: "loanAmount", agentPct: 0.04, concessionPct: 0.02,
};
/** It charges points, title and interest on the most the lender would lend, not on what is borrowed. */
const chargedOnTheMost = 341_900 / 316_900;
const overcharged: Deal = {
  ...photographed,
  pointsPct: 0.02 * chargedOnTheMost,
  titlePct: 0.02 * chargedOnTheMost,
  annualRate: 0.13 * chargedOnTheMost,
};

describe("the black calculator", () => {
  it("gives every figure in the photos", () => {
    const { result, maxOffer, atMaxOffer } = dealNumbers(overcharged);
    const shown = (value: number | null | undefined) => Math.round(value ?? NaN);
    expect(shown(result.profit)).toBe(127_152);
    expect(result.returnOnCost! * 100).toBeCloseTo(31.9, 1);
    expect(shown(result.cashNeeded)).toBe(50_388);
    expect([result.downPayment, result.points, result.buying, result.cashAtClosing].map(shown)).toEqual([24_100, 6_838, 6_838, 37_776]);
    expect(
      [result.rehabNotCovered, result.holding, result.interest, result.drawFees, result.preSale, result.cashDuringJob].map(shown),
    ).toEqual([0, 900, 11_112, 600, 0, 12_612]);
    expect((result.profit / (result.purchasePrice + result.rehab)) * 100).toBeCloseTo(37.3, 1);
    expect(maxOffer).not.toBeNull();
    expect(atMaxOffer).not.toBeNull();
  });

  it("gives the same max offer, and the same figures at that price", () => {
    // At this price the lender's limit is what is really borrowed, so the old mistake makes no difference.
    const { result, maxOffer, atMaxOffer } = dealNumbers(photographed);
    expect(maxOffer).toBe(299_500);
    expect(maxOffer! - result.purchasePrice).toBe(58_500);
    expect(Math.round(atMaxOffer!.profit)).toBe(68_652);
    expect(Math.round(atMaxOffer!.cashNeeded)).toBe(83_888);
    expect(atMaxOffer!.returnOnCost! * 100).toBeCloseTo(15, 1);
  });

  it("is corrected to 128,965 once the costs follow the real loan", () => {
    const { result } = dealNumbers(photographed);
    near(result.profit, 128_964.75);
    near(result.cashNeeded, 48_575.25);
  });
});
