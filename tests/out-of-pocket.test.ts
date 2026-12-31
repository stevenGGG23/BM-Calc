import { describe, expect, it } from "vitest";
import { dealNumbers, type Deal } from "@/lib/deal";
import { newDeal } from "@/lib/saved-deal";

/**
 * The Out of pocket figures from the build guide. The page has no math of its own: these run through the same
 * house and the same calculation as the Flip and Cash to close pages.
 */
const base: Deal = {
  ...newDeal(),
  addCushion: null, loanLength: null,
  arv: 825_000, purchasePrice: 325_000, rehabCost: 145_000, months: 7,
  purchaseLoanPct: 0.9, rehabLoanPct: 1, maxPctOfArv: 0.65, pointsPct: 0.02, annualRate: 0.13,
  titlePct: 0.02, titleBase: "loanAmount", draws: null, feePerDraw: null,
};
const run = (change: Partial<Deal> = {}) => dealNumbers({ ...base, ...change }).result;
const near = (actual: number, expected: number) => expect(Math.abs(actual - expected)).toBeLessThanOrEqual(1);

describe("out of pocket", () => {
  it("A. the loan covers all of the rehab", () => {
    const r = run();
    near(r.loan, 437_500);
    near(r.downPayment, 32_500);
    near(r.points, 8_750);
    near(r.buying, 8_750);
    near(r.cashAtClosing, 50_000);
    near(r.interest, 33_177.08);
    near(r.rehabNotCovered, 0);
    near(r.cashNeeded, 83_177.08);
  });
  it("B. interest only on money drawn", () => {
    const r = run({ interestOn: "drawn", rehabMonths: 4, draws: 3 });
    near(r.interest, 28_988.19);
    near(r.cashNeeded, 78_988.19);
  });
  it("C. monthly costs and draw fees", () => near(run({ gasPerMonth: 750, draws: 3, feePerDraw: 200 }).cashNeeded, 89_027.08));
  it("D. the limit cuts the rehab loan", () => {
    const r = run({ arv: 500_000 });
    near(r.loan, 325_000);
    near(r.rehabNotCovered, 112_500);
    near(r.cashAtClosing, 45_500);
    near(r.cashNeeded, 182_645.83);
    expect(r.loans[0].limitedBy).toBe("arvCap");
  });
  it("E. the limit is below the loan for the house", () => {
    const r = run({ arv: 400_000 });
    near(r.loan, 260_000);
    near(r.downPayment, 65_000);
    near(r.rehabNotCovered, 145_000);
    near(r.cashNeeded, 240_116.67);
  });
});

describe("the numbers line up for every mix of percents", () => {
  const cases: Deal[] = [];
  for (const arv of [0, 180_000, 250_000, 526_000])
    for (const purchasePrice of [0, 97_000, 120_000, 241_000])
      for (const rehabCost of [0, 1, 55_000, 100_000])
        for (const purchaseLoanPct of [0, 0.1, 0.85, 0.9, 1])
          for (const rehabLoanPct of [0, 0.1, 0.9, 1])
            for (const maxPctOfArv of [null, 0.65, 0.675, 0.7])
              for (const more of [{}, { interestOn: "drawn", rehabMonths: 4 }, { secondPct: 0.05, secondRate: 0.12, secondPointsPct: 0.01, taxesPerYear: 1_999, staging: 1_800 }] as Partial<Deal>[])
                cases.push({ ...newDeal(), addCushion: null, loanLength: null, arv, purchasePrice, rehabCost, purchaseLoanPct, rehabLoanPct, maxPctOfArv, ...more });

  it(`${cases.length} houses`, () => {
    const cents = (a: number, b: number) => Math.abs(a - b) < 0.01;
    for (const deal of cases) {
      const { result: r } = dealNumbers(deal);
      const [first] = r.loans;
      const problems = {
        "loan is its two parts": !cents(r.loan, r.purchaseLoan + r.rehabLoan),
        "loan and own money pay for the house and rehab": !cents(r.loan + r.downPayment + r.rehabNotCovered, r.purchasePrice + r.rehab),
        "nothing is below zero": Math.min(r.loan, r.downPayment, r.rehabNotCovered, r.cashNeeded) < -0.001,
        "the lender pays no more than its percent of the price": first.purchaseLoan > r.purchasePrice * deal.purchaseLoanPct! + 0.01,
        "the lender pays no more than its percent of the rehab": first.rehabLoan > r.rehab * deal.rehabLoanPct! + 0.01,
        "the first loan stays under the limit": deal.maxPctOfArv !== null && first.loan > r.arv * deal.maxPctOfArv + 0.01,
        "cash is closing plus after": !cents(r.cashNeeded, r.cashAtClosing + r.cashDuringJob),
        "costs and profit make the sale price": !cents(r.totalCost + r.profit, r.arv),
        // Sale price, less the loan and what is paid from the sale, less the cash put in, is the profit.
        "cash in and out gives the same profit": !cents(r.arv - r.loan - (r.selling - r.preSale) - r.cashNeeded, r.profit),
      };
      const wrong = Object.entries(problems).filter(([, bad]) => bad).map(([name]) => name);
      expect(wrong, JSON.stringify({ arv: deal.arv, price: deal.purchasePrice, rehab: deal.rehabCost, p: deal.purchaseLoanPct, r: deal.rehabLoanPct, max: deal.maxPctOfArv })).toEqual([]);
    }
  });
});

describe("rehab cushion on a typed total", () => {
  it("adds cushion when addCushion is 1", () => {
    const deal: Deal = { ...newDeal(), purchasePrice: 120_000, rehabCost: 55_000, arv: 250_000,
      purchaseLoanPct: 0.9, rehabLoanPct: 0.9, maxPctOfArv: 0.675, loanLength: null,
      addCushion: 1, cushionPct: 0.1 };
    const r = dealNumbers(deal).result;
    near(r.rehab, 60_500);
    near(r.loan, 162_450);
  });
  it("no cushion when addCushion is null", () => {
    const deal: Deal = { ...newDeal(), purchasePrice: 120_000, rehabCost: 55_000, arv: 250_000,
      purchaseLoanPct: 0.9, rehabLoanPct: 0.9, maxPctOfArv: 0.675, loanLength: null,
      addCushion: null };
    const r = dealNumbers(deal).result;
    near(r.rehab, 55_000);
    near(r.loan, 157_500);
  });
});

describe("approved loan amounts", () => {
  it("approved: loan is min(approved, price) + min(approved, rehab)", () => {
    const deal: Deal = { ...newDeal(), purchasePrice: 300_000, rehabCost: 150_000, addCushion: null,
      loanBasis: "approved", approvedPurchaseLoan: 300_000, approvedRehabLoan: 100_000, loanLength: null };
    const r = dealNumbers(deal).result;
    near(r.loan, 400_000);
    near(r.downPayment, 0);
    near(r.rehabNotCovered, 50_000);
  });
  it("approved: loan is capped at the actual price", () => {
    const deal: Deal = { ...newDeal(), purchasePrice: 280_000, rehabCost: 150_000, addCushion: null,
      loanBasis: "approved", approvedPurchaseLoan: 300_000, approvedRehabLoan: 100_000, loanLength: null };
    const r = dealNumbers(deal).result;
    near(r.loan, 380_000);
  });
});

describe("loan length and extension fee", () => {
  // base loan = 437,500; new formula: loan × (feePct / loanLength) × extraMonths
  it("adds the fee when months held exceeds loan length", () => {
    const deal: Deal = { ...base, months: 8, loanLength: 6, extensionFeePct: 0.01 };
    const r = dealNumbers(deal).result;
    near(r.extensionFee, 437_500 * 0.01 / 6 * 2); // 1,458.33
    near(r.cashNeeded, r.cashAtClosing + r.cashDuringJob);
  });
  it("7 months over a 6-month loan adds one month of fee", () => {
    const deal: Deal = { ...base, months: 7, loanLength: 6, extensionFeePct: 0.01 };
    near(dealNumbers(deal).result.extensionFee, 437_500 * 0.01 / 6); // 729.17
  });
  it("no fee when months equals loan length", () => {
    const deal: Deal = { ...base, months: 6, loanLength: 6, extensionFeePct: 0.01 };
    near(dealNumbers(deal).result.extensionFee, 0);
  });
  it("no fee when loanLength is null", () => {
    const deal: Deal = { ...base, months: 8, loanLength: null };
    near(dealNumbers(deal).result.extensionFee, 0);
  });
});

describe("insurance paid at closing", () => {
  const insBase: Deal = {
    ...newDeal(),
    addCushion: null, loanLength: null,
    arv: 825_000, purchasePrice: 325_000, rehabCost: 145_000, months: 7,
    purchaseLoanPct: 0.9, rehabLoanPct: 1, maxPctOfArv: 0.65, pointsPct: 0.02, annualRate: 0.13,
    titlePct: 0.02, titleBase: "loanAmount", draws: null, feePerDraw: null,
    insurancePerYear: 12_000,
  };
  it("when on, moves first 6 months of insurance to cashAtClosing", () => {
    const off = dealNumbers({ ...insBase, insuranceAtClosing: null }).result;
    const on = dealNumbers({ ...insBase, insuranceAtClosing: 1 }).result;
    const prepaid = 12_000 / 12 * 6; // 6,000
    near(on.cashAtClosing, off.cashAtClosing + prepaid);
    near(on.cashDuringJob, off.cashDuringJob - prepaid);
    near(on.cashNeeded, off.cashNeeded); // total unchanged
    near(on.profit, off.profit);         // total cost unchanged
  });
  it("caps at months held when fewer than 6", () => {
    const short = { ...insBase, months: 4, insuranceAtClosing: 1 as const };
    const r = dealNumbers(short).result;
    near(r.insuranceAtClosing, 12_000 / 12 * 4); // 4,000
  });
});

describe("two real deals", () => {
  // Deal 1: approved basis, 1.5 pts, 7 months, 5k insurance, 2.5% title of price
  const deal1: Deal = {
    ...newDeal(),
    arv: 625_000, purchasePrice: 315_000, rehabCost: 160_000, months: 7,
    loanBasis: "approved", approvedPurchaseLoan: 283_500, approvedRehabLoan: 132_000,
    pointsPct: 0.015, annualRate: 0.13,
    insurancePerYear: 5_000, insuranceAtClosing: 1,
    addCushion: null, draws: null, feePerDraw: null, loanLength: null,
    concessionPct: null, agentPct: 0.05,
  };
  it("deal 1 — cashAtClosing and cashNeeded without extension fee", () => {
    const r = dealNumbers(deal1).result;
    near(r.loan, 415_500);
    near(r.cashAtClosing, 48_107.50);
    near(r.cashNeeded, 108_032.92);
  });
  it("deal 1 — extension fee adds 692.50 for 1 month past the loan length", () => {
    const r = dealNumbers({ ...deal1, loanLength: 6, extensionFeePct: 0.01 }).result;
    near(r.extensionFee, 415_500 * 0.01 / 6); // 692.50
    near(r.cashNeeded, 108_725.42);
  });

  // Deal 2: approved basis, 2 pts, 6 months, 6k insurance, 5% agents
  const deal2: Deal = {
    ...newDeal(),
    arv: 750_000, purchasePrice: 355_000, rehabCost: 215_000, months: 6,
    loanBasis: "approved", approvedPurchaseLoan: 319_500, approvedRehabLoan: 187_000,
    pointsPct: 0.02, annualRate: 0.13,
    insurancePerYear: 6_000, insuranceAtClosing: 1,
    addCushion: null, draws: null, feePerDraw: null,
    agentPct: 0.05, concessionPct: null,
  };
  it("deal 2 — cashAtClosing, cashNeeded and profit", () => {
    const r = dealNumbers(deal2).result;
    near(r.loan, 506_500);
    near(r.cashAtClosing, 57_505);
    near(r.cashNeeded, 118_427.50);
    near(r.profit, 87_572.50);
  });
});

describe("target as percent of sale price", () => {
  it("max offer produces 15 percent of the sale price", () => {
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
    expect(maxOffer).toBe(346_000);
    near(atMaxOffer!.profit, 620_000 * 0.15); // 93,000
  });
});
