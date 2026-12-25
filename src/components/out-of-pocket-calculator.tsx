"use client";

import { CalendarDays, Landmark, Wallet } from "lucide-react";
import { useReducer, useState } from "react";
import { calcOutOfPocket, type OutOfPocketInput } from "@/lib/calc";
import { formatMoney, formatPercent } from "@/lib/format";
import { newDeal } from "@/lib/saved-deal";
import { replaceAll } from "@/lib/store";
import { Card } from "./card";
import { NumberField } from "./fields";

/* ---------------------------------------------------------------- state */

const DEFAULTS: OutOfPocketInput = {
  arv: 0,
  purchasePrice: 0,
  rehabCost: 0,
  months: 7,
  purchasePct: 0.9,
  rehabPct: 1.0,
  maxLoanPct: 0.65,
  pointsPct: 0.02,
  closingPct: 0.02,
  annualRate: 0.13,
  interestOn: "full",
  rehabMonths: 4,
  draws: 3,
  feePerDraw: 0,
  taxesPerYear: 0,
  insurancePerYear: 0,
  utilitiesPerMonth: 0,
  hoaPerMonth: 0,
};

type Num = number | null;

interface LocalState {
  arv: Num;
  purchasePrice: Num;
  rehabCost: Num;
  months: Num;
  purchasePct: Num;
  rehabPct: Num;
  maxLoanPct: Num;
  pointsPct: Num;
  closingPct: Num;
  annualRate: Num;
  interestOn: "full" | "drawn";
  rehabMonths: Num;
  draws: Num;
  feePerDraw: Num;
  taxesPerYear: Num;
  insurancePerYear: Num;
  utilitiesPerMonth: Num;
  hoaPerMonth: Num;
  cashAvailable: Num;
  partnerSplit: Num;
  showSplit: boolean;
}

const INIT: LocalState = {
  ...DEFAULTS,
  arv: null,
  purchasePrice: null,
  rehabCost: null,
  months: 7,
  cashAvailable: null,
  partnerSplit: 50,
  showSplit: false,
};

type Action = { field: keyof LocalState; value: Num | boolean | "full" | "drawn" };

function reducer(state: LocalState, action: Action): LocalState {
  return { ...state, [action.field]: action.value };
}

function toInput(s: LocalState): OutOfPocketInput {
  return {
    arv: s.arv ?? 0,
    purchasePrice: s.purchasePrice ?? 0,
    rehabCost: s.rehabCost ?? 0,
    months: s.months ?? 0,
    purchasePct: s.purchasePct ?? 0,
    rehabPct: s.rehabPct ?? 0,
    maxLoanPct: s.maxLoanPct ?? 0,
    pointsPct: s.pointsPct ?? 0,
    closingPct: s.closingPct ?? 0,
    annualRate: s.annualRate ?? 0,
    interestOn: s.interestOn,
    rehabMonths: s.rehabMonths ?? 0,
    draws: s.draws ?? 0,
    feePerDraw: s.feePerDraw ?? 0,
    taxesPerYear: s.taxesPerYear ?? 0,
    insurancePerYear: s.insurancePerYear ?? 0,
    utilitiesPerMonth: s.utilitiesPerMonth ?? 0,
    hoaPerMonth: s.hoaPerMonth ?? 0,
  };
}

/* ---------------------------------------------------------------- display helpers */

function money(n: number, zeroDash = false): string {
  if (zeroDash && n === 0) return "—";
  return formatMoney(n);
}

function pct(n: number): string {
  return formatPercent(n, 1);
}

/* ---------------------------------------------------------------- row */

function Row({
  label,
  value,
  indent,
  total,
  muted,
}: {
  label: string;
  value: string;
  indent?: boolean;
  total?: boolean;
  muted?: boolean;
}) {
  return (
    <tr className={total ? "is-total" : undefined}>
      <th scope="row" style={indent ? { paddingInlineStart: "1.25rem", fontWeight: 400 } : undefined}>
        {muted ? <span style={{ color: "var(--gray)" }}>{label}</span> : label}
      </th>
      <td style={muted ? { color: "var(--gray)" } : undefined}>{value}</td>
    </tr>
  );
}

/* ---------------------------------------------------------------- component */

export function OutOfPocketCalculator() {
  const [s, dispatch] = useReducer(reducer, INIT);
  const [showCosts, setShowCosts] = useState(false);

  const set = (field: keyof LocalState) => (value: Num | boolean | "full" | "drawn") =>
    dispatch({ field, value });

  const result = calcOutOfPocket(toInput(s));
  const hasPrice = (s.purchasePrice ?? 0) > 0;
  const show = (n: number) => (hasPrice ? money(n) : "—");

  const hasMonthly = result.holdingCosts > 0;

  const splitPct = Math.min(100, Math.max(0, s.partnerSplit ?? 50)) / 100;
  const myShare = result.outOfPocket * splitPct;
  const partnerShare = result.outOfPocket * (1 - splitPct);

  const cashLeft =
    s.cashAvailable !== null ? (s.cashAvailable ?? 0) - result.outOfPocket : null;

  return (
    <div className="shell">
      {/* Title band */}
      <header className="band on-navy">
        <span className="band-icon" aria-hidden>
          <Wallet size={32} strokeWidth={1.75} />
        </span>
        <div className="band-text">
          <h1>Out-of-pocket calculator</h1>
          <p>How much of your own cash this hard-money deal takes</p>
        </div>
      </header>

      <div className="columns">
        {/* ---- LEFT: inputs ---- */}
        <div className="stack">
          <Card icon={Landmark} title="Property and loan">
            <div className="fields">
              <NumberField
                id="arv"
                label="After repair value (ARV)"
                value={s.arv}
                onChange={set("arv")}
                kind="money"
              />
              <NumberField
                id="purchasePrice"
                label="Purchase price"
                value={s.purchasePrice}
                onChange={set("purchasePrice")}
                kind="money"
              />
              <NumberField
                id="rehabCost"
                label="Rehab cost"
                value={s.rehabCost}
                onChange={set("rehabCost")}
                kind="money"
              />
              <NumberField
                id="months"
                label="Months held"
                value={s.months}
                onChange={set("months")}
                kind="plain"
                unit="months"
                isDefault={s.months === DEFAULTS.months}
              />
            </div>

            <details className="more" open>
              <summary>Loan terms</summary>
              <div className="fields">
                <NumberField
                  id="purchasePct"
                  label="Loan — percent of purchase"
                  value={s.purchasePct}
                  onChange={set("purchasePct")}
                  kind="percent"
                  isDefault={s.purchasePct === DEFAULTS.purchasePct}
                />
                <NumberField
                  id="rehabPct"
                  label="Loan — percent of rehab"
                  value={s.rehabPct}
                  onChange={set("rehabPct")}
                  kind="percent"
                  isDefault={s.rehabPct === DEFAULTS.rehabPct}
                />
                <NumberField
                  id="maxLoanPct"
                  label="Lender cap — max percent of ARV"
                  value={s.maxLoanPct}
                  onChange={set("maxLoanPct")}
                  kind="percent"
                  isDefault={s.maxLoanPct === DEFAULTS.maxLoanPct}
                />
                <NumberField
                  id="pointsPct"
                  label="Points"
                  value={s.pointsPct}
                  onChange={set("pointsPct")}
                  kind="percent"
                  isDefault={s.pointsPct === DEFAULTS.pointsPct}
                />
                <NumberField
                  id="closingPct"
                  label="Lender closing costs"
                  value={s.closingPct}
                  onChange={set("closingPct")}
                  kind="percent"
                  isDefault={s.closingPct === DEFAULTS.closingPct}
                />
                <NumberField
                  id="annualRate"
                  label="Interest rate"
                  value={s.annualRate}
                  onChange={set("annualRate")}
                  kind="percent"
                  isDefault={s.annualRate === DEFAULTS.annualRate}
                />

                <div className="field">
                  <div className="field-top">
                    <label htmlFor="interestOn">Interest charged on</label>
                    {s.interestOn === "full" && <span className="default-note">Default</span>}
                  </div>
                  <div className="field-box field-select">
                    <select
                      id="interestOn"
                      value={s.interestOn}
                      onChange={(e) => set("interestOn")(e.target.value as "full" | "drawn")}
                    >
                      <option value="full">Full loan</option>
                      <option value="drawn">Only money drawn</option>
                    </select>
                  </div>
                </div>

                {s.interestOn === "drawn" && (
                  <>
                    <NumberField
                      id="rehabMonths"
                      label="Rehab months"
                      value={s.rehabMonths}
                      onChange={set("rehabMonths")}
                      kind="plain"
                      unit="months"
                      isDefault={s.rehabMonths === DEFAULTS.rehabMonths}
                    />
                    <NumberField
                      id="draws"
                      label="Number of draws"
                      value={s.draws}
                      onChange={set("draws")}
                      kind="plain"
                      isDefault={s.draws === DEFAULTS.draws}
                    />
                  </>
                )}
              </div>
            </details>

            <details className="more" open={showCosts} onToggle={(e) => setShowCosts((e.target as HTMLDetailsElement).open)}>
              <summary>Add monthly costs</summary>
              <div className="fields">
                <NumberField
                  id="taxesPerYear"
                  label="Property taxes, yearly"
                  value={s.taxesPerYear}
                  onChange={set("taxesPerYear")}
                  kind="money"
                />
                <NumberField
                  id="insurancePerYear"
                  label="Insurance, yearly"
                  value={s.insurancePerYear}
                  onChange={set("insurancePerYear")}
                  kind="money"
                />
                <NumberField
                  id="utilitiesPerMonth"
                  label="Utilities and HOA, monthly"
                  value={s.utilitiesPerMonth}
                  onChange={set("utilitiesPerMonth")}
                  kind="money"
                  help="Gas, water, electric, HOA"
                />
                <NumberField
                  id="feePerDraw"
                  label="Fee per draw"
                  value={s.feePerDraw}
                  onChange={set("feePerDraw")}
                  kind="money"
                />
                {s.interestOn === "full" && (
                  <NumberField
                    id="draws-costs"
                    label="Number of draws"
                    value={s.draws}
                    onChange={set("draws")}
                    kind="plain"
                    help="For the draw fee total"
                  />
                )}
              </div>
            </details>
          </Card>

          <p style={{ color: "var(--gray)", fontSize: "0.875rem", padding: "0 0 1rem" }}>
            Estimate only. Ask your lender for a written fee sheet before you commit.
          </p>
        </div>

        {/* ---- RIGHT: results ---- */}
        <section className="stack" aria-label="Results">
          {/* Main answer */}
          <div className={hasPrice ? "answer on-navy" : "answer on-navy"}>
            <p className="answer-label">
              <Wallet aria-hidden size={20} />
              Out of pocket
            </p>
            <p className="answer-value">{show(result.outOfPocket)}</p>
            <p className="answer-note">
              {hasPrice ? (
                <>
                  <strong>{money(result.atClosing)}</strong> at closing,{" "}
                  <strong>{money(result.afterClosing)}</strong> after
                </>
              ) : (
                "Add the purchase price and ARV to start"
              )}
            </p>
          </div>

          {/* ARV cap note */}
          {result.arvCapNote && (
            <p className="table-note" style={{ background: "var(--okay-tint)", borderRadius: "var(--radius)", padding: "10px 14px", margin: 0 }}>
              {result.arvCapNote}
            </p>
          )}

          {/* Breakdown tables */}
          {hasPrice && (
            <>
              <div className="card">
                <table className="statement">
                  <caption style={{ textAlign: "left", fontWeight: 600, padding: "0 0 8px", fontSize: "0.9375rem" }}>
                    At closing
                  </caption>
                  <tbody>
                    <Row label="Down payment" value={money(result.downPayment)} indent />
                    <Row label={`Points (${pct(s.pointsPct ?? 0)})`} value={money(result.points)} indent />
                    <Row label={`Lender closing costs (${pct(s.closingPct ?? 0)})`} value={money(result.closingCosts)} indent />
                    <Row label="At closing" value={money(result.atClosing)} total />
                  </tbody>
                </table>

                <table className="statement" style={{ marginTop: "1.25rem" }}>
                  <caption style={{ textAlign: "left", fontWeight: 600, padding: "0 0 8px", fontSize: "0.9375rem" }}>
                    After closing
                  </caption>
                  <tbody>
                    <Row
                      label={`Interest (${pct(s.annualRate ?? 0)}, ${s.months ?? 0} months${s.interestOn === "drawn" ? ", drawn" : ""})`}
                      value={money(result.interest)}
                      indent
                    />
                    {result.rehabGap > 0 && (
                      <Row label="Rehab gap (not covered by loan)" value={money(result.rehabGap)} indent />
                    )}
                    {result.holdingCosts > 0 && (
                      <Row label="Monthly costs" value={money(result.holdingCosts)} indent />
                    )}
                    {result.drawFees > 0 && (
                      <Row label="Draw fees" value={money(result.drawFees)} indent />
                    )}
                    {!hasMonthly && (
                      <tr>
                        <td colSpan={2} style={{ color: "var(--gray)", fontSize: "0.875rem", fontStyle: "italic" }}>
                          Taxes, insurance and utilities are not included yet.
                        </td>
                      </tr>
                    )}
                    <Row label="After closing" value={money(result.afterClosing)} total />
                  </tbody>
                </table>

                <table className="statement" style={{ marginTop: "1.25rem" }}>
                  <tbody>
                    <Row label="Total out of pocket" value={money(result.outOfPocket)} total />
                  </tbody>
                </table>
              </div>

              {/* Loan details */}
              <div className="card">
                <table className="statement">
                  <caption style={{ textAlign: "left", fontWeight: 600, padding: "0 0 8px", fontSize: "0.9375rem" }}>
                    Loan
                  </caption>
                  <tbody>
                    <Row label="Total loan" value={money(result.loan)} />
                    <Row label="For the purchase" value={money(result.purchaseLoan)} indent />
                    <Row label="Held for rehab" value={money(result.rehabLoan)} indent />
                  </tbody>
                </table>
              </div>

              {/* Cash to front first draw */}
              {result.cashToFrontFirstDraw !== null && result.cashToFrontFirstDraw > 0 && (
                <div className="card">
                  <table className="statement">
                    <tbody>
                      <tr>
                        <th scope="row">Cash to front the first draw</th>
                        <td>{money(result.cashToFrontFirstDraw)}</td>
                      </tr>
                    </tbody>
                  </table>
                  <p className="table-note">
                    The lender usually pays this back after the work is checked. Not included in the total above.
                  </p>
                </div>
              )}

              {/* Optional: cash we have */}
              <div className="card">
                <div className="fields">
                  <NumberField
                    id="cashAvailable"
                    label="Cash we have (optional)"
                    value={s.cashAvailable}
                    onChange={set("cashAvailable")}
                    kind="money"
                    help="Shows how much is left over or short"
                  />
                </div>
                {s.cashAvailable !== null && (
                  <table className="statement" style={{ marginTop: "0.75rem" }}>
                    <tbody>
                      <Row
                        label={cashLeft !== null && cashLeft >= 0 ? "Cash left over" : "Short by"}
                        value={money(Math.abs(cashLeft ?? 0))}
                        muted={cashLeft !== null && cashLeft < 0}
                      />
                    </tbody>
                  </table>
                )}
              </div>

              {/* Save as a deal */}
              <div className="card">
                <p style={{ marginBottom: "0.75rem", color: "var(--gray)", fontSize: "0.875rem" }}>
                  Carry these numbers into the full flip calculator to add selling costs and see profit.
                </p>
                <button
                  type="button"
                  className="button button-main"
                  style={{ width: "100%" }}
                  onClick={() => {
                    const deal = newDeal();
                    replaceAll({
                      ...deal,
                      arv: s.arv,
                      purchasePrice: s.purchasePrice,
                      rehabCost: s.rehabCost,
                      months: s.months,
                      taxesPerYear: s.taxesPerYear,
                      insurancePerYear: s.insurancePerYear,
                      gasPerMonth: s.utilitiesPerMonth,
                      loanBasis: "purchaseAndRehab",
                      purchaseLoanPct: s.purchasePct,
                      rehabLoanPct: s.rehabPct,
                      maxPctOfArv: s.maxLoanPct,
                      pointsPct: s.pointsPct,
                      annualRate: s.annualRate,
                      interestOn: s.interestOn,
                      rehabMonths: s.rehabMonths,
                      draws: s.draws,
                      feePerDraw: s.feePerDraw,
                      lenderFees: s.closingPct !== null ? result.closingCosts : null,
                    });
                    window.location.href = "/";
                  }}
                >
                  Save as a deal
                </button>
              </div>

              {/* Optional: partner split */}
              <div className="card">
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "0.75rem" }}>
                  <span style={{ fontWeight: 600, fontSize: "0.9375rem" }}>Partner split</span>
                  <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "0.875rem", cursor: "pointer" }}>
                    <input
                      type="checkbox"
                      checked={s.showSplit}
                      onChange={(e) => set("showSplit")(e.target.checked)}
                    />
                    Show
                  </label>
                </div>
                {s.showSplit && (
                  <>
                    <div className="fields">
                      <NumberField
                        id="partnerSplit"
                        label="Your share"
                        value={s.partnerSplit}
                        onChange={set("partnerSplit")}
                        kind="percent"
                        isDefault={s.partnerSplit === 50}
                      />
                    </div>
                    <table className="statement" style={{ marginTop: "0.75rem" }}>
                      <tbody>
                        <Row label={`Your share (${pct(splitPct)})`} value={money(myShare)} />
                        <Row label={`Partner's share (${pct(1 - splitPct)})`} value={money(partnerShare)} />
                      </tbody>
                    </table>
                  </>
                )}
              </div>
            </>
          )}
        </section>
      </div>

      {/* Phone bottom bar */}
      <a href="#results" className="results-bar on-navy">
        <span className="results-bar-item">
          <span>Out of pocket</span>
          <strong>{show(result.outOfPocket)}</strong>
        </span>
        <span className="results-bar-item">
          <span>At closing</span>
          <strong>{show(result.atClosing)}</strong>
        </span>
        <CalendarDays aria-hidden size={22} />
        <span className="visually-hidden">See all results</span>
      </a>
    </div>
  );
}
