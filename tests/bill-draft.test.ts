import { describe, expect, it } from "vitest";
import { copyOf, draftOf, needsDetails, newDraft, readDraft, typedTooMuch, withCell, type BillDraft, type Column } from "@/lib/bill-draft";
import { moneyCents } from "@/lib/cents";
import { billMath } from "@/lib/expenses";
import { attempts, kindOf } from "@/lib/receipt-files";
import { billA, billB, billC, billD, book } from "./expense-fixtures";

const today = "2026-12-26";
const draft = (change: Partial<BillDraft>): BillDraft => ({ ...newDraft({ bills: [] }, today), vendorName: "Home Depot", ...change });
const read = (change: Partial<BillDraft>) => {
  const found = readDraft(draft(change));
  if ("problem" in found) throw new Error(found.problem);
  return found.bill;
};
const problem = (change: Partial<BillDraft>) => (readDraft(draft(change)) as { problem?: string }).problem;

describe("a new bill", () => {
  it("is paid in full unless told otherwise, so a store receipt is one step", () => {
    const bill = read({ total: "437.90" });
    expect(bill.payments).toMatchObject([{ cents: 43_790, date: today }]);
    expect(billMath(bill).stillOwe).toBe(0);
  });
  it("percent now, rest when done", () => {
    const bill = read({ total: "6,000", plan: "percent", percent: "80" });
    expect(billMath(bill)).toMatchObject({ paid: 480_000, stillOwe: 120_000 });
  });
  it("not paid yet, and a bill of nothing", () => {
    expect(read({ total: "50", plan: "later" }).payments).toEqual([]);
    expect(read({ total: "0" }).payments).toEqual([]);
  });
  it("starts the way the last one was paid", () => {
    expect(newDraft({ bills: [billB] }, today).first).toMatchObject({ method: "Card", detail: "Blue card", draw: "" });
    expect(newDraft({ bills: [billA] }, today).first).toMatchObject({ method: "Zelle", draw: "1" });
    // The next check has another number.
    expect(newDraft({ bills: [{ ...billD, payments: [billD.payments[0]] }] }, today).first).toMatchObject({ method: "Check", detail: "" });
  });
  it("says in words what is missing", () => {
    expect(problem({ total: "" })).toContain("total of the bill");
    expect(problem({ total: "5", vendorName: " " })).toContain("store or sub");
    expect(problem({ total: "5", date: "2026-02-31" })).toContain("date");
    expect(problem({ total: "5", plan: "percent", percent: "120" })).toContain("percent");
    const { first } = draft({});
    expect(problem({ total: "5", first: { ...first, method: "Card", detail: "4242 4242 4242 4242" } })).toContain("Never type a full card number");
    expect(problem({ total: "5", first: { ...first, draw: "x" } })).toContain("draw");
    expect(problem({ total: "5", refunds: [{ ...first, amount: "6" }] })).toContain("more than the bill");
  });
});

describe("a saved bill", () => {
  it("comes back exactly as it was", () => {
    for (const bill of [billA, billB, billC, billD]) {
      const found = readDraft(draftOf(book, bill, today));
      expect(found).toMatchObject({ bill: { id: bill.id, revision: 1, cents: bill.cents, payments: bill.payments, refunds: bill.refunds, category: bill.category } });
    }
  });
  it("warns when the payments are more than the bill", () => {
    expect(typedTooMuch(draftOf(book, billA, today))).toBe(0);
    expect(typedTooMuch({ ...draftOf(book, billA, today), total: "4,000" })).toBe(80_000);
  });
  it("a copy is a new bill, without the payments", () => {
    const copy = copyOf(book, billD, today);
    expect(copy).toMatchObject({ revision: 0, date: today, vendorName: "Ace Roofing", total: "8,500", payments: [], plan: "full" });
    expect(copy.id).not.toBe(billD.id);
  });
});

describe("files", () => {
  const bytes = (text: string) => Uint8Array.from(text, (letter) => letter.charCodeAt(0));
  it("are known by what is in them", () => {
    expect(kindOf(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(kindOf(bytes("\u0089PNG\r\n\u001a\n"))).toBe("image/png");
    expect(kindOf(bytes("%PDF-1.7"))).toBe("application/pdf");
    expect(kindOf(bytes("\0\0\0\u0018ftypheic"))).toBe("image/heic");
    for (const other of ["<html>", "", "GIF89a", "\0\0\0\u0018ftypmp42"]) expect(kindOf(bytes(other)), other).toBeNull();
  });
  it("photos never grow, and long receipts keep a readable width", () => {
    expect(attempts(800, 600)[0]).toMatchObject({ width: 800, height: 600 });
    const [phone] = attempts(3024, 4032);
    expect(phone.width).toBeGreaterThan(1500);
    const [long] = attempts(1200, 9000);
    expect(long.width).toBeGreaterThan(650);
  });
});

describe("a cell of the table", () => {
  const fresh = newDraft(book, today).first;
  const change = (bill: typeof billA, column: Column, typed: string) => withCell(draftOf(book, bill, today), column, typed, fresh);
  const one = { ...billA, payments: billA.payments.slice(0, 1), refunds: [] };
  const none = { ...one, payments: [] };

  it("changes one payment, and never a list of them", () => {
    expect(change(one, "paid", "12.50")).toMatchObject({ payments: [{ id: one.payments[0].id, amount: "12.50" }] });
    expect(change(billD, "paid", "12.50")).toHaveProperty("problem");
    expect(needsDetails(billD, "paid")).toBe(true);
    expect(needsDetails(one, "paid")).toBe(false);
  });

  it("starts the first payment, and does not take one off", () => {
    expect(change(none, "paid", "40")).toMatchObject({ payments: [{ amount: "40", date: today }] });
    expect(change(none, "paid", "0")).toMatchObject({ payments: [] });
    expect(change(one, "paid", "")).toHaveProperty("problem");
  });

  it("pays a part of a new bill, and nothing when it is left empty", () => {
    const paid = (paidNow: string) => {
      const read = readDraft({ ...newDraft(book, today), vendorName: "Ace", total: "100", plan: "part", paidNow });
      return "bill" in read ? read.bill.payments.map(({ cents }) => cents) : read.problem;
    };
    expect([paid("30"), paid(""), paid("0")]).toEqual([[3_000], [], []]);
    expect(paid("abc")).toContain("what is paid now");
  });

  it("shows cents on every amount", () => {
    expect([0, 5, 123_400, -2_050].map(moneyCents)).toEqual(["$0.00", "$0.05", "$1,234.00", "-$20.50"]);
  });
});
