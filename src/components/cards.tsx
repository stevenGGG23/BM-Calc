"use client";

import { CalendarDays, CreditCard, HandCoins, Handshake, House, Target } from "lucide-react";
import type { ReactNode } from "react";
import { positive } from "@/lib/calc";
import { extraLoanBasis, targetText, type Deal, type LoanBasis, type Num, type Numbers } from "@/lib/deal";
import { formatMoney, formatPercent, formatRate } from "@/lib/format";
import { useApp, useStore } from "@/lib/store";
import { Card } from "./card";
import { CalculatorLink } from "./calculator-link";
import { DealNumber, DealSelect, DealText, NumberField } from "./fields";
import { OPEN_TOOLS_EVENT } from "./tools-panel";

/** Warns when a small-percent field (points, title, etc.) looks like it was typed as a decimal. */
function SmallPctWarning({ value, onFix }: { value: Num; onFix: () => void }) {
  if (!(positive(value) > 0 && positive(value) < 0.0025)) return null;
  return (
    <p className="help span-all" style={{ color: "var(--okay)" }}>
      This looks like it may be in decimal form. Did you mean {formatRate(positive(value) * 100)}?{" "}
      <button type="button" className="link-button" onClick={onFix}>Fix it</button>
    </p>
  );
}

/** Warns when a lender-pays percent field is below 50%, which is unusual. */
function LenderPctWarning({ value, onFix }: { value: Num; onFix: () => void }) {
  if (!(positive(value) > 0 && positive(value) < 0.5)) return null;
  return (
    <p className="help span-all" style={{ color: "var(--okay)" }}>
      Lenders usually pay 70 to 100 percent. Is {formatRate(positive(value))} right?{" "}
      <button type="button" className="link-button" onClick={onFix}>Fix it</button>
    </p>
  );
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
  const each = deal.sqft && result.rehab > 0 ? ` ${formatMoney(result.rehab / deal.sqft)} per square foot.` : "";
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
  const { updateDeal } = useStore();
  const extensionApplies = deal.loanLength !== null && positive(deal.months) > positive(deal.loanLength) && positive(deal.extensionFeePct) > 0;
  const extraPercent = percentOf[extraLoanBasis(loanBasis)];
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
                <DealNumber name="purchaseLoanPct" label="Lender pays, percent of price" kind="percent" help={youPay(deal.purchaseLoanPct)} />
                <LenderPctWarning value={deal.purchaseLoanPct} onFix={() => updateDeal({ purchaseLoanPct: positive(deal.purchaseLoanPct) * 100 })} />
                <DealNumber name="rehabLoanPct" label="Lender pays, percent of rehab" kind="percent" help={youPay(deal.rehabLoanPct)} />
                <LenderPctWarning value={deal.rehabLoanPct} onFix={() => updateDeal({ rehabLoanPct: positive(deal.rehabLoanPct) * 100 })} />
              </>
            ) : loanBasis === "amount" ? (
              <DealNumber name="loanAmount" label="Loan amount" kind="money" />
            ) : loanBasis === "approved" ? (
              <>
                <DealNumber name="approvedPurchaseLoan" label="Lender approved, for the house" kind="money" />
                <DealNumber name="approvedRehabLoan" label="Lender approved, for the rehab" kind="money" />
              </>
            ) : (
              <>
                <DealNumber name="loanPct" label={percentOf[loanBasis as keyof typeof percentOf] ?? "Percent"} kind="percent" />
                <LenderPctWarning value={deal.loanPct} onFix={() => updateDeal({ loanPct: positive(deal.loanPct) * 100 })} />
              </>
            )}
            {loanBasis !== "approved" && (
              <DealNumber name="maxPctOfArv" label="Max loan, percent of ARV" term="arvLimit" kind="percent" />
            )}
            <DealNumber name="pointsPct" label="Points" term="points" kind="percent" />
            <SmallPctWarning value={deal.pointsPct} onFix={() => updateDeal({ pointsPct: positive(deal.pointsPct) * 100 })} />
            <DealNumber name="annualRate" label="Interest rate, per year" term="interestRate" kind="percent" />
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
            <DealNumber name="draws" label="Number of rehab draws" term="draws" />
            <DealNumber name="feePerDraw" label="Fee for each draw" term="drawFee" kind="money" />
            <DealNumber name="loanLength" label="Loan length" unit="months" />
            <DealNumber name="extensionFeePct" label="Extension fee, percent of the loan" kind="percent" />
            <SmallPctWarning value={deal.extensionFeePct} onFix={() => updateDeal({ extensionFeePct: positive(deal.extensionFeePct) * 100 })} />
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
  const deal = useApp((app) => app.deal);
  const { updateDeal } = useStore();
  return (
    <Card title="Buying costs" icon={HandCoins} term="buyingCosts">
      <div className="fields fields-three">
        <DealNumber name="titleFixed" label="Title, set fee" term="title" kind="money" />
        <DealNumber name="titlePct" label="Title and closing, percent" kind="percent" />
        <SmallPctWarning value={deal.titlePct} onFix={() => updateDeal({ titlePct: positive(deal.titlePct) * 100 })} />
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
  const deal = useApp((app) => app.deal);
  const { updateDeal } = useStore();
  return (
    <Card title="Selling costs" icon={Handshake} term="sellingCosts">
      <div className="fields fields-three">
        <DealNumber name="agentPct" label="Agent fees" term="agentFees" kind="percent" />
        <DealNumber name="concessionPct" label="Concessions" term="concessions" kind="percent" />
        <SmallPctWarning value={deal.concessionPct} onFix={() => updateDeal({ concessionPct: positive(deal.concessionPct) * 100 })} />
        <DealNumber name="transferPct" label="Transfer fees" term="transfer" kind="percent" />
        <SmallPctWarning value={deal.transferPct} onFix={() => updateDeal({ transferPct: positive(deal.transferPct) * 100 })} />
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
          <DealNumber
            name="targetReturn"
            label={deal.targetKind === "salePrice" ? "Percent of the sale price" : "Target return"}
            term="returnOnCost"
            kind="percent"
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
