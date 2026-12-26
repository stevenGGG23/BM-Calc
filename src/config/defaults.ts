import type { OutOfPocketInput } from "@/lib/calc";
import type { Deal } from "@/lib/deal";

/**
 * What a blank calculator starts with. The rates are the ones in the partners' own calculators, and each
 * one says "Default" on screen until it is changed. Dollar amounts start empty, because they differ from
 * house to house.
 */
export const startingRates = {
  months: 6,
  cushionPct: 0.1,
  loanBasis: "purchaseAndRehab",
  purchaseLoanPct: 0.9,
  rehabLoanPct: 1,
  loanPct: 0.9,
  maxPctOfArv: 0.65,
  pointsPct: 0.02,
  annualRate: 0.13,
  draws: 3,
  feePerDraw: 200,
  agentPct: 0.05,
  concessionPct: 0.02,
  targetReturn: 0.15,
} satisfies Partial<Deal>;

/**
 * What "Try an example" fills in: a made-up house, entered the way someone who flips houses would. The rehab
 * comes from the Rehab estimator, so all three calculators and the PDF have something to show.
 */
export const example = {
  address: "100 Example Street, Nashville, TN",
  beds: 3,
  baths: 2,
  sqft: 1_480,
  units: 1,
  occupied: "No",
  exitPlan: "Fix it up and sell it",
  notes:
    "Brick ranch, empty since spring. The roof and the heating and air are at the end of their life. The layout stays the same, with a new kitchen and two updated bathrooms.",
  arv: 389_000,
  asIsValue: 225_000,
  purchasePrice: 205_000,
  months: 5,
  rehabFrom: "list",
  rehabItems: {
    roof: 9_200, gutters: 1_100, windows: 4_800, outsidePaint: 1_900, landscaping: 1_400,
    drywall: 1_200, insidePaint: 4_600, insideDoors: 1_300, hardwood: 6_400,
    cabinets: 7_200, countertops: 3_300, backsplash: 850, kitchenSink: 550, appliances: 3_400,
    tubs: 1_900, vanities: 1_300, toilets: 450, bathTile: 2_600,
    hvac: 6_500, lighting: 950, waterHeater: 1_200,
    permits: 600, dumpster: 950, cleaning: 350,
  },
  taxesPerYear: 2_100,
  insurancePerYear: 1_800,
  gasPerMonth: 60,
  waterPerMonth: 50,
  electricPerMonth: 115,
  otherPerMonth: 80,
  maxPctOfArv: 0.7,
  annualRate: 0.115,
  lenderFees: 995,
  titleFixed: 750,
  titlePct: 0.005,
  escrow: 450,
  recording: 150,
  otherBuying: 500,
  concessionPct: 0.01,
  staging: 1_800,
  marketing: 350,
  warranty: 550,
  sellingEscrow: 450,
} satisfies Partial<Deal>;

/** What the Out of pocket page starts with. */
export const outOfPocketRates = {
  months: 7,
  purchasePct: 0.9,
  rehabPct: 1,
  maxLoanPct: 0.65,
  pointsPct: 0.02,
  closingPct: 0.02,
  annualRate: 0.13,
  interestOn: "full",
  rehabMonths: 4,
  draws: 3,
} satisfies Partial<OutOfPocketInput>;

export const outOfPocketExample = { arv: 825_000, purchasePrice: 325_000, rehabCost: 145_000 } satisfies Partial<OutOfPocketInput>;
