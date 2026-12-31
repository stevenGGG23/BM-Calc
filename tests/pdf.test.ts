import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { dealNumbers, type Deal } from "@/lib/deal";
import { buildReport, printable, reportName } from "@/lib/pdf";
import type { Stage } from "@/lib/progress";
import { exampleDeal, newDeal } from "@/lib/saved-deal";
import { spreadsheetHouse } from "./fixtures";

const logo = new Uint8Array(readFileSync("public/logo/logo-horizontal-white.png"));

/** Everything written on each page. */
function pages(deal: Deal, stages?: Stage[]): string[] {
  const doc = buildReport(deal, dealNumbers(deal), logo, stages);
  const { pages: drawn } = doc.internal as unknown as { pages: string[][] };
  return drawn.slice(1).map((page) =>
    [...page.join("\n").matchAll(/\((.*?)(?<!\\)\) Tj/g)].map(([, text]) => text.replace(/\\(.)/g, "$1")).join("\n"),
  );
}

describe("the PDF report", () => {
  it("has the numbers from all three calculators", () => {
    const deal: Deal = { ...spreadsheetHouse, address: "12 Oak St", sqft: 1_500, rehabFrom: "list", rehabItems: { roof: 12_500, cabinets: 14_000 }, notes: "Corner lot.\nNew roof." };
    const text = pages(deal).join("\n");
    for (const part of [
      "12 Oak St", "Purchase and deal analysis", "Returns and key numbers", "Cash at closing", "Cash after closing", "Max offer for a 15% return",
      "If things go wrong", "Financing detail", "Holding costs detail", "Buying costs detail", "Selling costs detail", "Offer suggestions", "Map of the whole flip",
      "Property and project", "Rehab estimate", "Rehab: kitchen", "Cabinets", "$14,000", "Description and notes", "Corner lot.", "How each number is worked out",
      "M&B Development", "Bishoy 615-336-9846", "Mark 615-554-1033", "Estimates only.",
    ]) expect(text, part).toContain(part);
    expect(text).not.toMatch(/&amp;|Renovations/);
  });

  it("has the progress with the date of each stage, and nothing about it without stages", () => {
    const stages: Stage[] = [{ id: "a", name: "Demo", worth: 10, date: "2026-03-15", note: "Two loads" }, { id: "b", name: "Framing", worth: 30, date: "", note: "" }];
    const text = pages(spreadsheetHouse, stages).join("\n");
    for (const part of ["Progress", "25% done", "Demo", "Two loads", "Mar 15, 2026", "Framing", "Not done"]) expect(text, part).toContain(part);
    expect(pages(spreadsheetHouse, []).join("\n")).not.toContain("Not done");
  });

  it("has the checklist only when something is filled in, and says what the target is a percent of", () => {
    expect(pages(spreadsheetHouse).join("\n")).not.toContain("Before you offer");
    const text = pages({ ...spreadsheetHouse, checkFloodZone: "problem", targetKind: "salePrice" }).join("\n");
    for (const part of ["Before you offer", "Not in a flood zone", "Problem", "15% of the sale price"]) expect(text, part).toContain(part);
  });

  it("shows the headline figures", () => {
    const [first, ...rest] = pages(spreadsheetHouse);
    for (const figure of ["$44,170", "7.0%", "$111,080", "$290,000"]) expect(first).toContain(figure);
    // The ring around the profit is a color, never a verdict in words.
    expect(first).not.toMatch(/not worth it|deal$/im);
    expect(first).toContain(`Page 1 of ${rest.length + 1}`);
  });

  it("rates six offers, and says how", () => {
    const [first] = pages(exampleDeal());
    for (const part of ["Offer suggestions", "70%", "$201,900", "$65,483", "Great", "Very good", "75%", "$221,350", "Fair", "a 15% return"]) expect(first).toContain(part);
  });

  it("draws a map of every flip, with only the boxes that apply", () => {
    /** The words in the map, from its title to the table after it. */
    const map = (change: Partial<Deal>) => pages({ ...exampleDeal(), ...change }).join("\n").split("Map of the whole flip")[1].split("If things go wrong")[0];
    const usual = map({});
    for (const part of [
      "The lender puts in", "$254,900", "You put in", "$47,582", "1. Buy the house", "2. Fix it up", "3. Hold it 5 months", "4. Sell it", "$389,000",
      "Selling costs", "$24,340", "Loan paid back", "Your cash back", "Net profit", "$62,178", "19.0% return",
    ]) expect(usual, part).toContain(part);
    expect(usual).not.toMatch(/good deal/i);

    const allCash = map({ loanBasis: "none" });
    expect(allCash).not.toMatch(/lender|Loan paid back|Interest|Draw fees/);
    expect(allCash).toContain("Net profit");

    const loss = map({ arv: 300_000 });
    expect(loss).toContain("Net loss");
    expect(loss).toContain("part of your cash does not come back");
    expect(map({ arv: 120_000, maxPctOfArv: null })).toContain("You also owe");
  });

  it("works halfway through, and never shows NaN or Infinity", () => {
    const halfway: Partial<Deal>[] = [{}, { arv: 675_000 }, { purchasePrice: 330_000 }, { rehabFrom: "list", rehabItems: { roof: 1 } }, { arv: 1, purchasePrice: 1e12 }];
    for (const change of halfway) {
      const text = pages({ ...newDeal(), ...change }).join("\n");
      expect(text).toContain("House flip report");
      expect(text).not.toMatch(/NaN|Infinity|undefined|null/);
    }
  });

  it("splits long notes over pages instead of running off the paper", () => {
    const notes = Array.from({ length: 90 }, (_, i) => `Note ${i + 1}`).join("\n").slice(0, 2_000);
    const text = pages({ ...spreadsheetHouse, notes });
    expect(text.length).toBeGreaterThan(3);
    expect(text.join("\n")).toContain("Note 90");
  });

  it("swaps letters the PDF font does not have, and names the file after the address", () => {
    expect(printable("Bob\u2019s \u201cbig\u201d plan \u2013 caf\u00e9 \u4e2d")).toBe(`Bob's "big" plan - caf\u00e9 ?`);
    expect(reportName({ ...newDeal(), address: "12 Oak St., Unit #4" })).toBe("house-flip-report-12-oak-st-unit-4.pdf");
    expect(reportName(newDeal())).toBe("house-flip-report.pdf");
  });
});
