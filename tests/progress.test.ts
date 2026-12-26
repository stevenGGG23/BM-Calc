import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { dialed, findContacts, looksLikeTaxId, needsW9, paidIn, subTotals, yearsOf, type Sub, type SubBill } from "@/lib/contacts";
import { buildContactsCsv, buildContactsExcel } from "@/lib/contacts-export";
import { groupBills } from "@/lib/expenses";
import { progressOf, type Stage } from "@/lib/progress";
import { book } from "./expense-fixtures";

const list: [string, number][] = [
  ["Demo", 10], ["Framing", 10], ["Rough plumbing, electrical and HVAC", 15], ["Insulation", 5], ["Drywall", 10], ["Cabinets and tile", 15], ["Paint", 10], ["Flooring", 10],
  ["Fixtures and finish work", 10], ["Final clean and inspection", 5],
];
const stages = (ticked: number): Stage[] => list.map(([name, worth], i) => ({ id: String(i), name, worth, date: i < ticked ? "2026-03-15" : "", note: "" }));

describe("progress", () => {
  it("Demo is 10%, the first five are 50%, all are 100%", () => {
    expect([0, 1, 5, 10].map((ticked) => progressOf(stages(ticked)).words)).toEqual(["0% done. Next: Demo", "10% done. Next: Framing", "50% done. Next: Cabinets and tile", "100% done"]);
  });
  it("counts the worth of what is there, and never says 100% too early", () => {
    expect(progressOf([])).toMatchObject({ percent: 0, words: "No stages yet" });
    expect(progressOf([{ name: "A", worth: 0, date: "" }]).percent).toBe(0);
    expect(progressOf([{ name: "A", worth: 999, date: "2026-01-01" }, { name: "B", worth: 1, date: "" }]).percent).toBe(99);
    expect(progressOf([{ name: "A", worth: 30, date: "" }, { name: "B", worth: 10, date: "2026-01-01" }])).toMatchObject({ percent: 25, next: "A" });
  });
});

const bill = (more: Partial<SubBill>): SubBill => ({ id: "b", house: "h", address: "1 A St", date: "2026-10-01", description: "", cents: 100_000, payments: [], refunds: [], ...more });
const sub = (more: Partial<Sub>): Sub => ({ id: "s", name: "Ray's Plumbing", business: "", trade: "Plumbing", phone: "(615) 555-0142", email: "ray@example.com", note: "", w9: false, w9On: "", bills: [], ...more });

describe("subs", () => {
  const ray = sub({
    bills: [
      bill({ payments: [{ date: "2026-12-31", cents: 30_000 }, { date: "2027-01-01", cents: 20_000 }] }),
      bill({ cents: 5_000, payments: [{ date: "2026-05-05", cents: 5_000 }], refunds: [{ date: "2026-06-06", cents: 1_000, received: true }, { date: "2026-06-07", cents: 500, received: false }] }),
    ],
  });
  it("adds up each year by the day of the payment", () => {
    expect(subTotals(ray, "2026")).toEqual({ paidInYear: 34_000, paidEver: 54_000, stillOwe: 50_000 });
    expect(paidIn(ray.bills[0], "2027")).toBe(20_000);
    expect(yearsOf([ray], "2028")).toEqual(["2028", "2027", "2026"]);
  });
  it("has the same totals as the Expenses tab", () => {
    for (const { id, name } of book.vendors) {
      const tab = groupBills(book, book.bills, "vendor").find((group) => group.name === name)!;
      const own = book.bills.filter(({ vendor }) => vendor === id).map((each) => bill({ ...each, house: "h", address: "" }));
      const { paidEver, stillOwe } = subTotals({ bills: own }, "2026");
      expect({ paidEver, stillOwe }, name).toEqual({ paidEver: tab.paid, stillOwe: tab.stillOwe });
    }
  });
  it("marks someone who was paid without a W-9", () => {
    expect([ray, sub({ ...ray, w9: true }), sub({}), sub({ bills: [bill({})] })].map(needsW9)).toEqual([true, false, false, false]);
  });
  it("finds a name, a phone number typed any way, and a trade", () => {
    const all = [ray, sub({ name: "Ace", trade: "Roofing", phone: "", email: "" })];
    expect([["ray", ""], ["6155550142", ""], ["", "Roofing"], ["ray", "Roofing"]].map(([search, trade]) => findContacts(all, search, trade).length)).toEqual([1, 1, 1, 0]);
    expect(dialed("+1 (615) 555-0142")).toBe("+16155550142");
  });
  it("knows the shape of a Social Security or tax ID number, and leaves phone numbers alone", () => {
    expect(["123-45-6789", "EIN 12-3456789.", "615-555-0142", "(615) 555-0142", "12 Oak St"].map(looksLikeTaxId)).toEqual([true, true, false, false, false]);
  });
  it("downloads say the same as the page", async () => {
    const book = { subs: [ray], lenders: [sub({ name: "=Bank", trade: "Hard money" })], others: [] };
    const csv = buildContactsCsv(book, "2026");
    expect(csv).toContain("340.00,500.00,Yes");
    expect(csv).not.toMatch(/(^|,)=Bank/m);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(await buildContactsExcel(book, "2026"));
    expect(workbook.worksheets.map(({ name }) => name)).toEqual(["Subs", "Bills", "Lenders"]);
    expect(workbook.getWorksheet("Subs")!.getCell("H5").result).toBe(340);
    expect(workbook.getWorksheet("Bills")!.getCell("F6").result).toBe(340);
  });
});
