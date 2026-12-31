"use client";

import {
  Calculator as CalculatorIcon,
  CalendarClock,
  CalendarDays,
  CreditCard,
  HandCoins,
  Handshake,
  KeyRound,
  Landmark,
  ListOrdered,
  Percent,
  Tag,
  TriangleAlert,
  Wallet,
} from "lucide-react";
import { formatMoney, formatPercent, formatRate } from "@/lib/format";
import { useDeal } from "@/lib/store";
import {
  afterClosingTable,
  buyingTable,
  closingTable,
  financingTable,
  holdingTable,
  offersTable,
  returnsTable,
  sellingTable,
  whatIfTable,
  workingTable,
} from "@/lib/tables";
import { Calculator } from "./calculator";
import { BuyingCard, HoldingCard, LoanCard, MaxOfferCard, PropertyCard, SellingCard } from "./cards";
import { ChecklistCard } from "./checklist";
import { AnswerCard, CostChecks, ResultTable, SaleBreakdown, Tiles } from "./results";

export function FlipCalculator() {
  const { deal, numbers } = useDeal();
  const { result, target, maxOffer, ready, rating } = numbers;
  const loss = ready && Math.round(result.profit) < 0;
  const checkFields = ["checkFloodZone", "checkHistoric", "checkRoad", "checkStructure", "checkSqft", "checkComps", "checkWalked", "checkLender"] as const;
  const problemCount = checkFields.filter((f) => deal[f] === "problem").length;
  const profit = ready ? formatMoney(result.profit) : "$0";
  const isSalePrice = target.kind === "salePrice";
  const totalReturn =
    ready && isSalePrice && result.arv > 0
      ? formatPercent(result.profit / result.arv)
      : ready && result.returnOnCost !== null
        ? formatPercent(result.returnOnCost)
        : "0.0%";
  const cash = formatMoney(ready ? result.cashNeeded : 0);
  const goal = target.kind === "profit" ? formatMoney(target.value) : formatRate(target.value);

  return (
    <Calculator
      icon={CalculatorIcon}
      title="Flip calculator"
      lead="Profit, cash needed and the most you should pay for a house flip"
      bar={[
        { label: loss ? "Net loss" : "Net profit", value: profit },
        { label: "Return", value: totalReturn },
        { label: "Cash needed", value: cash },
      ]}
      results={
        <>
          <AnswerCard
            label={loss ? "Estimated net loss" : "Estimated net profit"}
            term="profit"
            value={profit}
            loss={loss}
            rating={rating}
            note={
              ready ? (
                <>
                  <strong>{totalReturn}</strong> {isSalePrice ? "of the sale price" : "return"}
                  {target.value > 0 && `, your target is ${goal}`}
                </>
              ) : (
                "Add the after repair value and purchase price"
              )
            }
          />
          {problemCount > 0 && (
            <p className="note" style={{ color: "var(--poor)", fontWeight: 600 }}>
              {problemCount} {problemCount === 1 ? "problem" : "problems"} to solve before you offer
            </p>
          )}
          <Tiles
            tiles={[
              { label: isSalePrice ? "Profit as % of sale price" : "Return (ROI)", value: totalReturn, icon: Percent, term: "returnOnCost" },
              { label: "Cash needed", value: cash, icon: Wallet, term: "cashNeeded" },
              { label: "Max offer", value: maxOffer === null ? "$0" : formatMoney(maxOffer), icon: Tag, term: "maxOffer" },
              { label: "Total loan", value: formatMoney(result.loan), icon: Landmark },
            ]}
          />
          {ready && <CostChecks deal={deal} numbers={numbers} />}
          <SaleBreakdown numbers={numbers} />
          <ResultTable table={closingTable(numbers)} icon={KeyRound} />
          <ResultTable table={afterClosingTable(numbers)} icon={CalendarClock} />
          <ResultTable table={returnsTable(deal, numbers)} icon={Percent} />
          <ResultTable table={offersTable(numbers)} icon={Tag} />
          <ResultTable table={whatIfTable(numbers)} icon={TriangleAlert} />
          <ResultTable table={financingTable(numbers)} icon={CreditCard} folded />
          <ResultTable table={holdingTable(deal, numbers)} icon={CalendarDays} folded />
          <ResultTable table={buyingTable(deal, numbers)} icon={HandCoins} folded />
          <ResultTable table={sellingTable(deal, numbers)} icon={Handshake} folded />
          <ResultTable table={workingTable(deal, numbers)} icon={ListOrdered} folded />
        </>
      }
    >
      <PropertyCard deal={deal} numbers={numbers} />
      <LoanCard deal={deal} numbers={numbers} />
      <HoldingCard deal={deal} />
      <BuyingCard />
      <SellingCard />
      <MaxOfferCard deal={deal} numbers={numbers} />
      <ChecklistCard />
    </Calculator>
  );
}
