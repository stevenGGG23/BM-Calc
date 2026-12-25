import { describe, expect, it } from "vitest";
import {
  calcFlip, calcMaxOffer, calcWhatIf, defaultWhatIf, emptyFlip, emptyLoan, seventyPercentRule, type FlipInput, type FlipResult,
} from "@/lib/calc";
import { dealA, dealB } from "./fixtures";

/** The build guide, section 7, allows a dollar of rounding on money. */
const money = (actual: number | null, expected: number) => {
  expect(actual).not.toBeNull();
  expect(Math.abs(actual! - expected)).toBeLessThanOrEqual(1);
};
/** The guide gives return on cost to two decimals of a percent, so check it that closely. */
const percent = (actual: number | null, expected: number) => expect(actual).toBeCloseTo(expected, 4);

const drawnB: FlipInput = { ...dealB, rehabMonths: 2, loans: [{ ...dealB.loans[0], interestOn: "drawn" }] };

describe("guide, section 7: results table", () => {
  const rows: [string, (r: FlipResult) => number | null, number, number][] = [
    ["loan", (r) => r.loan, 486_000, 316_900],
    ["points", (r) => r.points, 7_290, 6_338],
    ["interest on full loan", (r) => r.interest, 31_590, 10_299.25],
    ["holding", (r) => r.holding, 9_450, 900],
    ["buying costs", (r) => r.buying, 8_750, 6_338],
    ["selling costs", (r) => r.selling, 33_750, 31_560],
    ["profit", (r) => r.profit, 44_170, 128_964.75],
    ["cash at closing", (r) => r.cashAtClosing, 49_040, 36_776],
    ["cash needed", (r) => r.cashNeeded, 111_080, 48_575.25],
    ["break-even sale price", (r) => r.breakEvenSalePrice, 628_505.26, 388_803.46],
  ];
  it.each(rows)("%s", (_name, pick, a, b) => {
    money(pick(calcFlip(dealA)), a);
    money(pick(calcFlip(dealB)), b);
  });

  it("return on cost", () => {
    percent(calcFlip(dealA).returnOnCost, 0.07);
    percent(calcFlip(dealB).returnOnCost, 0.3248);
  });

  it("max offer at 15% return", () => {
    const target = { kind: "returnOnCost", value: 0.15 } as const;
    money(calcMaxOffer(dealA, target), 290_005.95);
    money(calcMaxOffer(dealB, target), 299_543.55);
  });
});

describe("guide, section 7: what-if table", () => {
  const rows = [
    ["salePriceLower", -19_955, 111_080, 79_520.75, 48_575.25],
    ["rehabHigher", 2_170, 153_080, 108_964.75, 68_575.25],
    ["monthsLonger", 23_650, 131_600, 117_765.5, 59_774.5],
    ["allThree", -82_475, 173_600, 48_321.5, 79_774.5],
  ] as const;
  it.each(rows)("%s", (key, aProfit, aCash, bProfit, bCash) => {
    const a = calcWhatIf(dealA)[key];
    const b = calcWhatIf(dealB)[key];
    money(a.profit, aProfit);
    money(a.cashNeeded, aCash);
    money(b.profit, bProfit);
    money(b.cashNeeded, bCash);
    expect(a.loan).toBe(486_000);
    expect(b.loan).toBe(316_900);
  });

  it("uses the percentages the user sets", () => {
    const same = calcWhatIf(dealA, { salePriceDropPct: 0, rehabOverrunPct: 0, extraMonths: 0 });
    money(same.allThree.profit, 44_170);
    expect(defaultWhatIf).toEqual({ salePriceDropPct: 0.1, rehabOverrunPct: 0.2, extraMonths: 3 });
  });
});

describe("guide, section 7: interest only on drawn money", () => {
  it("test B, 2 rehab months, 3 draws", () => money(calcFlip(drawnB).interest, 8_854.81));

  it("never exceeds interest on the full loan, even if rehab outlasts the hold", () => {
    const r = calcFlip({ ...drawnB, rehabMonths: 40 });
    expect(r.interest).toBeGreaterThanOrEqual((216_900 * 0.13 * 3) / 12);
    expect(r.interest).toBeLessThanOrEqual(calcFlip(dealB).interest);
  });
});

describe("loan sizing", () => {
  it("fills purchase first when the ARV cap applies, rehab gets the rest, and says so", () => {
    // dealB: price 241,000 * 90% = 216,900; rehab 100,000 * 100%; maxLoan = 526,000 * 50% = 263,000
    const r = calcFlip({ ...dealB, loans: [{ ...dealB.loans[0], maxPctOfArv: 0.5 }] });
    money(r.loan, 263_000);
    money(r.purchaseLoan, 216_900); // purchase fills fully (216,900 < 263,000)
    money(r.rehabLoan, 46_100);     // rehab gets the remainder (263,000 - 216,900)
    expect(r.loans[0].limitedBy).toBe("arvCap");
    expect(calcFlip(dealB).loans[0].limitedBy).toBeNull();
  });

  it("purchase takes all available cap capacity when the cap is very tight", () => {
    // maxLoan = 526,000 * 10% = 52,600; purchase gets all of it, rehab gets nothing
    const r = calcFlip({ ...dealB, loans: [{ ...dealB.loans[0], maxPctOfArv: 0.1 }] });
    money(r.purchaseLoan, 52_600);
    money(r.rehabLoan, 0);
  });

  it("supports percent of ARV and percent of purchase price", () => {
    const arv = calcFlip({ ...dealA, loans: [{ ...emptyLoan, size: { basis: "arv", pct: 0.6 } }] });
    money(arv.rehabLoan, 210_000);
    money(arv.purchaseLoan, 195_000);
    const price = calcFlip({ ...dealA, loans: [{ ...emptyLoan, size: { basis: "purchasePrice", pct: 0.8 } }] });
    money(price.purchaseLoan, 264_000);
    money(price.rehabLoan, 0);
  });

  it("never lends more than the house and rehab cost, so the down payment is not negative", () => {
    const r = calcFlip({ ...dealA, loans: [{ ...emptyLoan, size: { basis: "arv", pct: 0.9 } }] });
    money(r.loan, 540_000);
    expect(r.cashAtClosing).toBeGreaterThanOrEqual(0);
    expect(r.loans[0].limitedBy).toBe("cost");
  });

  it("limits later loans to what the earlier ones left unpaid", () => {
    const second = { ...emptyLoan, size: { basis: "purchasePrice", pct: 0.3 }, annualRate: 0.1, pointsPct: 0.01 } as const;
    const r = calcFlip({ ...dealA, loans: [dealA.loans[0], second] });
    money(r.purchaseLoan, 330_000);
    money(r.loan, 519_000);
    money(r.points, 7_290 + 330);
    money(r.interest, 31_590 + 1_650);
    expect(r.loans[1].limitedBy).toBe("cost");
  });

  it("shows the first draw apart from cost", () => {
    money(calcFlip(dealB).cashToFrontFirstDraw, 33_333.33);
    expect(calcFlip(dealA).cashToFrontFirstDraw).toBeNull();
  });
});

describe("cost pieces", () => {
  it("add up to the sale price", () => {
    for (const deal of [dealA, dealB]) {
      const r = calcFlip(deal);
      money(r.purchasePrice + r.rehab + r.loanCosts + r.holding + r.buying + r.selling + r.profit, deal.arv);
    }
  });

  it("other loan costs reduce profit and raise cash at closing", () => {
    const r = calcFlip({ ...dealA, loans: [{ ...dealA.loans[0], otherCosts: 1_000 }] });
    money(r.profit, 43_170);
    money(r.cashAtClosing, 50_040);
  });

  it("staging counts in selling costs and in cash during the job", () => {
    const r = calcFlip({ ...dealA, staging: 3_000 });
    money(r.selling, 36_750);
    money(r.cashNeeded, 114_080);
  });

  it("break-even price gives zero profit", () => {
    for (const deal of [dealA, { ...dealA, staging: 3_000 }]) {
      const at = calcFlip(deal).breakEvenSalePrice!;
      // Same agreed loan: break-even changes the sale price only.
      money(calcFlip({ ...deal, arv: at }).profit, 0);
    }
  });
});

describe("max offer", () => {
  it("accepts a dollar profit target", () => {
    const offer = calcMaxOffer(dealA, { kind: "profit", value: 60_000 })!;
    money(calcFlip({ ...dealA, purchasePrice: offer }).profit, 60_000);
  });
  it("returns null when no price works or there is no ARV", () => {
    expect(calcMaxOffer({ ...dealA, rehabCost: 900_000 }, { kind: "returnOnCost", value: 0.15 })).toBeNull();
    expect(calcMaxOffer(emptyFlip, { kind: "returnOnCost", value: 0.15 })).toBeNull();
  });
  it("70 percent rule", () => {
    money(seventyPercentRule(675_000, 210_000), 262_500);
    expect(seventyPercentRule(100_000, 90_000)).toBeLessThan(0);
  });
});
