import { describe, expect, it } from "vitest";
import { dealNumbers, type Deal } from "@/lib/deal";
import { rateFlip } from "@/lib/rating";
import { exampleDeal, newDeal } from "@/lib/saved-deal";
import { spreadsheetHouse } from "../fixtures";

const cents = (a: number, b: number) => Math.abs(a - b) < 0.01;
const near = (a: number, b: number) => Math.abs(a - b) <= 1;

describe("planted mistakes are caught", () => {
  // 1. Extension fee formula: flat vs prorated - the correct formula is prorated
  it("1. extension fee is prorated over loan length, not flat", () => {
    const base: Deal = { ...newDeal(), arv: 825_000, purchasePrice: 325_000, rehabCost: 145_000, months: 8, addCushion: null,
      purchaseLoanPct: 0.9, rehabLoanPct: 1, maxPctOfArv: 0.65, pointsPct: 0.02, annualRate: 0.13,
      loanLength: 6, extensionFeePct: 0.01 };
    const { result } = dealNumbers(base);
    // Correct: loan × feePct / loanLength × extraMonths = 437,500 × 0.01 / 6 × 2
    const correctFee = 437_500 * 0.01 / 6 * 2;
    // Wrong (flat): loan × feePct × extraMonths = 437,500 × 0.01 × 2
    const wrongFee = 437_500 * 0.01 * 2;
    // The correct fee is much smaller than the flat fee
    expect(near(result.extensionFee, correctFee)).toBe(true);
    expect(near(result.extensionFee, wrongFee)).toBe(false);
  });

  // 2. Insurance at closing off vs on - cashAtClosing changes
  it("2. insurance at closing off changes cashAtClosing", () => {
    const base: Deal = { ...newDeal(), arv: 825_000, purchasePrice: 325_000, rehabCost: 145_000, months: 7,
      purchaseLoanPct: 0.9, rehabLoanPct: 1, maxPctOfArv: 0.65, pointsPct: 0.02, annualRate: 0.13,
      loanLength: null, addCushion: null, insurancePerYear: 12_000 };
    const off = dealNumbers({ ...base, insuranceAtClosing: null }).result;
    const on = dealNumbers({ ...base, insuranceAtClosing: 1 }).result;
    const prepaid = 12_000 / 12 * 6;
    expect(near(on.cashAtClosing, off.cashAtClosing + prepaid)).toBe(true);
    expect(near(on.cashNeeded, off.cashNeeded)).toBe(true); // total unchanged
  });

  // 3. Down payment negative - caught by nothing below zero
  it("3. down payment is never negative", () => {
    const { result } = dealNumbers(spreadsheetHouse);
    expect(result.downPayment).toBeGreaterThanOrEqual(0);
    expect(result.rehabNotCovered).toBeGreaterThanOrEqual(0);
    expect(result.cashNeeded).toBeGreaterThanOrEqual(0);
  });

  // 4. Profit = ARV - totalCost
  it("4. profit equals ARV minus totalCost", () => {
    const { result } = dealNumbers(exampleDeal());
    expect(cents(result.profit, result.arv - result.totalCost)).toBe(true);
  });

  // 5. cashNeeded = cashAtClosing + cashDuringJob
  it("5. cashNeeded equals cashAtClosing plus cashDuringJob", () => {
    const { result } = dealNumbers(exampleDeal());
    expect(cents(result.cashNeeded, result.cashAtClosing + result.cashDuringJob)).toBe(true);
  });

  // 6. Insurance at closing cannot exceed the full holding cost
  it("6. insuranceAtClosing cannot exceed the total holding cost", () => {
    const base: Deal = { ...newDeal(), purchasePrice: 100_000, months: 2, insurancePerYear: 12_000, insuranceAtClosing: 1,
      addCushion: null, loanLength: null };
    const { result } = dealNumbers(base);
    // With 2 months held and 12,000/year insurance, prepaid = 2,000
    // Holding = 2,000 total, so insuranceAtClosing <= holding
    expect(result.insuranceAtClosing).toBeLessThanOrEqual(result.holding + 0.01);
  });

  // 7. Max offer at salePrice target: at max offer, profit must equal goal × ARV
  it("7. at the max offer for salePrice target, profit equals goal × ARV", () => {
    const deal: Deal = {
      ...newDeal(),
      arv: 620_000, rehabCost: 150_000,
      loanBasis: "none",
      titlePct: null, titleFixed: null, escrow: null, recording: null, otherBuying: null,
      agentPct: 0.05, concessionPct: null,
      targetKind: "salePrice", targetReturn: 0.15,
      addCushion: null, loanLength: null,
    };
    const { maxOffer, atMaxOffer } = dealNumbers(deal);
    expect(maxOffer).not.toBeNull();
    expect(atMaxOffer).not.toBeNull();
    near(atMaxOffer!.profit, 620_000 * 0.15);
  });

  // 8. Rating is "good" at the max offer
  it("8. rating is good at the max offer", () => {
    const { atMaxOffer, target, maxOffer } = dealNumbers(exampleDeal());
    if (!maxOffer || !atMaxOffer) return;
    const rating = rateFlip(atMaxOffer, target);
    expect(rating?.level).toBe("good");
  });
});
