import { describe, expect, it } from "vitest";
import { calcOutOfPocket, type OutOfPocketInput } from "@/lib/calc";

/** Allow a 1-dollar rounding difference on money, matching the build guide convention. */
const money = (actual: number, expected: number) =>
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(1);

/** Common inputs for all tests: price 325,000, rehab 145,000, 7 months, standard hard-money terms. */
const base: OutOfPocketInput = {
  arv: 825_000,
  purchasePrice: 325_000,
  rehabCost: 145_000,
  months: 7,
  purchasePct: 0.9,
  rehabPct: 1.0,
  maxLoanPct: 0.65,
  pointsPct: 0.02,
  closingPct: 0.02,
  annualRate: 0.13,
  interestOn: "full",
  rehabMonths: 0,
  draws: 0,
  feePerDraw: 0,
  taxesPerYear: 0,
  insurancePerYear: 0,
  utilitiesPerMonth: 0,
  hoaPerMonth: 0,
};

describe("out-of-pocket tests (from build guide)", () => {
  describe("A. ARV 825,000, full-loan interest", () => {
    const r = calcOutOfPocket(base);

    it("loan is 437,500", () => money(r.loan, 437_500));
    it("down payment is 32,500", () => money(r.downPayment, 32_500));
    it("points are 8,750", () => money(r.points, 8_750));
    it("closing costs are 8,750", () => money(r.closingCosts, 8_750));
    it("at closing is 50,000", () => money(r.atClosing, 50_000));
    it("interest is 33,177.08", () => money(r.interest, 33_177.08));
    it("rehab gap is 0", () => money(r.rehabGap, 0));
    it("total out of pocket is 83,177.08", () => money(r.outOfPocket, 83_177.08));
    it("ARV cap does not apply", () => expect(r.arvCapApplied).toBe(false));
  });

  describe("B. Same as A, interest on drawn money, 4 rehab months, 3 draws", () => {
    const r = calcOutOfPocket({ ...base, interestOn: "drawn", rehabMonths: 4, draws: 3 });

    it("interest is 28,988.19", () => money(r.interest, 28_988.19));
    it("total out of pocket is 78,988.19", () => money(r.outOfPocket, 78_988.19));
  });

  describe("C. Same as A plus 750/month in costs and 3 draws at 200 each", () => {
    const r = calcOutOfPocket({ ...base, utilitiesPerMonth: 750, draws: 3, feePerDraw: 200 });

    it("total out of pocket is 89,027.08", () => money(r.outOfPocket, 89_027.08));
  });

  describe("D. ARV 500,000: cap applies, purchase first, rehab gets remainder", () => {
    const r = calcOutOfPocket({ ...base, arv: 500_000 });

    it("loan is 325,000", () => money(r.loan, 325_000));
    it("rehab gap is 112,500", () => money(r.rehabGap, 112_500));
    it("at closing is 45,500", () => money(r.atClosing, 45_500));
    it("interest is 24,645.83", () => money(r.interest, 24_645.83));
    it("total out of pocket is 182,645.83", () => money(r.outOfPocket, 182_645.83));
    it("ARV cap applies", () => expect(r.arvCapApplied).toBe(true));
  });

  describe("E. ARV 400,000: cap below purchase loan", () => {
    const r = calcOutOfPocket({ ...base, arv: 400_000 });

    it("loan is 260,000", () => money(r.loan, 260_000));
    it("down payment is 65,000", () => money(r.downPayment, 65_000));
    it("rehab gap is 145,000", () => money(r.rehabGap, 145_000));
    it("total out of pocket is 240,116.67", () => money(r.outOfPocket, 240_116.67));
  });

  describe("safety: negatives never appear", () => {
    it("rehab gap is never negative", () => {
      const r = calcOutOfPocket({ ...base, rehabCost: 0 });
      expect(r.rehabGap).toBeGreaterThanOrEqual(0);
    });
    it("down payment is never negative", () => {
      const r = calcOutOfPocket({ ...base, purchasePrice: 0 });
      expect(r.downPayment).toBeGreaterThanOrEqual(0);
    });
    it("total out of pocket is never negative", () => {
      const r = calcOutOfPocket({ ...base, arv: 1_000_000 });
      expect(r.outOfPocket).toBeGreaterThanOrEqual(0);
    });
  });

  describe("safety: blank and zero inputs never crash", () => {
    it("all zeros", () => {
      const r = calcOutOfPocket({ ...base, arv: 0, purchasePrice: 0, rehabCost: 0, months: 0 });
      expect(Number.isFinite(r.outOfPocket)).toBe(true);
      expect(Number.isNaN(r.outOfPocket)).toBe(false);
    });
  });
});
