"use client";

import { CalendarClock, Hammer, House, KeyRound, Landmark, Users, Wallet } from "lucide-react";
import { useEffect, useState } from "react";
import { outOfPocketExample, outOfPocketRates } from "@/config/defaults";
import { calcOutOfPocket, positive, type OutOfPocketInput, type OutOfPocketResult } from "@/lib/calc";
import type { Deal, Num } from "@/lib/deal";
import { formatMoney, formatRate, plural } from "@/lib/format";
import { newDeal } from "@/lib/saved-deal";
import { edit, firstStep, stepBack, swap } from "@/lib/steps";
import { useStore } from "@/lib/store";
import type { Table, TableRow } from "@/lib/tables";
import { openCalculator } from "./calculator-link";
import { Card } from "./card";
import { NumberField, SelectField } from "./fields";
import { Frame, StepButtons } from "./frame";
import { AnswerCard, ResultTable, Tiles } from "./results";

type InterestOn = OutOfPocketInput["interestOn"];
/** What was typed in. Null means a field was left blank. */
type Typed = Record<Exclude<keyof OutOfPocketInput, "interestOn"> | "cashAvailable" | "myShare", Num> & { interestOn: InterestOn };
type TypedNumber = Exclude<keyof Typed, "interestOn">;

const blank: Typed = {
  arv: null,
  purchasePrice: null,
  rehabCost: null,
  feePerDraw: null,
  taxesPerYear: null,
  insurancePerYear: null,
  utilitiesPerMonth: null,
  hoaPerMonth: null,
  cashAvailable: null,
  myShare: 0.5,
  ...outOfPocketRates,
};
const starting: Partial<Typed> = { ...outOfPocketRates, myShare: 0.5 };

const draftKey = (person: string) => `out-of-pocket:${person}`;
function readDraft(person: string): Typed | null {
  try {
    const saved = JSON.parse(localStorage.getItem(draftKey(person)) ?? "null");
    if (!saved) return null;
    const numbers = Object.keys(blank).map((name) => [name, typeof saved[name] === "number" ? saved[name] : null]);
    return { ...Object.fromEntries(numbers), interestOn: saved.interestOn === "drawn" ? "drawn" : "full" } as Typed;
  } catch {
    return null;
  }
}
function keepDraft(person: string, typed: Typed) {
  try {
    localStorage.setItem(draftKey(person), JSON.stringify(typed));
  } catch {
    // It still works until the page is closed.
  }
}

function calculate({ interestOn, ...typed }: Typed): OutOfPocketResult {
  const numbers = Object.fromEntries(Object.entries(typed).map(([name, value]) => [name, value ?? 0]));
  return calcOutOfPocket({ ...numbers, interestOn } as unknown as OutOfPocketInput);
}

const money = (label: string, value: number, detail?: string): TableRow => ({ label, values: [formatMoney(value)], detail });
const total = (label: string, value: number): TableRow => ({ ...money(label, value), kind: "total" });
const used = (label: string, value: number) => (value > 0 ? [money(label, value)] : []);

function tables(typed: Typed, result: OutOfPocketResult): Record<"closing" | "after" | "loan", Table> {
  const drawn = typed.interestOn === "drawn" ? ", only on money drawn" : "";
  return {
    closing: {
      title: "At closing",
      total: formatMoney(result.atClosing),
      rows: [
        money("Down payment", result.downPayment),
        money(`Points (${formatRate(typed.pointsPct ?? 0)})`, result.points),
        money(`Lender and closing costs (${formatRate(typed.closingPct ?? 0)})`, result.closingCosts),
        total("Total at closing", result.atClosing),
      ],
    },
    after: {
      title: "After closing",
      total: formatMoney(result.afterClosing),
      rows: [
        money("Interest", result.interest, `${formatRate(typed.annualRate ?? 0)} for ${plural(typed.months ?? 0, "month")}${drawn}`),
        ...used("Rehab not covered by the loan", result.rehabGap),
        ...used("Monthly costs", result.holdingCosts),
        ...used("Draw fees", result.drawFees),
        total("Total after closing", result.afterClosing),
      ],
      note: result.holdingCosts > 0 ? undefined : "Taxes, insurance and utilities are not included yet.",
    },
    loan: {
      title: "Loan",
      total: formatMoney(result.loan),
      rows: [money("For the house", result.purchaseLoan), money("Held for the rehab", result.rehabLoan), total("Total loan", result.loan)],
      note: result.cashToFrontFirstDraw
        ? `Cash to front the first draw: ${formatMoney(result.cashToFrontFirstDraw)}. The lender usually pays this back after the work is checked, so it is not in the total.`
        : undefined,
    },
  };
}

/** The same house, as a full deal. The lender and closing costs become a set amount, so nothing is counted twice. */
const asDeal = (typed: Typed, result: OutOfPocketResult): Deal => ({
  ...newDeal(),
  arv: typed.arv,
  purchasePrice: typed.purchasePrice,
  rehabCost: typed.rehabCost,
  months: typed.months,
  taxesPerYear: typed.taxesPerYear,
  insurancePerYear: typed.insurancePerYear,
  gasPerMonth: typed.utilitiesPerMonth,
  hoaPerMonth: typed.hoaPerMonth,
  loanBasis: "purchaseAndRehab",
  purchaseLoanPct: typed.purchasePct,
  rehabLoanPct: typed.rehabPct,
  maxPctOfArv: typed.maxLoanPct,
  pointsPct: typed.pointsPct,
  annualRate: typed.annualRate,
  interestOn: typed.interestOn,
  rehabMonths: typed.interestOn === "drawn" ? typed.rehabMonths : null,
  draws: typed.draws,
  feePerDraw: typed.feePerDraw,
  lenderFees: result.closingCosts,
});

export function OutOfPocketCalculator() {
  const { openNew, person } = useStore();
  const [steps, setSteps] = useState(() => firstStep(blank));
  const typed = steps.now;

  // These are only a quick estimate, so they stay on this device until they are saved as a deal.
  useEffect(() => {
    const saved = readDraft(person);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the server cannot see what this browser kept
    if (saved) setSteps(firstStep(saved));
  }, [person]);
  useEffect(() => {
    if (typed !== blank) keepDraft(person, typed);
  }, [person, typed]);

  const result = calculate(typed);
  const priced = positive(typed.purchasePrice) > 0;
  const isBlank = [typed.arv, typed.purchasePrice, typed.rehabCost].every((value) => value === null);
  const show = (value: number) => formatMoney(priced ? value : 0);
  const { closing, after, loan } = tables(typed, result);

  const set = <Name extends keyof Typed>(name: Name, value: Typed[Name]) => setSteps((from) => edit(from, { ...from.now, [name]: value }, name));
  const field = (name: TypedNumber) => ({
    id: name,
    value: typed[name],
    isDefault: name in starting && typed[name] === starting[name],
    onChange: (value: Num) => set(name, value),
  });

  const left = typed.cashAvailable === null ? null : typed.cashAvailable - result.outOfPocket;
  const share = Math.min(1, positive(typed.myShare));

  return (
    <Frame
      icon={Wallet}
      title="Out-of-pocket calculator"
      lead="How much of your own cash this hard money deal takes"
      bar={[
        { label: "Out of pocket", value: show(result.outOfPocket) },
        { label: "At closing", value: show(result.atClosing) },
      ]}
      actions={
        <StepButtons
          blank={isBlank}
          canUndo={steps.past.length > 0}
          onUndo={() => setSteps(stepBack)}
          onExample={() => setSteps((from) => swap(from, { ...blank, ...outOfPocketExample }))}
          onStartOver={() => setSteps((from) => swap(from, blank))}
        />
      }
      results={
        <>
          <AnswerCard
            label="Out of pocket"
            term="cashNeeded"
            value={show(result.outOfPocket)}
            rating={null}
            note={
              priced ? (
                <>
                  At closing <strong>{show(result.atClosing)}</strong>, after closing <strong>{show(result.afterClosing)}</strong>
                </>
              ) : (
                "Add the purchase price and ARV to start"
              )
            }
          />
          {priced && (
            <>
              {result.arvCapNote && <p className="note">{result.arvCapNote}</p>}
              <Tiles
                tiles={[
                  { label: "Total loan", value: formatMoney(result.loan), icon: Landmark },
                  { label: "Held for the rehab", value: formatMoney(result.rehabLoan), icon: Hammer, term: "heldForRehab" },
                ]}
              />
              <ResultTable table={closing} icon={KeyRound} />
              <ResultTable table={after} icon={CalendarClock} />
              <ResultTable table={loan} icon={Landmark} />
              <Card title="Can we cover it?" icon={Users}>
                <div className="fields">
                  <NumberField key={`cash-${steps.round}`} {...field("cashAvailable")} label="Cash we have (optional)" kind="money" />
                  <NumberField key={`share-${steps.round}`} {...field("myShare")} label="My share" kind="percent" />
                </div>
                <table className="statement">
                  <caption className="visually-hidden">Cash and shares</caption>
                  <tbody>
                    {left !== null && (
                      <tr className="is-total">
                        <th scope="row">{left < 0 ? "Short by" : "Cash left over"}</th>
                        <td className={left < 0 ? "is-loss" : undefined}>{formatMoney(Math.abs(left))}</td>
                      </tr>
                    )}
                    <tr>
                      <th scope="row">I pay {formatRate(share)}</th>
                      <td>{formatMoney(result.outOfPocket * share)}</td>
                    </tr>
                    <tr>
                      <th scope="row">My partner pays {formatRate(1 - share)}</th>
                      <td>{formatMoney(result.outOfPocket * (1 - share))}</td>
                    </tr>
                  </tbody>
                </table>
              </Card>
              <button
                type="button"
                className="button button-main"
                onClick={() => {
                  openNew(asDeal(typed, result));
                  openCalculator("/");
                }}
              >
                Save as a deal
              </button>
              <p className="help">This opens a new deal with these numbers in it, so you can add the selling costs and see the profit.</p>
            </>
          )}
        </>
      }
    >
      <Card title="Property information" icon={House}>
        <div className="fields" key={`house-${steps.round}`}>
          <NumberField {...field("arv")} label="After repair value (ARV)" term="arv" kind="money" />
          <NumberField {...field("purchasePrice")} label="Purchase price" term="purchasePrice" kind="money" />
          <NumberField {...field("rehabCost")} label="Rehab cost" term="rehab" kind="money" />
          <NumberField {...field("months")} label="Months held" term="months" unit="months" />
        </div>
      </Card>
      <Card title="Loan" icon={Landmark}>
        <div className="fields" key={`loan-${steps.round}`}>
          <NumberField {...field("purchasePct")} label="Percent of price" kind="percent" />
          <NumberField {...field("rehabPct")} label="Percent of rehab" kind="percent" />
          <NumberField {...field("maxLoanPct")} label="Max loan, percent of ARV" term="arvLimit" kind="percent" />
          <NumberField {...field("pointsPct")} label="Points" term="points" kind="percent" />
          <NumberField {...field("closingPct")} label="Lender and closing costs" kind="percent" help="A percent of the loan" />
          <NumberField {...field("annualRate")} label="Interest rate, per year" term="interestRate" kind="percent" />
          <SelectField<InterestOn>
            id="interestOn"
            label="Interest is charged on"
            term="interestOn"
            value={typed.interestOn}
            onChange={(value) => set("interestOn", value)}
            options={[
              { value: "full", label: "The full loan" },
              { value: "drawn", label: "Only money drawn so far" },
            ]}
          />
          {typed.interestOn === "drawn" && <NumberField {...field("rehabMonths")} label="Rehab months" term="rehabMonths" unit="months" />}
        </div>
      </Card>
      <Card title="Monthly costs and draws" icon={CalendarClock}>
        <div className="fields" key={`costs-${steps.round}`}>
          <NumberField {...field("taxesPerYear")} label="Property taxes, yearly" term="propertyTaxes" kind="money" />
          <NumberField {...field("insurancePerYear")} label="Insurance, yearly" term="insurance" kind="money" />
          <NumberField {...field("utilitiesPerMonth")} label="Utilities, monthly" kind="money" />
          <NumberField {...field("hoaPerMonth")} label="HOA, monthly" term="hoa" kind="money" />
          <NumberField {...field("draws")} label="Number of draws" term="draws" />
          <NumberField {...field("feePerDraw")} label="Fee for each draw" term="drawFee" kind="money" />
        </div>
      </Card>
      <p className="help">Estimate only. Ask your lender for a written fee sheet before you commit.</p>
    </Frame>
  );
}
