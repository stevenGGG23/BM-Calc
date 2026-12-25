/**
 * Every term in plain words, for the "i" buttons. Keep each one short enough to read at a glance, and free
 * of other jargon.
 */
interface Term {
  name: string;
  meaning: string;
  example?: string;
}

export const terms = {
  // The house
  arv: {
    name: "After repair value (ARV)",
    meaning: "What the house should sell for once all the work is done.",
    example: "Look at similar houses close by that sold in the last few months.",
  },
  asIs: { name: "As-is value", meaning: "What the house is worth today, before any repairs." },
  purchasePrice: { name: "Purchase price", meaning: "What you agree to pay the seller for the house as it is today." },
  rehab: { name: "Rehab", meaning: "All the repairs and updates to the house, with materials and labor." },
  cushion: {
    name: "Cushion",
    meaning: "Extra money set aside for surprises, such as bad wiring found behind a wall. Contractors call it contingency.",
    example: "A 10 percent cushion on $50,000 of repairs is $5,000.",
  },
  exitPlan: { name: "Exit plan", meaning: "What you will do with the house when the work is done, such as sell it or rent it out." },
  units: { name: "Units", meaning: "How many separate homes are in the building. A house is 1 and a duplex is 2." },

  // The loan
  loanBasis: {
    name: "How the loan is sized",
    meaning: "The rule a lender uses to decide how much to lend you.",
    example: "Many lend 90 percent of the price and all of the rehab.",
  },
  arvLimit: {
    name: "Max loan, percent of ARV",
    meaning: "The most the lender will lend, compared with what the house will be worth after the work.",
    example: "At 65 percent of a $500,000 value, the loan cannot go over $325,000.",
  },
  points: {
    name: "Points",
    meaning: "A fee you pay the lender up front. One point is 1 percent of the loan.",
    example: "2 points on a $300,000 loan is $6,000.",
  },
  interestRate: { name: "Interest rate", meaning: "What it costs to borrow the money for a year, as a percent of the loan." },
  interestOn: {
    name: "Full loan, or money drawn so far",
    meaning:
      "Some lenders charge interest on the whole loan from the first day. Others charge only on the money they have paid out so far, which costs you less.",
  },
  draws: {
    name: "Rehab draws",
    meaning: "The lender does not hand over the rehab money all at once. It comes in parts, called draws, as the work gets done.",
  },
  drawFee: { name: "Draw fee", meaning: "What the lender charges each time it checks the work and sends the next part of the money." },
  rehabMonths: { name: "Rehab months", meaning: "How long the repairs take. It decides when the lender's rehab money comes in." },
  extraLoan: {
    name: "Second and third loans",
    meaning: "Extra money borrowed on top of the first loan, often from a private lender. Leave these blank if you have one loan.",
  },
  lenderFees: { name: "Other lender fees", meaning: "Smaller fees such as the appraisal, processing and underwriting." },
  heldForRehab: {
    name: "Held for the rehab",
    meaning: "The part of the loan the lender keeps until work is done, then pays out in draws. It is also called a construction holdback.",
  },
  financing: {
    name: "Financing costs",
    meaning: "What it costs to borrow: points, interest, draw fees and other lender fees. The loan itself is not a cost, because you give it back.",
  },

  // Costs
  holding: {
    name: "Holding costs",
    meaning: "What it costs just to own the house until it sells: taxes, insurance, utilities and fees.",
  },
  months: {
    name: "Months held",
    meaning: "The time from the day you buy to the day you sell. Count the repairs, the wait for a buyer, and about a month for their closing.",
  },
  propertyTaxes: {
    name: "Property taxes",
    meaning: "What the county charges you every year for owning the house. The county assessor's website lists it for each address.",
  },
  insurance: { name: "Insurance", meaning: "Covers fire, theft and damage. An empty house under repair usually costs more to insure." },
  hoa: { name: "HOA or condo fees", meaning: "What some neighborhoods and buildings charge every owner for shared things such as roads and pools." },
  buyingCosts: { name: "Buying costs", meaning: "What you pay on top of the price to buy the house: title work, closing fees and records." },
  title: {
    name: "Title and closing",
    meaning: "The title company checks that the seller really owns the house, and insures you in case something was missed. Ask yours for a quote.",
  },
  titleBase: {
    name: "What the percent is charged on",
    meaning: "Some title companies work out their percent on the price, and others on the loan. Ask yours.",
  },
  escrow: { name: "Escrow or attorney", meaning: "The neutral company or lawyer that holds the money and handles the paperwork at closing." },
  recording: { name: "Recording fees", meaning: "What the county charges to put the sale on public record." },
  sellingCosts: { name: "Selling costs", meaning: "What it takes to sell the house: agents, help for the buyer, staging and fees." },
  agentFees: { name: "Agent fees", meaning: "What the real estate agents earn when the house sells, both sides together. It is a percent of the sale price." },
  concessions: {
    name: "Seller concessions",
    meaning: "Money you give the buyer to help with their closing costs or a repair. It is a common way to keep a sale on track.",
  },
  transfer: { name: "Transfer and conveyance fees", meaning: "A tax or fee the state or county charges when a house changes owners." },
  staging: { name: "Staging", meaning: "Bringing in furniture so the house looks lived in for photos and showings." },
  warranty: { name: "Home warranty", meaning: "A plan you buy for the new owner. It covers repairs to things like the furnace and appliances for a while." },

  // Results
  profit: { name: "Net profit", meaning: "What is left from the sale after every cost is paid. This is before income tax." },
  returnOnCost: {
    name: "Return on total cost",
    meaning: "Profit compared with everything the project cost.",
    example: "At 15 percent, every $100 you spend comes back as $115.",
  },
  rating: {
    name: "Green, orange or red",
    meaning: "Green means the flip reaches your target. Orange means it gets at least two thirds of the way. Red means it falls short of that, or loses money.",
    example: "With a 15 percent target, green starts at 15 and orange at 10.",
  },
  target: { name: "Your target", meaning: "The least you want to make for your work and your risk." },
  maxOffer: { name: "Max offer", meaning: "The highest price you can pay for the house and still reach your target." },
  cashNeeded: { name: "Cash needed", meaning: "All the money you must have yourself, because no loan covers it. Some call it out of pocket." },
  cashToClose: { name: "Cash to close", meaning: "What you bring on the day you buy the house: down payment, points and closing costs." },
  downPayment: { name: "Down payment", meaning: "The part of the price the loan does not cover, so you pay it yourself." },
  breakEven: { name: "Break-even sale price", meaning: "The sale price where you make nothing and lose nothing. Below it, you lose money." },
  yearlyReturn: {
    name: "Return per year",
    meaning: "The return if you could repeat this same project back to back for a full year. Use it to compare short projects with long ones, not as money you will make.",
  },
  offers: {
    name: "Offer suggestions",
    meaning:
      "A percent of the after repair value (ARV), minus the rehab. Many flippers start at 70 percent. The rating compares what you would make at that price with your target.",
  },
  whatIf: { name: "If things go wrong", meaning: "Runs the same numbers again with bad luck added, so you can see how much room you have. The loan stays the same." },
} satisfies Record<string, Term>;

export type TermId = keyof typeof terms;
export const getTerm = (id: TermId): Term => terms[id];
