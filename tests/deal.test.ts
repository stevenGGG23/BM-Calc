import { describe, expect, it } from "vitest";
import { readSiteUrl } from "@/config/site-url";
import { costChecks, dealNumbers, rehabTotal, type Deal } from "@/lib/deal";
import { addMonths, formatDay, formatMoney, formatPercent, formatRate, parseDay, parseNumber } from "@/lib/format";
import { exampleDeal, isBlank, newDeal, readDeal } from "@/lib/saved-deal";
import * as tables from "@/lib/tables";
import { spreadsheetHouse } from "./fixtures";

/** Every table on the site and in the report. */
function allTables(deal: Deal): tables.Table[] {
  const numbers = dealNumbers(deal);
  return [
    tables.dealTable(numbers), tables.closingTable(numbers), tables.afterClosingTable(numbers), tables.returnsTable(deal, numbers),
    tables.maxOfferTable(numbers), tables.offersTable(numbers), tables.whatIfTable(numbers), tables.financingTable(numbers),
    tables.holdingTable(deal, numbers), tables.buyingTable(deal, numbers), tables.sellingTable(deal, numbers),
    tables.rehabTable(deal, numbers), ...tables.rehabItemTables(numbers), tables.propertyTable(deal), tables.workingTable(deal, numbers),
  ];
}

describe("reading typed and pasted numbers", () => {
  it.each([
    ["", null], ["   ", null], ["$250,000", 250_000], [" $ 1,250,000.50 ", 1_250_000.5], ["250k", 250_000], ["1.2M", 1_200_000],
    ["13 %", 13], ["(5,000)", -5_000], ["-20", -20], ["\u221220", -20], ["1,5", 1.5], [".5", 0.5], ["0", 0], ["-0", 0],
  ])("%j", (text, value) => expect(parseNumber(text)).toEqual({ ok: true, value }));
  it.each(["abc", "$", "-", "12abc", "1.2.3", "250 000 USD", "k", "Infinity", "NaN", "9".repeat(400)])("%j is not a number", (text) =>
    expect(parseNumber(text)).toEqual(text === "$" ? { ok: true, value: null } : { ok: false }),
  );
});

describe("showing numbers and dates", () => {
  it("money and percents", () => {
    expect([44_170, -19_955, -0.4, 1_234_567.5].map(formatMoney)).toEqual(["$44,170", "-$19,955", "$0", "$1,234,568"]);
    expect([0.07, -0.00001, 12.945].map((value) => formatPercent(value))).toEqual(["7.0%", "0.0%", "1,294.5%"]);
    expect([0.15, 0.015, 0.025].map(formatRate)).toEqual(["15%", "1.5%", "2.5%"]);
  });
  it("sale dates count from the closing date and stay on the calendar", () => {
    const day = (text: string, months: number) => formatDay(addMonths(parseDay(text)!, months));
    expect(day("2027-01-31", 1)).toBe("Feb 28, 2027");
    expect(day("2026-12-25", 6)).toBe("Jun 25, 2027");
    expect(day("2026-12-25", 1.5)).toBe("Feb 9, 2027");
    expect([parseDay(""), parseDay("2027-02-30"), parseDay("soon")]).toEqual([null, null, null]);
  });
});

describe("rehab", () => {
  const listed: Deal = { ...newDeal(), rehabFrom: "list", rehabItems: { roof: 12_500, cabinets: 14_000 }, rehabCost: 999 };
  it("adds the cushion to the list; to a typed total only when addCushion is set", () => {
    expect(rehabTotal(listed)).toBeCloseTo(29_150, 6);
    expect(rehabTotal({ ...listed, rehabFrom: "total", addCushion: null })).toBe(999);
    expect(rehabTotal({ ...listed, rehabFrom: "total" })).toBeCloseTo(999 * 1.1, 6);
  });
  it("says so when the list is not the number in use", () => {
    const deal: Deal = { ...listed, rehabFrom: "total", addCushion: null };
    expect(tables.rehabTable(deal, dealNumbers(deal)).note).toContain("$999");
    expect(tables.rehabTable(listed, dealNumbers(listed)).note).toBeUndefined();
  });
});

describe("tables", () => {
  const odd: Partial<Deal>[] = [
    {}, { arv: 1 }, { purchasePrice: 5_000_000 }, { arv: -5, purchasePrice: -5, months: -1 }, { months: 0 }, { agentPct: 1 }, { agentPct: 9 },
    { loanBasis: "none" }, { loanBasis: "amount", loanAmount: 1e12 }, { loanBasis: "arv", loanPct: 3, secondPct: 1 }, { sqft: 0 }, { maxPctOfArv: 0 },
    { arv: 1e12, purchasePrice: 1e12, months: 1e9, closingDate: "2027-01-01" }, { interestOn: "drawn", draws: 0.5, rehabMonths: 99 },
  ];
  it("never show NaN, Infinity or a missing value", () => {
    for (const start of [newDeal(), spreadsheetHouse, exampleDeal()])
      for (const change of odd) {
        const text = JSON.stringify(allTables({ ...start, ...change }));
        expect(text).not.toMatch(/NaN|Infinity|undefined|null/);
      }
  });
  it("every line of working starts with a capital letter or a figure", () => {
    for (const change of [{}, { pointsPct: 0, cushionPct: 0 }, { loanBasis: "none", titleFixed: null, escrow: null, recording: null, otherBuying: null }] as Partial<Deal>[]) {
      const deal = { ...exampleDeal(), ...change };
      for (const { label, detail } of tables.workingTable(deal, dealNumbers(deal)).rows) expect(detail, label).toMatch(/^[A-Z$\d-]/);
    }
  });
  it("the parts of the sale price add up to the sale price", () => {
    const { result } = dealNumbers(spreadsheetHouse);
    expect(tables.saleShares(result).reduce((total, { amount }) => total + amount, 0)).toBeCloseTo(675_000, 6);
  });
});

describe("costs that are easy to forget", () => {
  const forgotten = (deal: Deal) => costChecks(deal, dealNumbers(deal)).map(({ text }) => text);
  it("lists the ones still at zero", () => {
    expect(forgotten(newDeal())).toEqual(["Property taxes", "Insurance", "Utilities", "Staging"]);
    expect(forgotten(spreadsheetHouse)).toEqual(["Staging"]);
    expect(forgotten(exampleDeal())).toEqual([]);
  });
});

describe("saved numbers", () => {
  it("come back exactly as they were", () => {
    const deal: Deal = { ...exampleDeal(), address: "12 Oak St", rehabItems: { roof: 5 }, closingDate: "2027-03-01", defaults: ["months"] };
    expect(readDeal(JSON.parse(JSON.stringify(deal)))).toMatchObject({ ...deal, rehabItems: { roof: 5 } });
  });
  it("that are damaged or from an older version turn blank instead of breaking the page", () => {
    expect([null, 5, "x", [], {}].map(readDeal)).toEqual([null, null, null, null, null]);
    const deal = readDeal({ arv: "lots", months: Infinity, loanBasis: "gift", rehabItems: [1], defaults: "no", address: 7, notes: "n".repeat(9_000) })!;
    expect(deal).toMatchObject({ arv: null, months: null, loanBasis: "purchaseAndRehab", defaults: [], address: "" });
    expect(deal.notes).toHaveLength(2_000);
    expect(JSON.stringify(allTables(deal))).not.toMatch(/NaN|Infinity/);
  });
  it("a new house is blank and the example is not", () => {
    expect([isBlank(newDeal()), isBlank(exampleDeal())]).toEqual([true, false]);
  });
});

describe("the example house", () => {
  it("makes the money worked out by hand", () => {
    const { result, maxOffer, rating } = dealNumbers(exampleDeal());
    // Rehab: 64,000 of repairs + 10%. Loan: 90% of 205,000 + the rehab, under the limit of 70% of 389,000.
    expect(result).toMatchObject({ rehab: expect.closeTo(70_400, 2), loan: expect.closeTo(254_900, 2) });
    expect(result.loanCosts).toBeCloseTo(5_098 + 254_900 * 0.115 * (5 / 12) + 600 + 995, 2);
    expect([result.holding, result.buying, result.selling].map(Math.round)).toEqual([3_150, 2_875, 26_490]);
    expect(result.profit).toBeCloseTo(62_178.04, 2);
    expect(result.returnOnCost).toBeCloseTo(0.19025, 5);
    expect([result.cashAtClosing, result.cashNeeded].map(Math.round)).toEqual([30_218, 47_582]);
    expect([maxOffer, rating?.words]).toEqual([215_700, "Good deal"]);
  });
  it("closes a month from today, and comes back the same when saved", () => {
    const deal = exampleDeal();
    const days = (parseDay(deal.closingDate)!.getTime() - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(28);
    expect(days).toBeLessThan(31);
    expect(readDeal(JSON.parse(JSON.stringify(deal)))).toMatchObject(deal);
  });
});

describe("the site's address", () => {
  it("comes from one setting, then from Vercel, then falls back to this computer", () => {
    const address = (env: Record<string, string>) => readSiteUrl(env).href;
    expect(address({ NEXT_PUBLIC_SITE_URL: "https://a.com", VERCEL_PROJECT_PRODUCTION_URL: "b.vercel.app" })).toBe("https://a.com/");
    expect(address({ VERCEL_PROJECT_PRODUCTION_URL: "b.vercel.app" })).toBe("https://b.vercel.app/");
    expect(address({ NEXT_PUBLIC_SITE_URL: " a.com " })).toBe("https://a.com/");
    expect(address({})).toBe("http://localhost:3000/");
  });
});
