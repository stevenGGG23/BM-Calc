import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { dealNumbers, type Deal } from "@/lib/deal";
import { buildReport, printable, reportName } from "@/lib/pdf";
import { exampleDeal, newDeal } from "@/lib/saved-deal";

const logo = new Uint8Array(readFileSync("public/logo/logo-horizontal-white.png"));

/** Everything written on each page. */
function pages(deal: Deal): string[] {
  const doc = buildReport(deal, dealNumbers(deal), logo);
  const { pages: drawn } = doc.internal as unknown as { pages: string[][] };
  return drawn.slice(1).map((page) =>
    [...page.join("\n").matchAll(/\((.*?)(?<!\\)\) Tj/g)].map(([, text]) => text.replace(/\\(.)/g, "$1")).join("\n"),
  );
}

describe("the PDF report", () => {
  it("has the numbers from all three calculators", () => {
    const deal: Deal = { ...exampleDeal(), address: "12 Oak St", sqft: 1_500, rehabFrom: "list", rehabItems: { roof: 12_500, cabinets: 14_000 }, notes: "Corner lot.\nNew roof." };
    const text = pages(deal).join("\n");
    for (const part of [
      "12 Oak St", "Purchase and deal analysis", "Returns and key numbers", "Cash at closing", "Cash after closing", "Max offer for a 15% return",
      "If things go wrong", "Financing detail", "Holding costs detail", "Buying costs detail", "Selling costs detail", "Offer guide",
      "Property and project", "Rehab estimate", "Rehab: kitchen", "Cabinets", "$14,000", "Description and notes", "Corner lot.", "How each number is worked out",
      "Bishoy 615-336-9846", "Mark 615-554-1033", "Estimates only.",
    ]) expect(text, part).toContain(part);
  });

  it("shows the headline figures", () => {
    const [first, ...rest] = pages(exampleDeal());
    for (const figure of ["$44,170", "7.0%", "$111,080", "$290,000"]) expect(first).toContain(figure);
    expect(first).toContain(`Page 1 of ${rest.length + 1}`);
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
    const text = pages({ ...exampleDeal(), notes });
    expect(text.length).toBeGreaterThan(3);
    expect(text.join("\n")).toContain("Note 90");
  });

  it("swaps letters the PDF font does not have, and names the file after the address", () => {
    expect(printable("Bob\u2019s \u201cbig\u201d plan \u2013 caf\u00e9 \u4e2d")).toBe(`Bob's "big" plan - caf\u00e9 ?`);
    expect(reportName({ ...newDeal(), address: "12 Oak St., Unit #4" })).toBe("house-flip-report-12-oak-st-unit-4.pdf");
    expect(reportName(newDeal())).toBe("house-flip-report.pdf");
  });
});
