"use client";

import { CalendarClock, CreditCard, Hammer, KeyRound, Landmark, Users, Wallet } from "lucide-react";
import { useEffect, useState } from "react";
import { positive } from "@/lib/calc";
import type { Num } from "@/lib/deal";
import { formatMoney, formatRate } from "@/lib/format";
import { newDeal } from "@/lib/saved-deal";
import { useApp, useDeal, useStore } from "@/lib/store";
import { afterClosingTable, closingTable, financingTable } from "@/lib/tables";
import { Calculator } from "./calculator";
import { Card } from "./card";
import { BuyingCard, HoldingCard, LoanCard, PropertyCard } from "./cards";
import { NumberField } from "./fields";
import { AnswerCard, ResultTable, Tiles } from "./results";

/** What only this page asks, about the person and not the house. It stays on this device. */
interface Own {
  cashAvailable: Num;
  myShare: Num;
}
const startingOwn: Own = { cashAvailable: null, myShare: 0.5 };

const ownKey = (person: string) => `out-of-pocket:${person}`;
type Kept = Record<string, unknown>;
function readKept(person: string): Kept | null {
  try {
    const kept = JSON.parse(localStorage.getItem(ownKey(person)) ?? "null");
    return typeof kept === "object" ? kept : null;
  } catch {
    return null;
  }
}
function keep(person: string, own: Kept) {
  try {
    localStorage.setItem(ownKey(person), JSON.stringify(own));
  } catch {
    // It still works until the page is closed.
  }
}
const number = (value: unknown): Num => (typeof value === "number" && Number.isFinite(value) ? value : null);

/** This page used to keep its own copy of the house. Turns one that is still on this device into a house. */
const oldHouse = (kept: Kept) => ({
  ...newDeal(),
  arv: number(kept.arv),
  purchasePrice: number(kept.purchasePrice),
  rehabCost: number(kept.rehabCost),
  months: number(kept.months),
  purchaseLoanPct: number(kept.purchasePct),
  rehabLoanPct: number(kept.rehabPct),
  maxPctOfArv: number(kept.maxLoanPct),
  pointsPct: number(kept.pointsPct),
  titlePct: number(kept.closingPct),
  annualRate: number(kept.annualRate),
  interestOn: kept.interestOn === "drawn" ? ("drawn" as const) : ("full" as const),
  rehabMonths: kept.interestOn === "drawn" ? number(kept.rehabMonths) : null,
  draws: number(kept.draws),
  feePerDraw: number(kept.feePerDraw),
  taxesPerYear: number(kept.taxesPerYear),
  insurancePerYear: number(kept.insurancePerYear),
  gasPerMonth: number(kept.utilitiesPerMonth),
  hoaPerMonth: number(kept.hoaPerMonth),
  defaults: [],
  // Override new defaults so this old house matches what was saved.
  titleBase: "loanAmount" as const,
  addCushion: null,
  loanLength: null,
  extensionFeePct: null,
  insuranceAtClosing: null,
});

/** The same house and the same math as the other calculators, seen as one question: how much of our own cash goes in? */
export function OutOfPocketCalculator() {
  const { deal, numbers } = useDeal();
  const { person, openNew } = useStore();
  const round = useApp((app) => app.round);
  const [own, setOwn] = useState(startingOwn);
  const [old, setOld] = useState<Kept | null>(null);

  useEffect(() => {
    const kept = readKept(person);
    if (!kept) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the server cannot see what this browser kept
    setOwn({ cashAvailable: number(kept.cashAvailable), myShare: number(kept.myShare) });
    if (positive(number(kept.purchasePrice)) > 0) setOld(kept);
  }, [person]);
  const change = (next: Partial<Own>) => {
    const changed = { ...own, ...next };
    setOwn(changed);
    keep(person, { ...old, ...changed });
  };
  const closeOld = () => {
    setOld(null);
    keep(person, { ...own });
  };

  const { result, rating } = numbers;
  const priced = result.purchasePrice > 0;
  const show = (value: number) => formatMoney(priced ? value : 0);
  const capped = result.loans.some(({ limitedBy }) => limitedBy === "arvCap");
  const left = own.cashAvailable === null ? null : own.cashAvailable - result.cashNeeded;
  const share = Math.min(1, positive(own.myShare));

  return (
    <Calculator
      icon={Wallet}
      title="Out-of-pocket calculator"
      lead="How much of your own cash this deal takes"
      bar={[
        { label: "Out of pocket", value: show(result.cashNeeded) },
        { label: "At closing", value: show(result.cashAtClosing) },
      ]}
      results={
        <>
          {old && (
            <div className="note">
              <p>
                <strong>Every calculator now uses the same house.</strong> The numbers you typed here before, for a{" "}
                {formatMoney(number(old.purchasePrice) ?? 0)} house, are still on this device.
              </p>
              <button
                type="button"
                className="button"
                onClick={() => {
                  openNew(oldHouse(old));
                  closeOld();
                }}
              >
                Open them as a new house
              </button>
              <button type="button" className="link-button" onClick={closeOld}>
                Remove them
              </button>
            </div>
          )}
          <AnswerCard
            label="Out of pocket"
            term="cashNeeded"
            value={show(result.cashNeeded)}
            rating={rating}
            note={
              priced ? (
                <>
                  At closing <strong>{show(result.cashAtClosing)}</strong>, after closing <strong>{show(result.cashDuringJob)}</strong>
                </>
              ) : (
                "Add the purchase price and ARV to start"
              )
            }
          />
          {priced && (
            <>
              {capped && (
                <p className="note">
                  The lender&apos;s limit is {formatRate(positive(deal.maxPctOfArv))} of ARV, so you cover {formatMoney(result.downPayment)} of the price
                  and {formatMoney(result.rehabNotCovered)} of the rehab.
                </p>
              )}
              <Tiles
                tiles={[
                  { label: "Total loan", value: formatMoney(result.loan), icon: Landmark },
                  { label: "Held for the rehab", value: formatMoney(result.rehabLoan), icon: Hammer, term: "heldForRehab" },
                ]}
              />
              <ResultTable table={closingTable(numbers)} icon={KeyRound} />
              <ResultTable table={afterClosingTable(numbers)} icon={CalendarClock} />
              <ResultTable table={financingTable(numbers)} icon={CreditCard} folded />
              <Card title="Can we cover it?" icon={Users}>
                <div className="fields">
                  <NumberField
                    key={`cash-${round}`}
                    id="cashAvailable"
                    label="Cash we have (optional)"
                    kind="money"
                    value={own.cashAvailable}
                    onChange={(cashAvailable) => change({ cashAvailable })}
                  />
                  <NumberField
                    key={`share-${round}`}
                    id="myShare"
                    label="My share"
                    kind="percent"
                    value={own.myShare}
                    isDefault={own.myShare === startingOwn.myShare}
                    onChange={(myShare) => change({ myShare })}
                  />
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
                      <td>{formatMoney(result.cashNeeded * share)}</td>
                    </tr>
                    <tr>
                      <th scope="row">My partner pays {formatRate(1 - share)}</th>
                      <td>{formatMoney(result.cashNeeded * (1 - share))}</td>
                    </tr>
                  </tbody>
                </table>
              </Card>
            </>
          )}
        </>
      }
    >
      <PropertyCard deal={deal} numbers={numbers} short />
      <LoanCard deal={deal} numbers={numbers} />
      <BuyingCard />
      <HoldingCard deal={deal} />
    </Calculator>
  );
}
