import type { TermId } from "@/config/terms";
import { calcFlip, positive, type FlipResult } from "./calc";
import { extraLoanBasis, targetText, type Deal, type Numbers } from "./deal";
import { formatDay, formatMoney, formatPercent, formatRate, parseDay, plainNumber, plural } from "./format";
import { progressOf, type Stage } from "./progress";
import { rateOffer, type Level } from "./rating";

/**
 * Every table of results, as plain data. The calculators show these on screen and the PDF prints the same
 * ones, so the two can never disagree.
 */
export interface TableRow {
  label: string;
  values: string[];
  term?: TermId;
  /** Smaller text under the label. */
  detail?: string;
  kind?: "total";
  loss?: boolean;
  /** Colors the last value, which is a word such as "Good". */
  level?: Level;
  /** Matches a row to its piece of the bar above the table. */
  color?: string;
}

export interface Table {
  title: string;
  term?: TermId;
  /** Shown at the end of the title bar. */
  total?: string;
  /** Column headings, starting with the one over the labels. Left out when there is a single value. */
  columns?: string[];
  rows: TableRow[];
  note?: string;
}

const money = formatMoney;
const isLoss = (value: number) => Math.round(value) < 0;
const row = (label: string, value: number, term?: TermId): TableRow => ({ label, values: [money(value)], term });
const total = (label: string, value: number): TableRow => ({
  label,
  values: [money(value)],
  kind: "total",
  loss: isLoss(value),
});
/** Leaves out a row that is zero, when it is one most people never use. */
const rowIfUsed = (label: string, value: number, term?: TermId) => (positive(value) > 0 ? [row(label, value, term)] : []);

/**
 * One clearly different color for each cost, in the order the costs are listed. Any two are easy to tell
 * apart, and neighbors stay distinct for people who are color-blind. Check that again before changing one.
 */
const costColors = ["#257DE0", "#F2A600", "#A24FC4", "#00B894", "#94571C", "#EE7FAC"];
const profitColor = "#008A17";

export interface Share {
  label: string;
  amount: number;
  color: string;
}

/** What the sale price pays for, in order. Profit comes last, and is left out when there is none. */
export function saleShares(result: FlipResult): Share[] {
  const costs: [string, number][] = [
    ["Purchase price", result.purchasePrice],
    ["Rehab", result.rehab],
    ["Financing costs", result.loanCosts],
    ["Holding costs", result.holding],
    ["Buying costs", result.buying],
    ["Selling costs", result.selling],
  ];
  const shares = costs.map(([label, amount], i) => ({ label, amount, color: costColors[i] }));
  return result.profit > 0 ? [...shares, { label: "Net profit", amount: result.profit, color: profitColor }] : shares;
}

export function dealTable({ result }: Numbers): Table {
  const terms: (TermId | undefined)[] = [undefined, undefined, "financing", "holding", "buyingCosts", "sellingCosts"];
  return {
    title: "Purchase and deal analysis",
    rows: [
      row("After repair value", result.arv, "arv"),
      ...saleShares(result)
        .slice(0, costColors.length)
        .map(({ label, amount, color }, i) => ({ ...row(label, amount, terms[i]), color })),
      row("Total cost", result.totalCost),
      { ...total("Net profit", result.profit), color: result.profit > 0 ? profitColor : undefined },
    ],
  };
}

export function closingTable({ result }: Numbers): Table {
  return {
    title: "Cash at closing",
    total: money(result.cashAtClosing),
    rows: [
      row("Down payment", result.downPayment, "downPayment"),
      row("Loan points", result.points, "points"),
      ...rowIfUsed("Other lender fees", result.otherLoanCosts, "lenderFees"),
      row("Title, escrow and buying costs", result.buying),
      ...rowIfUsed("Builder's insurance, first 6 months", result.insuranceAtClosing),
      total("Total at closing", result.cashAtClosing),
    ],
  };
}

export function afterClosingTable({ result }: Numbers): Table {
  return {
    title: "Cash after closing",
    total: money(result.cashDuringJob),
    rows: [
      row("Rehab not covered by the loan", result.rehabNotCovered),
      row("Holding costs", result.holding - result.insuranceAtClosing, "holding"),
      row("Interest", result.interest),
      row("Rehab draw fees", result.drawFees, "drawFee"),
      ...rowIfUsed("Extension fee", result.extensionFee),
      row("Staging and marketing", result.preSale),
      total("Total after closing", result.cashDuringJob),
    ],
    note:
      result.cashToFrontFirstDraw === null
        ? undefined
        : `Lenders usually pay for rehab after it is done. Plan for ${money(result.cashToFrontFirstDraw)} to pay for the first part yourself. It comes back, so it is not counted here.`,
  };
}

const perYear = (value: number, months: number) => (months > 0 ? formatPercent((value * 12) / months) : "None");
const percentOf = (part: number, whole: number) => (whole > 0 ? formatPercent(part / whole) : "None");

export function returnsTable(deal: Deal, { result, saleDate }: Numbers): Table {
  const { profit, months, cashNeeded } = result;
  const bought = result.purchasePrice + result.rehab;
  const sqft = positive(deal.sqft);
  const text = (label: string, value: string, term?: TermId): TableRow => ({ label, values: [value], term });
  return {
    title: "Returns and key numbers",
    rows: [
      text("Return on total cost", result.returnOnCost === null ? "None" : formatPercent(result.returnOnCost), "returnOnCost"),
      text("Return on purchase plus rehab", percentOf(profit, bought)),
      text("Return on your own cash", percentOf(profit, cashNeeded)),
      text("Return on your own cash, per year", cashNeeded > 0 ? perYear(profit / cashNeeded, months) : "None", "yearlyReturn"),
      text("Return on total cost, per year", perYear(result.returnOnCost ?? 0, months), "yearlyReturn"),
      text("Break-even sale price", result.breakEvenSalePrice === null ? "None" : money(result.breakEvenSalePrice), "breakEven"),
      text("Purchase plus rehab, per square foot", sqft > 0 ? money(bought / sqft) : "Add square feet"),
      text("Sale price, per square foot", sqft > 0 ? money(result.arv / sqft) : "Add square feet"),
      text("Sale date", saleDate ? formatDay(saleDate) : "Add a closing date"),
    ],
  };
}

export function maxOfferTable({ result, target, maxOffer, atMaxOffer }: Numbers): Table {
  const title = `Max offer for a ${targetText(target)}`;
  if (maxOffer === null || atMaxOffer === null) {
    const why = result.arv > 0 ? "No price reaches this target" : "Add the after repair value";
    return { title, term: "maxOffer", rows: [{ label: why, values: [""] }] };
  }
  const room = maxOffer - result.purchasePrice;
  return {
    title,
    term: "maxOffer",
    total: money(maxOffer),
    rows: [
      ...(result.purchasePrice > 0
        ? [{ ...row(room >= 0 ? "Room above your price" : "Your price is over by", Math.abs(room)), loss: room < 0 }]
        : []),
      row("Profit at the max offer", atMaxOffer.profit),
      row("Cash needed at the max offer", atMaxOffer.cashNeeded),
      { label: "Return at the max offer", values: [formatPercent(atMaxOffer.returnOnCost ?? 0)] },
    ],
  };
}

export function offersTable({ input, result, target }: Numbers): Table {
  return {
    title: "Offer suggestions",
    term: "offers",
    columns: ["% of ARV", "Offer", "Net profit", "Rating"],
    rows: [0.7, 0.71, 0.72, 0.73, 0.74, 0.75].map((share) => {
      const offer = result.arv * share - result.rehab;
      if (offer <= 0) return { label: formatRate(share), values: ["No offer", "None", ""] };
      const atOffer = calcFlip({ ...input, purchasePrice: offer });
      const rating = rateOffer(atOffer, target);
      return {
        label: formatRate(share),
        values: [money(offer), money(atOffer.profit), rating?.words ?? ""],
        level: rating?.level,
        loss: isLoss(atOffer.profit),
      };
    }),
    note: `Each offer is a percent of the ARV, minus the ${money(result.rehab)} rehab.${
      target.value > 0 ? ` The rating compares the profit at that price with your target, a ${targetText(target)}.` : ""
    }`,
  };
}

export function whatIfTable({ whatIf }: Numbers): Table {
  const cases: [string, FlipResult][] = [
    ["Your plan", whatIf.plan],
    ["Sale price 10% lower", whatIf.salePriceLower],
    ["Rehab 20% higher", whatIf.rehabHigher],
    ["3 months longer", whatIf.monthsLonger],
    ["All three together", whatIf.allThree],
  ];
  return {
    title: "If things go wrong",
    term: "whatIf",
    columns: ["", "Net profit", "Cash needed"],
    rows: cases.map(([label, result]) => ({
      label,
      values: [money(result.profit), money(result.cashNeeded)],
      loss: isLoss(result.profit),
    })),
  };
}

const loanNames = ["First loan", "Second loan", "Third loan"];
/** "Points", or "Second loan: points" when there is more than one. */
const loanLabel = (result: FlipResult, i: number, text: string) =>
  result.loans.length > 1 ? `${loanNames[i]}: ${text}` : text[0].toUpperCase() + text.slice(1);

export function financingTable({ result }: Numbers): Table {
  const rows = result.loans.flatMap((loan, i): TableRow[] => {
    const say = (text: string) => loanLabel(result, i, text);
    return [
      { ...row(say("loan amount"), loan.loan), detail: `${money(loan.purchaseLoan)} for the house, ${money(loan.rehabLoan)} for the rehab` },
      row(say("points"), loan.points, i === 0 ? "points" : undefined),
      row(say("interest"), loan.interest),
      row(say("interest each month"), result.months > 0 ? loan.interest / result.months : 0),
    ];
  });
  return {
    title: "Financing detail",
    term: "financing",
    total: money(result.loanCosts),
    rows: [
      ...(rows.length > 0 ? rows : [{ label: "No loan. Everything is paid in cash.", values: [""] }]),
      ...rowIfUsed("Rehab draw fees", result.drawFees, "drawFee"),
      ...rowIfUsed("Extension fee", result.extensionFee),
      ...rowIfUsed("Other lender fees", result.otherLoanCosts, "lenderFees"),
      total("Total financing costs", result.loanCosts),
    ],
  };
}

export function holdingTable(deal: Deal, { result }: Numbers): Table {
  const line = (label: string, monthly: number): TableRow => ({ label, values: [money(monthly * 12), money(monthly)] });
  return {
    title: "Holding costs detail",
    term: "holding",
    total: money(result.holding),
    columns: ["", "Per year", "Per month"],
    rows: [
      line("Property taxes", positive(deal.taxesPerYear) / 12),
      line("Insurance", positive(deal.insurancePerYear) / 12),
      line("HOA or condo fees", positive(deal.hoaPerMonth)),
      line("Gas", positive(deal.gasPerMonth)),
      line("Water", positive(deal.waterPerMonth)),
      line("Electricity", positive(deal.electricPerMonth)),
      line("Other utilities", positive(deal.otherUtilitiesPerMonth)),
      line("Other holding costs", positive(deal.otherPerMonth)),
      { ...line("Total", result.holdingPerMonth), kind: "total" },
      { label: `For ${plural(result.months, "month")}`, values: ["", money(result.holding)], kind: "total" },
    ],
  };
}

export function buyingTable(deal: Deal, { result }: Numbers): Table {
  const base = deal.titleBase === "loanAmount" ? result.loan : result.purchasePrice;
  const share = positive(deal.titlePct);
  return {
    title: "Buying costs detail",
    term: "buyingCosts",
    total: money(result.buying),
    rows: [
      row("Title and closing, set fee", positive(deal.titleFixed), "title"),
      row(`Title, ${formatRate(share)} of the ${deal.titleBase === "loanAmount" ? "loan" : "price"}`, share * base),
      row("Escrow or attorney", positive(deal.escrow), "escrow"),
      row("Recording fees", positive(deal.recording), "recording"),
      row("Other buying costs", positive(deal.otherBuying)),
      total("Total buying costs", result.buying),
    ],
  };
}

export function sellingTable(deal: Deal, { result }: Numbers): Table {
  const share = (label: string, pct: number | null, term: TermId) =>
    row(`${label}, ${formatRate(positive(pct))} of ARV`, result.arv * positive(pct), term);
  return {
    title: "Selling costs detail",
    term: "sellingCosts",
    total: money(result.selling),
    rows: [
      share("Agents", deal.agentPct, "agentFees"),
      share("Concessions", deal.concessionPct, "concessions"),
      share("Transfer fees", deal.transferPct, "transfer"),
      row("Staging", positive(deal.staging), "staging"),
      row("Marketing", positive(deal.marketing)),
      row("Home warranty", positive(deal.warranty), "warranty"),
      row("Escrow or attorney", positive(deal.sellingEscrow)),
      row("Recording fees", positive(deal.sellingRecording)),
      row("Other selling costs", positive(deal.otherSelling)),
      total("Total selling costs", result.selling),
    ],
  };
}

export function rehabTable(deal: Deal, { rehab, result }: Numbers): Table {
  const typedOver = deal.rehabFrom === "total" && rehab.total > 0 && result.rehab > 0;
  const typedRows: TableRow[] =
    deal.rehabFrom === "total"
      ? positive(deal.addCushion) > 0
        ? [
            row("Before the cushion", positive(deal.rehabCost)),
            row(`Cushion, ${formatRate(positive(deal.cushionPct))}`, result.rehab - positive(deal.rehabCost), "cushion"),
            total("Final rehab amount", result.rehab),
          ]
        : [row("Typed total", result.rehab), total("Final rehab amount", result.rehab)]
      : [];
  return {
    title: "Category breakdown",
    total: money(rehab.total),
    note: typedOver ? `The profit and cash numbers use ${money(result.rehab)} instead, the rehab cost typed on the Flip calculator.` : undefined,
    rows:
      deal.rehabFrom === "total"
        ? typedRows
        : [
            ...rehab.categories.map((category) => row(category.label, category.total)),
            row("Before the cushion", rehab.beforeCushion),
            row(`Cushion, ${formatRate(positive(deal.cushionPct))}`, rehab.cushion, "cushion"),
            total("Final rehab amount", rehab.total),
          ],
  };
}

/** Each category with something in it, one table per category. */
export function rehabItemTables({ rehab }: Numbers): Table[] {
  return rehab.categories
    .filter((category) => category.total > 0)
    .map((category) => ({
      title: `Rehab: ${category.label.toLowerCase()}`,
      total: money(category.total),
      rows: category.items.filter(({ cost }) => cost > 0).map(({ label, cost }) => row(label, cost)),
    }));
}

/** Facts about the house and the plan. Only the ones that were filled in. */
export function propertyTable(deal: Deal): Table {
  const closing = parseDay(deal.closingDate);
  const facts: [string, string | null][] = [
    ["Beds", deal.beds === null ? null : plainNumber(deal.beds)],
    ["Baths", deal.baths === null ? null : plainNumber(deal.baths)],
    ["Square feet", deal.sqft === null ? null : plainNumber(deal.sqft)],
    ["Units", deal.units === null ? null : plainNumber(deal.units)],
    ["Occupied", deal.occupied || null],
    ["As-is value", deal.asIsValue === null ? null : money(deal.asIsValue)],
    ["Closing date", closing && formatDay(closing)],
    ["Exit plan", deal.exitPlan.trim() || null],
    ["Evaluated by", deal.evaluator.trim() || null],
  ];
  return {
    title: "Property and project",
    rows: facts.flatMap(([label, value]) => (value ? [{ label, values: [value] }] : [])),
  };
}

/** How each number was worked out, in words, using the real figures. */
export function workingTable(deal: Deal, { input, result, target, maxOffer, rehab }: Numbers): Table {
  const step = (label: string, detail: string, value: string, kind?: "total"): TableRow => ({ label, detail, values: [value], kind });
  const add = (parts: [string, number][]) => {
    const text = parts
      .filter(([, amount]) => amount > 0)
      .map(([name, amount]) => `${name} ${money(amount)}`)
      .join(" + ");
    return text ? text[0].toUpperCase() + text.slice(1) : "Nothing entered";
  };
  const rate = (value: number | null) => formatRate(positive(value));
  const months = plural(result.months, "month");

  const priceAndRehab = money(result.purchasePrice + result.rehab);
  const baseText = { arv: `${money(result.arv)} ARV`, purchasePrice: `${money(result.purchasePrice)} price`, purchasePlusRehab: `${priceAndRehab} price plus rehab` };
  const firstSize = {
    purchaseAndRehab: `${rate(deal.purchaseLoanPct)} of the ${money(result.purchasePrice)} price + ${rate(deal.rehabLoanPct)} of the ${money(result.rehab)} rehab`,
    purchasePlusRehab: `${rate(deal.loanPct)} of the ${baseText.purchasePlusRehab}`,
    arv: `${rate(deal.loanPct)} of the ${baseText.arv}`,
    purchasePrice: `${rate(deal.loanPct)} of the ${baseText.purchasePrice}`,
    amount: "The amount you typed in",
    approved: "What the lender approved",
    none: "Paid in cash",
  }[deal.loanBasis];
  const limits = {
    arvCap: `, cut to the lender's limit of ${rate(deal.maxPctOfArv)} of ARV`,
    cost: ", but no more than there is left to pay for",
  };
  const extraBase = baseText[extraLoanBasis(deal.loanBasis)];
  const extraPcts = [deal.secondPct, deal.thirdPct].filter((pct) => positive(pct) > 0);

  const loans = result.loans.flatMap((loan, i): TableRow[] => {
    const say = (text: string) => loanLabel(result, i, text);
    const terms = input.loans[i];
    const size = i === 0 ? firstSize : `${rate(extraPcts[i - 1])} of the ${extraBase}`;
    const limit = loan.limitedBy ? limits[loan.limitedBy] : "";
    return [
      step(say("loan amount"), size + limit, money(loan.loan)),
      step(say("points"), `${rate(terms.pointsPct)} of the ${money(loan.loan)} loan`, money(loan.points)),
      step(
        say("interest"),
        terms.interestOn === "drawn" && positive(terms.draws) >= 1
          ? `${rate(terms.annualRate)} a year for ${months}, only on money already paid out`
          : `${money(loan.loan)} x ${rate(terms.annualRate)} a year / 12 x ${months}`,
        money(loan.interest),
      ),
    ];
  });

  return {
    title: "How each number is worked out",
    rows: [
      step(
        "Rehab",
        deal.rehabFrom === "list"
          ? `${money(rehab.beforeCushion)} on the Rehab estimator + ${rate(deal.cushionPct)} cushion`
          : positive(deal.addCushion) > 0
            ? `${money(positive(deal.rehabCost))} + ${rate(deal.cushionPct)} cushion`
            : "The total you typed in",
        money(result.rehab),
      ),
      ...loans,
      ...(result.drawFees > 0
        ? [step("Rehab draw fees", `${plural(Math.floor(positive(deal.draws)), "draw")} x ${money(positive(deal.feePerDraw))}`, money(result.drawFees))]
        : []),
      step(
        "Financing costs",
        add([["Points", result.points], ["interest", result.interest], ["draw fees", result.drawFees], ["extension fee", result.extensionFee], ["other lender fees", result.otherLoanCosts]]),
        money(result.loanCosts),
      ),
      step("Holding costs", `${money(result.holdingPerMonth)} a month x ${months}`, money(result.holding)),
      step(
        "Buying costs",
        add([
          ["Set fees", positive(input.titleFixed) + positive(input.escrow) + positive(input.recording) + positive(input.otherBuying)],
          [`title at ${rate(input.titlePct)}`, positive(input.titlePct) * (input.titleBase === "loanAmount" ? result.loan : result.purchasePrice)],
        ]),
        money(result.buying),
      ),
      step(
        "Selling costs",
        add([
          [`${formatRate(result.sellingPct)} of the sale price`, result.arv * result.sellingPct],
          ["set amounts", result.selling - result.arv * result.sellingPct],
        ]),
        money(result.selling),
      ),
      step("Total cost", "Price + rehab + financing + holding + buying + selling", money(result.totalCost)),
      step("Net profit", `${money(result.arv)} ARV - ${money(result.totalCost)} total cost`, money(result.profit), "total"),
      step(
        "Return on total cost",
        `${money(result.profit)} profit / ${money(result.totalCost)} total cost`,
        result.returnOnCost === null ? "None" : formatPercent(result.returnOnCost),
      ),
      step(
        "Cash at closing",
        add([["Down payment", result.downPayment], ["points", result.points], ["lender fees", result.otherLoanCosts], ["buying costs", result.buying], ["insurance at closing", result.insuranceAtClosing]]),
        money(result.cashAtClosing),
      ),
      step(
        "Cash after closing",
        add([
          ["Rehab not covered", result.rehabNotCovered],
          ["holding", result.holding - result.insuranceAtClosing],
          ["interest", result.interest],
          ["draw fees", result.drawFees],
          ["extension fee", result.extensionFee],
          ["staging and marketing", result.preSale],
        ]),
        money(result.cashDuringJob),
      ),
      step("Cash needed", `${money(result.cashAtClosing)} at closing + ${money(result.cashDuringJob)} after closing`, money(result.cashNeeded), "total"),
      step(
        "Max offer",
        `The highest price that still leaves a ${targetText(target)}. Every cost is worked out again for each price tried, then rounded down to an even hundred.`,
        maxOffer === null ? "None" : money(maxOffer),
      ),
      step(
        "Break-even sale price",
        "The sale price where profit is zero, with selling costs worked out again for that price",
        result.breakEvenSalePrice === null ? "None" : money(result.breakEvenSalePrice),
      ),
    ],
  };
}

/** Every stage of the job, with the day it was done. */
export function progressTable(stages: Stage[]): Table {
  return {
    title: "Progress",
    total: `${progressOf(stages).percent}% done`,
    rows: stages.map(({ name, date, note }) => ({ label: name, detail: note || undefined, values: [date ? formatDay(parseDay(date)!) : "Not done"] })),
  };
}
