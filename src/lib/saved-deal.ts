import { example, startingRates } from "@/config/defaults";
import { rehabItemIds } from "@/config/rehab-items";
import { loanBases, type Deal, type Num } from "./deal";
import { dayText } from "./format";

/**
 * Starting numbers, and reading saved ones back safely.
 *
 * Saved data can be old, edited by hand or damaged, so nothing in it is trusted: every field is checked,
 * and any that is missing comes back blank. That is also how older saves pick up newly added fields.
 */
const blankDeal: Deal = {
  address: "",
  beds: null,
  baths: null,
  sqft: null,
  units: null,
  occupied: "",
  evaluator: "",
  closingDate: "",
  exitPlan: "",
  notes: "",
  arv: null,
  asIsValue: null,
  purchasePrice: null,
  months: null,
  rehabFrom: "total",
  rehabCost: null,
  rehabItems: {},
  cushionPct: null,
  addCushion: null,
  taxesPerYear: null,
  insurancePerYear: null,
  hoaPerMonth: null,
  gasPerMonth: null,
  waterPerMonth: null,
  electricPerMonth: null,
  otherUtilitiesPerMonth: null,
  otherPerMonth: null,
  loanBasis: "purchaseAndRehab",
  purchaseLoanPct: null,
  rehabLoanPct: null,
  loanPct: null,
  loanAmount: null,
  maxPctOfArv: null,
  pointsPct: null,
  annualRate: null,
  interestOn: "full",
  draws: null,
  feePerDraw: null,
  rehabMonths: null,
  secondPct: null,
  secondPointsPct: null,
  secondRate: null,
  thirdPct: null,
  thirdPointsPct: null,
  thirdRate: null,
  lenderFees: null,
  approvedPurchaseLoan: null,
  approvedRehabLoan: null,
  loanLength: null,
  extensionFeePct: null,
  insuranceAtClosing: null,
  titleFixed: null,
  titlePct: null,
  titleBase: "purchasePrice",
  escrow: null,
  recording: null,
  otherBuying: null,
  agentPct: null,
  concessionPct: null,
  transferPct: null,
  staging: null,
  marketing: null,
  warranty: null,
  sellingEscrow: null,
  sellingRecording: null,
  otherSelling: null,
  checkFloodZone: "",
  checkHistoric: "",
  checkRoad: "",
  checkStructure: "",
  checkSqft: "",
  checkComps: "",
  checkWalked: "",
  checkLender: "",
  targetKind: "returnOnCost",
  targetReturn: null,
  targetProfit: null,
  defaults: [],
};

/** A blank house, with the usual rates filled in. */
export function newDeal(): Deal {
  const defaults = Object.entries(startingRates).filter(([, value]) => typeof value === "number");
  return { ...blankDeal, ...startingRates, defaults: defaults.map(([name]) => name) };
}

/** The example house, closing a month from today. */
export function exampleDeal(): Deal {
  const today = new Date();
  const closing = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 30);
  return { ...blankDeal, ...startingRates, ...example, closingDate: dayText(closing) };
}

/** Nothing about a house has been typed in yet. */
export function isBlank({ arv, purchasePrice, rehabCost, rehabItems }: Deal): boolean {
  return [arv, purchasePrice, rehabCost, ...Object.values(rehabItems)].every((value) => value === null);
}

/** At least one checklist item has been marked. */
export function checklistFilled(deal: Deal): boolean {
  const fields = ["checkFloodZone", "checkHistoric", "checkRoad", "checkStructure", "checkSqft", "checkComps", "checkWalked", "checkLender"] as const;
  return fields.some((f) => deal[f] !== "");
}

// ---------------------------------------------------------------- reading back

/** The allowed answers for each field that is a choice. The first one is used when the saved one makes no sense. */
const choices: Partial<Record<keyof Deal, readonly string[]>> = {
  occupied: ["", "Yes", "No"],
  rehabFrom: ["total", "list"],
  loanBasis: loanBases,
  interestOn: ["full", "drawn"],
  titleBase: ["purchasePrice", "loanAmount"],
  targetKind: ["returnOnCost", "profit", "salePrice"],
  checkFloodZone: ["", "good", "problem"],
  checkHistoric: ["", "good", "problem"],
  checkRoad: ["", "good", "problem"],
  checkStructure: ["", "good", "problem"],
  checkSqft: ["", "good", "problem"],
  checkComps: ["", "good", "problem"],
  checkWalked: ["", "good", "problem"],
  checkLender: ["", "good", "problem"],
};
const longest: Partial<Record<keyof Deal, number>> = { closingDate: 10, notes: 2_000 };

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const readNumber = (value: unknown): Num => (typeof value === "number" && Number.isFinite(value) ? value : null);

/** Null when the data is not a saved calculation at all. */
export function readDeal(source: unknown): Deal | null {
  if (!isObject(source) || !("arv" in source)) return null;
  const items = isObject(source.rehabItems) ? source.rehabItems : {};
  const deal: Record<string, unknown> = {
    rehabItems: Object.fromEntries(rehabItemIds.map((id) => [id, readNumber(items[id])])),
    defaults: Array.isArray(source.defaults) ? source.defaults.filter((name) => name in startingRates) : [],
  };
  for (const [key, blank] of Object.entries(blankDeal)) {
    const field = key as keyof Deal;
    const saved = source[field];
    if (field in deal) continue;
    if (choices[field]) deal[field] = choices[field].includes(saved as string) ? saved : choices[field][0];
    else if (blank === null) deal[field] = readNumber(saved);
    else deal[field] = typeof saved === "string" ? saved.slice(0, longest[field] ?? 200) : "";
  }
  return deal as unknown as Deal;
}

/** The same checks for only the fields someone changed. Anything else that was sent is left out. */
export function readChanges(source: unknown): Partial<Deal> {
  if (!isObject(source)) return {};
  const clean = readDeal({ arv: null, ...source });
  const changes = Object.entries(clean ?? {}).filter(([field]) => field in source);
  const items = isObject(source.rehabItems) ? source.rehabItems : {};
  return Object.fromEntries(
    changes.map(([field, value]) => [field, field === "rehabItems" ? Object.fromEntries(Object.entries(value as Deal["rehabItems"]).filter(([item]) => item in items)) : value]),
  );
}

/** What is different between two versions of a deal, down to the single repair item. */
export function dealChanges(from: Deal, to: Deal): Partial<Deal> {
  const changes: Partial<Deal> = {};
  for (const field of Object.keys(to) as (keyof Deal)[]) {
    if (field === "rehabItems") {
      const items = Object.keys({ ...from.rehabItems, ...to.rehabItems }).filter((item) => (from.rehabItems[item] ?? null) !== (to.rehabItems[item] ?? null));
      if (items.length > 0) changes.rehabItems = Object.fromEntries(items.map((item) => [item, to.rehabItems[item] ?? null]));
    } else if (JSON.stringify(from[field]) !== JSON.stringify(to[field])) Object.assign(changes, { [field]: to[field] });
  }
  return changes;
}

/** Puts changes on top of a deal, the same way the database does. */
export const withChanges = (deal: Deal, changes: Partial<Deal>): Deal => ({
  ...deal,
  ...changes,
  rehabItems: { ...deal.rehabItems, ...changes.rehabItems },
});
