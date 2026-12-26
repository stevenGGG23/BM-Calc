import { describe, expect, it } from "vitest";
import { centsText, money, percentOf, toCents } from "@/lib/cents";
import {
  billMath, drawTotals, everything, filterBills, findVendor, groupBills, leftInBudget, movements, paymentStatus, shownTotals, similarVendors, sortBills, splitDeposit, totalsOf,
} from "@/lib/expenses";
import { book, billA, billB, billC, billD } from "./expense-fixtures";

describe("the four bills from the spec, with a budget of 20,000", () => {
  it("A: 6,000, paid 4,800, still owe 1,200", () => {
    expect(billMath(billA)).toEqual({ net: 600_000, paid: 480_000, stillOwe: 120_000, refundDue: 0, overpaid: 0 });
    expect(paymentStatus(billA)).toBe("Partly paid");
  });
  it("B: 1,500, paid in full", () => {
    expect(billMath(billB)).toMatchObject({ net: 150_000, paid: 150_000, stillOwe: 0 });
    expect(paymentStatus(billB)).toBe("Paid");
  });
  it("C: 437.90, paid in full, then returned and fully refunded, net 0", () => {
    expect(billMath(billC)).toEqual({ net: 0, paid: 0, stillOwe: 0, refundDue: 0, overpaid: 0 });
    expect(paymentStatus(billC)).toBe("Refunded");
  });
  it("D: 8,500, paid across two draws, still owe 1,000", () => {
    expect(billMath(billD)).toMatchObject({ net: 850_000, paid: 750_000, stillOwe: 100_000 });
    const { draws, noDraw } = drawTotals({ draws: [], bills: [billD] });
    expect(draws.map(({ number, spent }) => [number, spent])).toEqual([[1, 300_000], [2, 450_000]]);
    expect(noDraw).toBe(0);
  });
  it("totals: bills 16,000, paid 13,800, still owe 2,200, left in budget 4,000", () => {
    const totals = totalsOf(book.bills);
    expect(totals).toEqual({ totalBills: 1_600_000, paid: 1_380_000, stillOwe: 220_000, refundDue: 0 });
    expect(leftInBudget(2_000_000, totals.totalBills)).toBe(400_000);
  });
});

describe("one bill", () => {
  const [payment] = billB.payments;
  it("a return waiting for its money lowers the bill, and says what is due back", () => {
    const waiting = { ...billC, refunds: [{ ...billC.refunds[0], received: false }] };
    expect(billMath(waiting)).toEqual({ net: 0, paid: 43_790, stillOwe: 0, refundDue: 43_790, overpaid: 0 });
    expect(paymentStatus(waiting)).toBe("Refund due");
  });
  it("a return on a bill that is not paid yet only lowers what is owed", () => {
    const bill = { ...billB, payments: [], refunds: [{ ...payment, cents: 50_000, received: false }] };
    expect(billMath(bill)).toEqual({ net: 100_000, paid: 0, stillOwe: 100_000, refundDue: 0, overpaid: 0 });
  });
  it("paying too much is seen, and never makes what is owed negative", () => {
    const bill = { ...billB, payments: [payment, { ...payment, id: "again" }] };
    expect(billMath(bill)).toMatchObject({ stillOwe: 0, overpaid: 150_000 });
    expect(paymentStatus(bill)).toBe("Overpaid");
    // It does not hide what is owed on other bills either.
    expect(totalsOf([bill, billA]).stillOwe).toBe(120_000);
  });
  it("percent now, rest when done, always adds up", () => {
    expect(splitDeposit(600_000, 80)).toEqual({ now: 480_000, later: 120_000 });
    for (const cents of [1, 3, 99, 101, 43_790, 99_999_999_999]) for (const percent of [0, 1, 33, 50, 67, 80, 99, 100]) {
      const { now, later } = splitDeposit(cents, percent);
      expect(now + later).toBe(cents);
      expect(Number.isInteger(now) && now >= 0 && later >= 0).toBe(true);
    }
  });
});

describe("whole cents", () => {
  it("reads what people type", () => {
    for (const [typed, cents] of [["1,234.56", 123_456], ["$ 437.9", 43_790], ["8500", 850_000], [".5", 50], ["0", 0], ["19.99", 1_999], ["1.005", null], ["", null], [".", null], ["-5", null], ["12abc", null], ["9999999999999", null]] as const)
      expect(toCents(typed), typed).toBe(cents);
  });
  it("shows cents only when there are some", () => {
    expect([money(120_000), money(43_790), money(-2_005), centsText(1_600_000)]).toEqual(["$1,200", "$437.90", "-$20.05", "16,000"]);
    for (const cents of [0, 1, 10, 99, 100, 101, 12_345_678]) expect(toCents(centsText(cents))).toBe(cents);
  });
  it("adds a thousand odd amounts without losing a cent", () => {
    const bills = Array.from({ length: 1000 }, (_, i) => ({ ...billB, id: String(i), cents: 1_010, payments: [{ ...billB.payments[0], cents: 1_010 }] }));
    expect(totalsOf(bills)).toMatchObject({ totalBills: 1_010_000, paid: 1_010_000, stillOwe: 0 });
    expect(percentOf(333, 50)).toBe(167);
  });
});

describe("finding things", () => {
  const ids = (change: Partial<typeof everything>) => filterBills(book, { ...everything, ...change }).map(({ id }) => id);
  it("filters by each thing", () => {
    expect(ids({})).toEqual(["A", "B", "C", "D"]);
    expect(ids({ owing: true })).toEqual(["A", "D"]);
    expect(ids({ noReceipt: true })).toEqual(["A", "D"]);
    expect(ids({ draw: 2 })).toEqual(["D"]);
    expect(ids({ draw: "none" })).toEqual(["B", "C"]);
    expect(ids({ category: "plumbing" })).toEqual(["A"]);
    expect(ids({ category: "none" })).toEqual(["C"]);
    expect(ids({ vendor: "hd" })).toEqual(["B", "C"]);
    expect(ids({ status: "Done" })).toEqual(["B", "C"]);
    expect(ids({ method: "Check" })).toEqual(["D"]);
    expect(ids({ from: "2027-01-01" })).toEqual(["D"]);
    expect(ids({ to: "2026-12-31" })).toEqual(["A", "B", "C", "D"]);
  });
  it("searches names, words, notes, amounts and check numbers", () => {
    for (const [search, found] of [["home depot", ["B", "C"]], ["DEPOT tile", ["C"]], ["1042", ["D"]], ["437.9", ["C"]], ["6,000", ["A"]], ["nothing like this", []]] as const) expect(ids({ search }), search).toEqual(found);
  });
  it("totals follow the filter, and one draw counts only what that draw paid", () => {
    const filter = { ...everything, draw: 1 };
    expect(shownTotals(filterBills(book, filter), filter)).toEqual({ totalBills: 1_450_000, paid: 780_000, stillOwe: 220_000, refundDue: 0 });
    const owing = { ...everything, owing: true };
    expect(shownTotals(filterBills(book, owing), owing).paid).toBe(1_230_000);
    const year = { ...everything, from: "2027-01-01", to: "2027-12-31" };
    expect(movements(book.bills, year).map(({ signed }) => signed)).toEqual([325_000]);
  });
  it("sorts", () => {
    const order = (sort: Parameters<typeof sortBills>[2]) => sortBills(book, book.bills, sort).map(({ id }) => id).join("");
    expect([order("newest"), order("oldest"), order("largest"), order("owing"), order("vendor")]).toEqual(["DCBA", "ABCD", "DABC", "ADCB", "DCBA"]);
  });
});

describe("totals by category, sub and draw add up to the whole", () => {
  it.each(["category", "vendor"] as const)("by %s", (by) => {
    const groups = groupBills(book, book.bills, by);
    const add = (field: "totalBills" | "paid" | "stillOwe" | "bills") => groups.reduce((sum, group) => sum + group[field], 0);
    expect([add("totalBills"), add("paid"), add("stillOwe"), add("bills")]).toEqual([1_600_000, 1_380_000, 220_000, 4]);
  });
  it("by draw, with what the lender was asked for and sent", () => {
    const { draws, noDraw } = drawTotals(book);
    expect(draws.map(({ spent }) => spent).reduce((sum, spent) => sum + spent, noDraw)).toBe(1_380_000);
    expect(draws[0]).toMatchObject({ number: 1, requested: 800_000, received: 780_000, spent: 780_000 });
  });
});

describe("stores and subs", () => {
  it("knows a name again, however it is typed", () => {
    for (const name of ["home depot", "Home-Depot", " HOME DEPOT ", "the depot"]) expect(findVendor(book.vendors, name)?.id, name).toBe("hd");
    expect(findVendor(book.vendors, "")).toBeUndefined();
    expect(findVendor(book.vendors, "Lowes")).toBeUndefined();
  });
  it("asks about names that may be the same", () => {
    for (const name of ["HD", "Home Dept", "Home Depot #0712", "Hoem Depot"]) expect(similarVendors(book.vendors, name).map(({ id }) => id), name).toEqual(["hd"]);
    for (const name of ["Lowes", "Joe", "H", "Paint"]) expect(similarVendors(book.vendors, name), name).toEqual([]);
  });
});
