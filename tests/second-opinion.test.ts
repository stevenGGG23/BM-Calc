import { describe, expect, it } from "vitest";
import type { Deal } from "@/lib/deal";
import { dealNumbers, loanBases } from "@/lib/deal";
import { newDeal, readDeal } from "@/lib/saved-deal";

const v = (value: number | null | undefined) => Math.max(0, value ?? 0);

function dice(seed: number) {
  return () => {
    seed = (seed * 1_664_525 + 1_013_904_223) % 4_294_967_296;
    return seed / 4_294_967_296;
  };
}

function house(roll: () => number): Deal {
  const pick = <T,>(list: readonly T[]) => list[Math.floor(roll() * list.length)];
  const money = (low: number, high: number) => Math.round(low + roll() * (high - low));
  const maybe = (value: number) => (roll() < 0.25 ? null : value);
  const pct = (high: number) => Math.round(roll() * high * 1000) / 1000;
  return {
    ...newDeal(),
    arv: money(80_000, 1_200_000), purchasePrice: money(20_000, 700_000), months: pick([0, 1, 3, 4.5, 6, 7, 9, 14]),
    rehabFrom: pick(["total", "list"] as const), rehabCost: maybe(money(0, 300_000)), cushionPct: maybe(pct(0.25)),
    addCushion: pick([null, null, 0, 1]),
    rehabItems: { roof: maybe(money(0, 40_000)), hvac: maybe(money(0, 20_000)), cabinets: maybe(money(0, 45_000) + 0.37) },
    loanBasis: pick(loanBases), purchaseLoanPct: pick([null, 0, 0.1, 0.85, 0.9, 1]), rehabLoanPct: pick([null, 0, 0.1, 0.5, 0.9, 1]),
    loanPct: maybe(pct(1)), loanAmount: maybe(money(0, 900_000)),
    approvedPurchaseLoan: maybe(money(0, 600_000)), approvedRehabLoan: maybe(money(0, 250_000)),
    maxPctOfArv: pick([null, 0.65, 0.675, 0.7, 0.75]),
    pointsPct: maybe(pct(0.04)), annualRate: maybe(pct(0.16)), interestOn: pick(["full", "drawn"] as const), draws: pick([null, 0, 1, 3, 5, 8]),
    feePerDraw: maybe(money(0, 400)), rehabMonths: pick([null, 2, 4, 12]), lenderFees: maybe(money(0, 3_000)),
    loanLength: pick([null, null, 5, 6, 8, 12]), extensionFeePct: maybe(pct(0.02)),
    insuranceAtClosing: pick([null, null, 1]),
    secondPct: pick([null, null, 0.05, 0.1]), secondPointsPct: maybe(pct(0.03)), secondRate: maybe(pct(0.2)),
    thirdPct: pick([null, null, null, 0.05]), thirdPointsPct: maybe(pct(0.03)), thirdRate: maybe(pct(0.2)),
    taxesPerYear: maybe(money(0, 12_000)), insurancePerYear: maybe(money(0, 6_000)), hoaPerMonth: maybe(money(0, 300)), gasPerMonth: maybe(money(0, 200)),
    waterPerMonth: maybe(money(0, 100)), electricPerMonth: maybe(money(0, 250)), otherUtilitiesPerMonth: maybe(money(0, 90)), otherPerMonth: maybe(money(0, 200)),
    titleFixed: maybe(money(0, 2_000)), titlePct: maybe(pct(0.03)), titleBase: pick(["purchasePrice", "loanAmount"] as const), escrow: maybe(money(0, 900)),
    recording: maybe(money(0, 300)), otherBuying: maybe(money(0, 2_000)),
    agentPct: maybe(pct(0.07)), concessionPct: maybe(pct(0.04)), transferPct: maybe(pct(0.01)), staging: maybe(money(0, 5_000)), marketing: maybe(money(0, 1_500)),
    warranty: maybe(money(0, 800)), sellingEscrow: maybe(money(0, 900)), sellingRecording: maybe(money(0, 200)), otherSelling: maybe(money(0, 2_000)),
    targetKind: pick(["returnOnCost", "profit", "salePrice"] as const), targetReturn: pick([0.1, 0.15, 0.2]), targetProfit: pick([20_000, 60_000, 90_000]),
  };
}

function byHand(d: Deal) {
  const list = Object.values(d.rehabItems).reduce<number>((all, cost) => all + v(cost), 0);
  const listTotal = list * (1 + v(d.cushionPct));
  const typedTotal = v(d.rehabCost) * (d.addCushion != null && d.addCushion > 0 ? (1 + v(d.cushionPct)) : 1);
  const rehab = d.rehabFrom === "list" ? listTotal : typedTotal;
  const price = v(d.purchasePrice), arv = v(d.arv), months = v(d.months);

  let house = 0, work = 0;
  const cap = d.maxPctOfArv === null ? Infinity : arv * v(d.maxPctOfArv);
  const spread = (total: number, workFirst: boolean) => {
    const sum = Math.min(total, cap, price + rehab);
    if (workFirst && total <= cap) { work = Math.min(sum, rehab); house = sum - work; }
    else { house = workFirst ? Math.min(Math.max(0, total - rehab), cap, price) : Math.min(sum, price); work = Math.min(rehab, sum - house); house = Math.min(price, sum - work); }
  };
  if (d.loanBasis === "purchaseAndRehab" || d.loanBasis === "purchasePlusRehab") {
    const [a, b] = d.loanBasis === "purchaseAndRehab" ? [v(d.purchaseLoanPct), v(d.rehabLoanPct)] : [v(d.loanPct), v(d.loanPct)];
    house = Math.min(price * a, cap); work = Math.min(rehab * b, cap - house);
  } else if (d.loanBasis === "purchasePrice") house = Math.min(price * v(d.loanPct), cap);
  else if (d.loanBasis === "arv") spread(arv * v(d.loanPct), true);
  else if (d.loanBasis === "amount") spread(v(d.loanAmount), false);
  else if (d.loanBasis === "approved") {
    house = Math.min(v(d.approvedPurchaseLoan), price);
    work = Math.min(v(d.approvedRehabLoan), rehab);
  }
  return { rehab, price, arv, months, house, work };
}

const near = (a: number, b: number) => Math.abs(a - b) < 0.01;
const COUNT = 40_000;

describe("a second opinion", () => {
  it(`agrees to the cent on ${COUNT.toLocaleString("en-US")} houses`, () => {
    const roll = dice(20261230);
    const wrong: Record<string, { times: number; house: string }> = {};
    const check = (name: string, ok: boolean, d: Deal, more = "") => {
      if (ok) return;
      wrong[name] ??= { times: 0, house: `${more} ${JSON.stringify(d)}` };
      wrong[name].times++;
    };
    for (let i = 0; i < COUNT; i++) {
      const d = house(roll);
      const { result: r, whatIf, maxOffer, target, atMaxOffer } = dealNumbers(d);
      const hand = byHand(d);
      check("rehab", near(r.rehab, hand.rehab), d);
      const first = r.loans[0];
      if (first) {
        check(`first loan total, ${d.loanBasis}`, near(first.loan, hand.house + hand.work), d, `${first.loan} vs ${hand.house + hand.work}`);
        if (!["arv"].includes(d.loanBasis)) check(`first loan split, ${d.loanBasis}`, near(first.purchaseLoan, hand.house), d, `${first.purchaseLoan} vs ${hand.house}`);
      }

      const terms = [[d.pointsPct, d.annualRate], [d.secondPct ? d.secondPointsPct : d.thirdPointsPct, d.secondPct ? d.secondRate : d.thirdRate], [d.thirdPointsPct, d.thirdRate]];
      let points = 0, interest = 0;
      r.loans.forEach((loan, n) => {
        points += loan.loan * v(terms[n][0]);
        const rate = v(terms[n][1]) / 12;
        const draws = Math.floor(v(d.draws));
        if (n === 0 && d.interestOn === "drawn" && draws > 0) {
          interest += loan.purchaseLoan * rate * hand.months;
          const workMonths = Math.min(v(d.rehabMonths ?? d.months), hand.months);
          for (let k = 1; k <= draws; k++) interest += (loan.rehabLoan / draws) * rate * (hand.months - (workMonths * k) / draws);
        } else interest += loan.loan * rate * hand.months;
      });
      const drawFees = first && first.rehabLoan > 0 ? Math.floor(v(d.draws)) * v(d.feePerDraw) : 0;
      const lender = first ? v(d.lenderFees) : 0;
      const holding = hand.months * ((v(d.taxesPerYear) + v(d.insurancePerYear)) / 12 + [d.hoaPerMonth, d.gasPerMonth, d.waterPerMonth, d.electricPerMonth, d.otherUtilitiesPerMonth, d.otherPerMonth].reduce<number>((a, b) => a + v(b), 0));
      const buying = v(d.titleFixed) + v(d.titlePct) * (d.titleBase === "loanAmount" ? r.loan : hand.price) + v(d.escrow) + v(d.recording) + v(d.otherBuying);
      const beforeSale = v(d.staging) + v(d.marketing);
      const fromSale = hand.arv * (v(d.agentPct) + v(d.concessionPct) + v(d.transferPct)) + v(d.warranty) + v(d.sellingEscrow) + v(d.sellingRecording) + v(d.otherSelling);
      const extensionFee = d.loanLength !== null && d.loanLength > 0 && hand.months > d.loanLength
        ? r.loan * v(d.extensionFeePct) / d.loanLength * (hand.months - d.loanLength)
        : 0;
      const insAtClosing = v(d.insuranceAtClosing) > 0 ? v(d.insurancePerYear) / 12 * Math.min(6, hand.months) : 0;
      check("points", near(r.points, points), d);
      check("interest", near(r.interest, interest), d, `${r.interest} vs ${interest}`);
      check("extension fee", near(r.extensionFee, extensionFee), d, `${r.extensionFee} vs ${extensionFee}`);
      check("holding", near(r.holding, holding), d); check("buying", near(r.buying, buying), d); check("selling", near(r.selling, beforeSale + fromSale), d);

      const closing = hand.price - r.purchaseLoan + points + lender + buying + insAtClosing;
      const after = hand.rehab - r.rehabLoan + interest + drawFees + holding - insAtClosing + beforeSale + extensionFee;
      check("cash at closing", near(r.cashAtClosing, closing), d);
      check("cash after closing", near(r.cashDuringJob, after), d);
      check("cash needed", near(r.cashNeeded, closing + after), d);
      check("profit", near(r.profit, hand.arv - r.loan - fromSale - (closing + after)), d);
      check("nothing below zero", Math.min(r.loan, r.purchaseLoan, r.rehabLoan, r.downPayment, r.rehabNotCovered, r.cashNeeded) > -0.005, d);
      check("loans never pay for more than the house and rehab", r.purchaseLoan <= hand.price + 0.005 && r.rehabLoan <= hand.rehab + 0.005, d);
      check("limit", d.loanBasis === "approved" || d.maxPctOfArv === null || !first || first.loan <= hand.arv * d.maxPctOfArv + 0.005, d);

      check("a lower sale price never helps", whatIf.salePriceLower.profit <= r.profit + 0.005, d);
      check("a higher rehab never helps", whatIf.rehabHigher.profit <= r.profit + 0.005, d);
      check("more months never help", whatIf.monthsLonger.profit <= r.profit + 0.005, d);
      check("what-if keeps the loan", near(whatIf.allThree.loan, r.loan), d);
      if (maxOffer !== null && atMaxOffer) {
        const reaches = (x: typeof r) => {
          if (target.kind === "profit") return x.profit >= target.value - 0.01;
          if (target.kind === "salePrice") return x.profit >= target.value * x.arv - 0.01;
          return x.profit >= target.value * x.totalCost - 0.01;
        };
        check("max offer reaches the target", maxOffer === 0 || reaches(atMaxOffer), d);
        const above = dealNumbers({ ...d, purchasePrice: maxOffer + 200 }).result;
        if (maxOffer + 200 < hand.arv && (above.drawFees > 0) === (atMaxOffer.drawFees > 0)) check("more than the max offer misses it", !reaches(above), d, String(maxOffer));
      }
      if (i % 20 === 0) check("same after saving", dealNumbers(readDeal(JSON.parse(JSON.stringify(d)))!).result.cashNeeded === r.cashNeeded, d);
    }
    expect(wrong).toEqual({});
  }, 120_000);
});
