"use client";

import { CalendarClock, CalendarDays, CreditCard, Hammer, HandCoins, KeyRound, Landmark, Tag, Wallet } from "lucide-react";
import { formatMoney } from "@/lib/format";
import { useDeal } from "@/lib/store";
import { afterClosingTable, buyingTable, closingTable, financingTable, holdingTable, offersTable } from "@/lib/tables";
import { Calculator } from "./calculator";
import { BuyingCard, HoldingCard, LoanCard, PropertyCard } from "./cards";
import { AnswerCard, ResultTable, Tiles } from "./results";

export function CashCalculator() {
  const { deal, numbers } = useDeal();
  const { result, rating } = numbers;
  const priced = result.purchasePrice > 0;
  const show = (value: number) => formatMoney(priced ? value : 0);
  const monthlyInterest = result.months > 0 ? result.interest / result.months : 0;

  return (
    <Calculator
      icon={KeyRound}
      title="Cash to close calculator"
      lead="What you bring on closing day, and what you pay after it"
      bar={[
        { label: "Cash to close", value: show(result.cashAtClosing) },
        { label: "Cash in total", value: show(result.cashNeeded) },
      ]}
      results={
        <>
          <AnswerCard
            label="Cash to close"
            term="cashToClose"
            value={show(result.cashAtClosing)}
            rating={rating}
            profit={result.profit}
            note={
              priced ? (
                <>
                  Then <strong>{show(result.cashDuringJob)}</strong> after closing, <strong>{show(result.cashNeeded)}</strong>{" "}
                  in total
                </>
              ) : (
                "Add the purchase price to start"
              )
            }
          />
          <Tiles
            tiles={[
              { label: "Total loan", value: formatMoney(result.loan), icon: Landmark },
              { label: "Loan for the house", value: formatMoney(result.purchaseLoan), icon: CreditCard },
              { label: "Held for the rehab", value: formatMoney(result.rehabLoan), icon: Hammer, term: "heldForRehab" },
              { label: "Monthly interest", value: formatMoney(monthlyInterest), icon: Wallet },
            ]}
          />
          <ResultTable table={closingTable(numbers)} icon={KeyRound} />
          <ResultTable table={afterClosingTable(numbers)} icon={CalendarClock} />
          <ResultTable table={financingTable(numbers)} icon={CreditCard} />
          <ResultTable table={buyingTable(deal, numbers)} icon={HandCoins} />
          <ResultTable table={holdingTable(deal, numbers)} icon={CalendarDays} folded />
          <ResultTable table={offersTable(numbers)} icon={Tag} folded />
        </>
      }
    >
      <PropertyCard deal={deal} numbers={numbers} short />
      <LoanCard deal={deal} numbers={numbers} />
      <BuyingCard />
      <HoldingCard />
    </Calculator>
  );
}
