import { describe, expect, it } from "vitest";
import {
  calcFlip, calcMaxOffer, calcWhatIf, emptyFlip, emptyLoan, seventyPercentRule, type FlipInput,
} from "@/lib/calc";
import { dealA, dealB } from "./fixtures";

/** Fails on NaN or Infinity anywhere inside a result. */
function expectFinite(value: unknown, path = "result"): void {
  if (typeof value === "number") expect(Number.isFinite(value), `${path} is ${value}`).toBe(true);
  else if (value && typeof value === "object")
    for (const [key, child] of Object.entries(value)) expectFinite(child, `${path}.${key}`);
}

const bad = [0, -1, -250_000, NaN, Infinity, -Infinity, 1e300, undefined, null] as unknown as number[];

/** Copies of `source`, each with one number (at any depth) swapped for `value`. */
function* swapEach<T>(source: T, value: number): Generator<T> {
  for (const key of Object.keys(source as object) as (keyof T)[]) {
    const child = source[key];
    if (typeof child === "number") yield { ...source, [key]: value };
    else if (child && typeof child === "object")
      for (const next of swapEach(child, value))
        yield (Array.isArray(source) ? Object.assign([...source], { [key]: next }) : { ...source, [key]: next }) as T;
  }
}

function checkFlip(input: FlipInput) {
  expectFinite(calcFlip(input));
  expectFinite(calcWhatIf(input));
  expectFinite(calcMaxOffer(input, { kind: "returnOnCost", value: 0.15 }));
}

const drawn: FlipInput = { ...dealB, rehabMonths: 2, loans: [{ ...dealB.loans[0], interestOn: "drawn" }] };

describe("empty, zero and negative inputs", () => {
  it("empty forms", () => {
    checkFlip(emptyFlip);
    checkFlip({ ...emptyFlip, loans: [emptyLoan] });
    expect(calcFlip(emptyFlip).returnOnCost).toBeNull();
    expectFinite(seventyPercentRule(NaN, -1));
  });

  it.each(bad)("each flip field set to %s", (value) => {
    for (const deal of [dealA, dealB, drawn]) for (const input of swapEach(deal, value)) checkFlip(input);
  });

  it.each(bad)("each what-if and target field set to %s", (value) => {
    for (const change of swapEach({ salePriceDropPct: 0.1, rehabOverrunPct: 0.2, extraMonths: 3 }, value))
      expectFinite(calcWhatIf(dealA, change));
    expectFinite(calcMaxOffer(dealA, { kind: "profit", value }));
  });

  it("selling costs of 100 percent have no break-even price", () => {
    expect(calcFlip({ ...dealA, agentPct: 1 }).breakEvenSalePrice).toBeNull();
  });
});
