import { describe, expect, it } from "vitest";
import type { FlipResult, Target } from "@/lib/calc";
import { dealNumbers, type Deal } from "@/lib/deal";
import { moneyPath } from "@/lib/money-path";
import { rateFlip, rateOffer } from "@/lib/rating";
import { exampleDeal, newDeal } from "@/lib/saved-deal";
import { offersTable } from "@/lib/tables";
import { spreadsheetHouse } from "./fixtures";

const flip = (profit: number, returnOnCost: number) => ({ profit, returnOnCost }) as FlipResult;
const fifteen: Target = { kind: "returnOnCost", value: 0.15 };

describe("green, orange or red", () => {
  it.each([
    [0.3, "good"], [0.15, "good"], [0.149, "okay"], [0.1, "okay"], [0.099, "poor"], [0, "poor"], [-0.2, "poor"],
  ])("a return of %d against a target of 15 percent is %s", (value, level) => {
    expect(rateFlip(flip(value * 100_000, value), fifteen)?.level).toBe(level);
  });

  it.each([[50_000, "good"], [49_000, "okay"], [33_400, "okay"], [33_000, "poor"], [-1, "poor"]])(
    "a profit of $%d against a target of $50,000 is %s",
    (profit, level) => expect(rateFlip(flip(profit, 0.2), { kind: "profit", value: 50_000 })?.level).toBe(level),
  );

  it("says nothing without a target, except that a loss is a loss", () => {
    const none: Target = { kind: "returnOnCost", value: 0 };
    expect(rateFlip(flip(50_000, 0.2), none)).toBeNull();
    expect(rateFlip(flip(-50_000, -0.2), none)).toEqual({ level: "poor", words: "Loses money" });
  });

  it("waits for a price to buy at and a price to sell at", () => {
    for (const change of [{}, { arv: 300_000 }, { purchasePrice: 300_000 }] as Partial<Deal>[]) expect(dealNumbers({ ...newDeal(), ...change }).rating).toBeNull();
    expect(dealNumbers(spreadsheetHouse).rating).toEqual({ level: "poor", words: "Not worth it yet" });
  });

  it("is always green at the max offer", () => {
    for (const deal of [spreadsheetHouse, exampleDeal(), { ...exampleDeal(), targetKind: "profit", targetProfit: 40_000 } as Deal]) {
      const { maxOffer } = dealNumbers(deal);
      expect(dealNumbers({ ...deal, purchasePrice: maxOffer }).rating?.level).toBe("good");
    }
  });
});

describe("offer suggestions", () => {
  it("rates each offer by what it would make", () => {
    const { rows } = offersTable(dealNumbers(exampleDeal()));
    expect(rows.map(({ label, values }) => [label, ...values])).toEqual([
      ["70%", "$201,900", "$65,483", "Great"],
      ["71%", "$205,790", "$61,336", "Very good"],
      ["72%", "$209,680", "$57,189", "Good"],
      ["73%", "$213,570", "$53,041", "Good"],
      ["74%", "$217,460", "$48,894", "Fair"],
      ["75%", "$221,350", "$44,747", "Fair"],
    ]);
  });

  it("never rates a higher price better than a lower one, or differently from the main box", () => {
    const words = ["Great", "Very good", "Good", "Fair", "A bit high", "Too high", "Loses money"];
    for (const start of [spreadsheetHouse, exampleDeal()])
      for (let price = 150_000, last = 0; price < 700_000; price += 5_000) {
        const { result, target, rating } = dealNumbers({ ...start, purchasePrice: price });
        const offer = rateOffer(result, target)!;
        const place = words.indexOf(offer.words);
        expect(place, `${offer.words} at ${price}`).toBeGreaterThanOrEqual(last);
        expect(offer.level).toBe(rating!.level);
        last = place;
      }
  });

  it("has no rating where there is no offer or no target", () => {
    const { rows } = offersTable(dealNumbers({ ...exampleDeal(), arv: 50_000 }));
    expect(rows[0]).toEqual({ label: "70%", values: ["No offer", "None", ""] });
    expect(offersTable(dealNumbers({ ...exampleDeal(), targetReturn: null })).rows[0].values[2]).toBe("");
  });
});

describe("the map of the money", () => {
  const changes: Partial<Deal>[] = [
    {}, { loanBasis: "none" }, { arv: 300_000 }, { arv: 120_000, maxPctOfArv: null }, { loanBasis: "arv", loanPct: 0.6, secondPct: 0.1, secondRate: 0.1 }, { months: 0 }, { purchasePrice: 0 },
  ];
  it("adds up at every step", () => {
    for (const start of [spreadsheetHouse, exampleDeal()])
      for (const change of changes) {
        const { result } = dealNumbers({ ...start, ...change });
        const { lender, you, sale, owedAtSale } = moneyPath(result);
        expect(lender.buying + lender.rehab).toBeCloseTo(result.loan, 4);
        expect(you.buying + you.rehab + you.holding).toBeCloseTo(result.cashNeeded, 4);
        expect(lender.buying + you.buying).toBeCloseTo(result.purchasePrice + result.points + result.otherLoanCosts + result.buying + result.insuranceAtClosing, 4);
        expect(lender.rehab + you.rehab).toBeCloseTo(result.rehab + result.drawFees, 4);
        const paidOut = sale.sellingCosts + sale.loanPaidBack + sale.cashBack + Math.max(0, sale.profit) - owedAtSale;
        expect(paidOut).toBeCloseTo(result.arv, 4);
      }
  });
});
