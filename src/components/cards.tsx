"use client";

import { CalendarDays, CreditCard, HandCoins, Handshake, House, Target } from "lucide-react";
import type { ReactNode } from "react";
import type { TermId } from "@/config/terms";
import { positive } from "@/lib/calc";
import { extraLoanBasis, targetText, type Deal, type LoanBasis, type Num, type NumberKey, type Numbers } from "@/lib/deal";
import { formatMoney, formatPercent, formatRate } from "@/lib/format";
import { useApp, useStore } from "@/lib/store";
import { Card } from "./card";
import { CalculatorLink } from "./calculator-link";
import { DealNumber, DealSelect, DealText, NumberField } from "./fields";
import { OPEN_TOOLS_EVENT } from "./tools-panel";

/** Points, closing costs and fees are often a small part of a percent. The other percents never are. */
const SMALL = 0.0025;
const USUAL = 0.01;

/**
 * A percent field that asks about a likely typing mistake, such as 0.02 for 2 percent. It never changes a number
 * by itself. A lender's percent below half is most likely the buyer's own share.
 */
function PercentField({ name, label, term, help, under = USUAL, lender }: { name: NumberKey; label: string; term?: TermId; help?: ReactNode; under?: number; lender?: boolean }) {
  const value = useApp((app) => app.deal[name]) ?? 0;
  const { updateDeal } = useStore();
  const tiny = value > 0 && value < under;
  const flipped = !tiny && Boolean(lender) && value > 0 && value < 0.5;
  const better = Number((tiny ? value * 100 : 1 - value).toPrecision(12));
  const warning = (tiny || flipped) && (
    <>
      {tiny ? `This is ${formatRate(value)}. Did you mean ${formatRate(better)}?` : `This is the lender's part. If you pay ${formatRate(value)}, type ${formatRate(better)}.`}{" "}
      <button type="button" className="link-button" onClick={() => updateDeal({ [name]: better })}>
        Use {formatRate(better)}
      </button>
    </>
  );
  return <DealNumber name={name} label={label} term={term} kind="percent" help={warning || help} />;
}

/** The groups of fields. More than one calculator uses most of them, always with the same numbers. */
interface Props {
  deal: Deal;
  numbers: Numbers;
}

function More({ label, children }: { label: string; children: ReactNode }) {
  return (
    <details className="more">
      <summary>{label}</summary>
      <div className="fields">{children}</div>
    </details>
  );
}

/** One rehab cost for every calculator. It comes from the Rehab estimator until someone types over it. */
function RehabCost({ deal, numbers: { rehab, result } }: Props) {
  const round = useApp((app) => app.round);
  const { updateDeal } = useStore();
  const fromList = deal.rehabFrom === "list";
  // Before the cushion, because that is how a contractor's price per square foot is quoted.
  const work = fromList ? rehab.beforeCushion : positive(deal.rehabCost);
  const each = deal.sqft && work > 0 ? ` ${formatMoney(work / deal.sqft)} per square foot.` : "";
  return (
    <>
      <NumberField
        key={round}
        id="rehabCost"
        label="Rehab cost"
        term="rehab"
        kind="money"
        value={fromList ? Math.round(rehab.total) : deal.rehabCost}
        onChange={(rehabCost) => updateDeal({ rehabCost, rehabFrom: "total" })}
        help={
          fromList ? (
            <>
              From your <CalculatorLink path="/rehab">Rehab estimator</CalculatorLink>.{each}
            </>
          ) : rehab.total > 0 ? (
            <button type="button" className="link-button" onClick={() => updateDeal({ rehabFrom: "list" })}>
              Use {formatMoney(rehab.total)} from the Rehab estimator
            </button>
          ) : (
            <>
              {each || "Not sure?"} <CalculatorLink path="/rehab">Add it up item by item</CalculatorLink>
            </>
          )
        }
      />
      {deal.rehabFrom === "total" && (
        <div className="span-all">
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={positive(deal.addCushion) > 0}
              onChange={(e) => updateDeal({ addCushion: e.target.checked ? 1 : 0 })}
            />
            Add a cushion for surprises
          </label>
          {positive(deal.addCushion) > 0 && positive(deal.rehabCost) > 0 && (
            <p className="help">
              {formatMoney(deal.rehabCost ?? 0)} + {formatRate(positive(deal.cushionPct))} cushion = {formatMoney(result.rehab)}
            </p>
          )}
        </div>
      )}
    </>
  );
}

export function PropertyCard({ deal, numbers, short }: Props & { short?: boolean }) {
  const { maxOffer, target } = numbers;
  return (
    <Card title={short ? "Property details" : "Property information"} icon={House}>
      <div className="fields">
        {!short && <DealText name="address" label="Property address" autoComplete="street-address" wide />}
        <DealNumber name="arv" label="After repair value (ARV)" term="arv" kind="money" help={
          <button
            type="button"
            className="link-button"
            onClick={() => window.dispatchEvent(new CustomEvent(OPEN_TOOLS_EVENT, { detail: { group: "arv" } }))}
          >
            How to find the ARV
          </button>
        } />
        <DealNumber
          name="purchasePrice"
          label="Purchase price"
          term="purchasePrice"
          kind="money"
          help={
            maxOffer !== null && target.value > 0 && !short
              ? `Max offer for a ${targetText(target)}: ${formatMoney(maxOffer)}`
              : undefined
          }
        />
        <RehabCost deal={deal} numbers={numbers} />
        <DealNumber name="months" label="Months held" term="months" unit="months" help="A full gut usually takes 4 to 5 months of work, 1 to 2 on the market and 1 to close." />
      </div>
      {!short && (
        <More label="More about the property (optional)">
          <DealNumber name="sqft" label="Square feet" unit="sq ft" />
          <DealText name="closingDate" label="Closing date" type="date" />
          <DealNumber name="beds" label="Beds" />
          <DealNumber name="baths" label="Baths" />
          <DealNumber name="units" label="Units" term="units" />
          <DealNumber name="asIsValue" label="As-is value" term="asIs" kind="money" />
          <DealSelect
            name="occupied"
            label="Is anyone living there?"
            options={[
              { value: "", label: "Not sure" },
              { value: "Yes", label: "Yes" },
              { value: "No", label: "No" },
            ]}
          />
          <DealText name="exitPlan" label="Exit plan" term="exitPlan" />
          <DealText name="evaluator" label="Evaluated by" autoComplete="name" />
          <DealText name="notes" label="Description and notes" type="long" help="These go on the PDF." wide />
        </More>
      )}
    </Card>
  );
}

const bases: { value: LoanBasis; label: string }[] = [
  { value: "purchaseAndRehab", label: "Percent of price, and percent of rehab" },
  { value: "purchasePlusRehab", label: "Percent of price plus rehab" },
  { value: "arv", label: "Percent of after repair value" },
  { value: "purchasePrice", label: "Percent of purchase price" },
  { value: "amount", label: "A set dollar amount" },
  { value: "approved", label: "What the lender approved" },
  { value: "none", label: "No loan, all cash" },
];
const percentOf = {
  purchasePlusRehab: "Percent of price plus rehab",
  arv: "Percent of ARV",
  purchasePrice: "Percent of price",
};

/** The other side of a lender's percent, so nobody types their own share where the lender's goes. */
const youPay = (lender: Num) => {
  const yours = Math.max(0, 1 - Math.max(0, lender ?? 0));
  return yours > 0 ? `You pay the other ${formatRate(yours)}` : "You pay none of it";
};

/** What the loan comes to, and why it is smaller than its percents when a limit applies. */
function LoanAmount({ deal, numbers: { result } }: Props) {
  if (result.loan === 0) return null;
  const { limitedBy } = result.loans[0];
  return (
    <p className="note">
      Loan of <strong>{formatMoney(result.loan)}</strong>: {formatMoney(result.purchaseLoan)} for the house and{" "}
      {formatMoney(result.rehabLoan)} for the rehab.
      {limitedBy === "arvCap" && ` It was cut to fit the lender's limit of ${formatRate(deal.maxPctOfArv ?? 0)} of ARV.`}
      {limitedBy === "cost" && " A loan cannot be more than the price and rehab, so it stops there."}
    </p>
  );
}

export function LoanCard({ deal, numbers }: Props) {
  const { loanBasis } = deal;
  const extensionApplies = deal.loanLength !== null && positive(deal.months) > positive(deal.loanLength) && positive(deal.extensionFeePct) > 0;
  const extraPercent = percentOf[extraLoanBasis(loanBasis)];
  // It only changes the numbers when interest is charged on money drawn, so that is when it is in plain sight.
  const rehabMonths = <DealNumber name="rehabMonths" label="How long the rehab takes" term="rehabMonths" unit="months" />;
  return (
    <Card title="Loan terms" icon={CreditCard}>
      <div className="fields">
        <DealSelect
          name="loanBasis"
          label="Loan is based on"
          term="loanBasis"
          options={bases}
          wide={loanBasis === "purchaseAndRehab" || loanBasis === "none" || loanBasis === "approved"}
        />
        {loanBasis !== "none" && (
          <>
            {loanBasis === "purchaseAndRehab" ? (
              <>
                <PercentField name="purchaseLoanPct" label="Lender pays, percent of price" lender help={youPay(deal.purchaseLoanPct)} />
                <PercentField name="rehabLoanPct" label="Lender pays, percent of rehab" lender help={youPay(deal.rehabLoanPct)} />
              </>
            ) : loanBasis === "amount" ? (
              <DealNumber name="loanAmount" label="Loan amount" kind="money" />
            ) : loanBasis === "approved" ? (
              <>
                <DealNumber name="approvedPurchaseLoan" label="Lender approved, for the house" kind="money" />
                <DealNumber name="approvedRehabLoan" label="Lender approved, for the rehab" kind="money" />
              </>
            ) : (
              <PercentField name="loanPct" label={percentOf[loanBasis as keyof typeof percentOf] ?? "Percent"} />
            )}
            {loanBasis !== "approved" && (
              <PercentField name="maxPctOfArv" label="Max loan, percent of ARV" term="arvLimit" />
            )}
            <PercentField name="pointsPct" label="Points" term="points" under={SMALL} />
            <PercentField name="annualRate" label="Interest rate, per year" term="interestRate" />
            <DealSelect
              name="interestOn"
              label="Interest is charged on"
              term="interestOn"
              options={[
                { value: "full", label: "Full loan, from day one" },
                { value: "drawn", label: "Money drawn so far" },
              ]}
            />
            {deal.interestOn === "drawn" && rehabMonths}
            <DealNumber
              name="draws"
              label="Number of rehab draws"
              term="draws"
              help={deal.interestOn === "drawn" && positive(deal.draws) < 1 ? "Add the number of draws. Until then, interest is on the full loan." : undefined}
            />
            <DealNumber name="feePerDraw" label="Fee for each draw" term="drawFee" kind="money" />
            <DealNumber name="loanLength" label="Loan length" unit="months" />
            <PercentField name="extensionFeePct" label="Extension fee, percent of the loan" under={SMALL} />
            {extensionApplies && (() => {
              const extraMonths = (deal.months ?? 0) - (deal.loanLength ?? 0);
              return (
                <p className="help span-all">
                  You plan to hold this {numbers.result.months} months and the loan is due at {deal.loanLength} months.{" "}
                  {extraMonths > 1 ? `${extraMonths} extra months add` : "One extra month adds"} about{" "}
                  {formatMoney(numbers.result.extensionFee)} in extension fees, on top of interest.{" "}
                  Ask your lender how theirs works.
                </p>
              );
            })()}
          </>
        )}
      </div>
      {loanBasis !== "none" && (
        <>
          <LoanAmount deal={deal} numbers={numbers} />
          <More label="Second loan, third loan and other lender fees">
            <DealNumber name="lenderFees" label="Other lender fees" term="lenderFees" kind="money" />
            {deal.interestOn === "full" && rehabMonths}
            <DealNumber name="secondPct" label={`Second loan: ${extraPercent.toLowerCase().replace("arv", "ARV")}`} term="extraLoan" kind="percent" />
            <DealNumber name="secondPointsPct" label="Second loan: points" kind="percent" />
            <DealNumber name="secondRate" label="Second loan: interest rate" kind="percent" />
            <DealNumber name="thirdPct" label={`Third loan: ${extraPercent.toLowerCase().replace("arv", "ARV")}`} kind="percent" />
            <DealNumber name="thirdPointsPct" label="Third loan: points" kind="percent" />
            <DealNumber name="thirdRate" label="Third loan: interest rate" kind="percent" />
          </More>
        </>
      )}
    </Card>
  );
}

export function HoldingCard({ deal }: { deal: Deal }) {
  const { updateDeal } = useStore();
  return (
    <Card title="Holding costs" icon={CalendarDays} term="holding">
      <div className="fields fields-three">
        <DealNumber name="taxesPerYear" label="Property taxes, yearly" term="propertyTaxes" kind="money" />
        <DealNumber name="insurancePerYear" label="Insurance, yearly" term="insurance" kind="money" />
        <div className="span-all">
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={positive(deal.insuranceAtClosing) > 0}
              onChange={(e) => updateDeal({ insuranceAtClosing: e.target.checked ? 1 : 0 })}
            />
            First 6 months are paid at closing
          </label>
        </div>
        <DealNumber name="hoaPerMonth" label="HOA, monthly" term="hoa" kind="money" />
        <DealNumber name="gasPerMonth" label="Gas, monthly" kind="money" />
        <DealNumber name="waterPerMonth" label="Water, monthly" kind="money" />
        <DealNumber name="electricPerMonth" label="Electricity, monthly" kind="money" />
        <DealNumber name="otherUtilitiesPerMonth" label="Other utilities, monthly" kind="money" />
        <DealNumber name="otherPerMonth" label="Other costs, monthly" kind="money" />
      </div>
    </Card>
  );
}

export function BuyingCard() {
  return (
    <Card title="Buying costs" icon={HandCoins} term="buyingCosts">
      <div className="fields fields-three">
        <DealNumber name="titleFixed" label="Title, set fee" term="title" kind="money" />
        <PercentField name="titlePct" label="Title and closing, percent" under={SMALL} />
        <DealSelect
          name="titleBase"
          label="Percent is of the"
          term="titleBase"
          options={[
            { value: "purchasePrice", label: "Price" },
            { value: "loanAmount", label: "Loan" },
          ]}
        />
        <DealNumber name="escrow" label="Escrow or attorney" term="escrow" kind="money" />
        <DealNumber name="recording" label="Recording fees" term="recording" kind="money" />
        <DealNumber name="otherBuying" label="Other buying costs" kind="money" />
      </div>
    </Card>
  );
}

export function SellingCard() {
  return (
    <Card title="Selling costs" icon={Handshake} term="sellingCosts">
      <div className="fields fields-three">
        <PercentField name="agentPct" label="Agent fees" term="agentFees" />
        <PercentField name="concessionPct" label="Concessions" term="concessions" under={SMALL} />
        <PercentField name="transferPct" label="Transfer fees" term="transfer" under={SMALL} />
        <DealNumber name="staging" label="Staging" term="staging" kind="money" help="Usually $3,000 to $4,000" />
        <DealNumber name="marketing" label="Marketing" kind="money" />
        <DealNumber name="warranty" label="Home warranty" term="warranty" kind="money" />
        <DealNumber name="sellingEscrow" label="Escrow or attorney" kind="money" />
        <DealNumber name="sellingRecording" label="Recording fees" kind="money" />
        <DealNumber name="otherSelling" label="Other selling costs" kind="money" />
      </div>
    </Card>
  );
}

/** The target, and the most you can pay and still reach it. */
export function MaxOfferCard({ deal, numbers: { result, target, maxOffer, atMaxOffer } }: Props) {
  const { updateDeal } = useStore();
  const room = (maxOffer ?? 0) - result.purchasePrice;
  return (
    <Card title="Max offer" icon={Target} term="maxOffer">
      <div className="fields">
        <DealSelect
          name="targetKind"
          label="What you want to make"
          term="target"
          options={[
            { value: "returnOnCost", label: "A return on total cost" },
            { value: "profit", label: "A dollar profit" },
            { value: "salePrice", label: "A percent of the sale price" },
          ]}
        />
        {deal.targetKind === "profit" ? (
          <DealNumber name="targetProfit" label="Target profit" kind="money" />
        ) : (
          <PercentField
            name="targetReturn"
            label={deal.targetKind === "salePrice" ? "Percent of the sale price" : "Target return"}
            term={deal.targetKind === "salePrice" ? "target" : "returnOnCost"}
            help={deal.targetKind === "salePrice" ? "Your profit must be this percent of the sale price." : undefined}
          />
        )}
      </div>
      {maxOffer === null || atMaxOffer === null ? (
        <p className="note">
          {result.arv > 0
            ? `No price gets you to a ${targetText(target)}. The rehab and costs already use up the sale price.`
            : "Add the after repair value to see the most you can pay."}
        </p>
      ) : (
        <div className="offer">
          <p className="offer-value">{formatMoney(maxOffer)}</p>
          <p>
            {result.purchasePrice === 0
              ? `The most you can pay for a ${targetText(target)}.`
              : room >= 0
                ? `You have ${formatMoney(room)} of room before you drop below a ${targetText(target)}.`
                : `Your price is ${formatMoney(-room)} too high for a ${targetText(target)}.`}
          </p>
          <dl>
            <div>
              <dt>Profit</dt>
              <dd>{formatMoney(atMaxOffer.profit)}</dd>
            </div>
            <div>
              <dt>Cash needed</dt>
              <dd>{formatMoney(atMaxOffer.cashNeeded)}</dd>
            </div>
            <div>
              <dt>Return</dt>
              <dd>{formatPercent(atMaxOffer.returnOnCost ?? 0)}</dd>
            </div>
          </dl>
          <button
            type="button"
            className="button"
            disabled={deal.purchasePrice === maxOffer}
            onClick={() => updateDeal({ purchasePrice: maxOffer })}
          >
            Use the max offer as my price
          </button>
        </div>
      )}
    </Card>
  );
}
