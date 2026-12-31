"use client";

import { Bath, ClipboardList, CookingPot, Hammer, HousePlus, PaintRoller, Zap, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { rehabCategories, type RehabCategory } from "@/config/rehab-items";
import { formatMoney, formatRate } from "@/lib/format";
import { useApp, useDeal, useStore } from "@/lib/store";
import { rehabItemTables, rehabTable } from "@/lib/tables";
import { Calculator } from "./calculator";
import { CalculatorLink } from "./calculator-link";
import { DealNumber, NumberField } from "./fields";
import { RehabSqftGuess } from "./rehab-sqft";
import { AnswerCard, ResultTable, Tiles } from "./results";

const icons: Record<RehabCategory["id"], LucideIcon> = {
  outside: HousePlus,
  inside: PaintRoller,
  kitchen: CookingPot,
  baths: Bath,
  systems: Zap,
  extras: ClipboardList,
};

export function RehabCalculator() {
  const { deal, numbers } = useDeal();
  const { updateDeal, updateRehabItem } = useStore();
  const { rehab, rating } = numbers;
  const round = useApp((app) => app.round);
  const [open, setOpen] = useState<RehabCategory["id"]>("outside");
  const category = rehabCategories.find(({ id }) => id === open) ?? rehabCategories[0];
  const typedOver = deal.rehabFrom === "total" && deal.rehabCost !== null;

  return (
    <Calculator
      icon={Hammer}
      title="Rehab estimator"
      lead="Add up the repairs, one part of the house at a time"
      bar={[
        { label: "Final rehab amount", value: formatMoney(rehab.total) },
        { label: "Cushion", value: formatMoney(rehab.cushion) },
      ]}
      results={
        <>
          <AnswerCard
            label="Final rehab amount"
            term="rehab"
            value={formatMoney(rehab.total)}
            rating={rating}
            note={
              typedOver ? (
                <>
                  The Flip calculator is using the {formatMoney(deal.rehabCost ?? 0)} you typed there
                </>
              ) : (
                "The other calculators use this total"
              )
            }
          />
          {typedOver && rehab.total > 0 && (
            <button type="button" className="button" onClick={() => updateDeal({ rehabFrom: "list" })}>
              Use {formatMoney(rehab.total)} everywhere instead
            </button>
          )}
          <Tiles
            tiles={[
              { label: "Before the cushion", value: formatMoney(rehab.beforeCushion), icon: Hammer },
              {
                label: `Cushion (${formatRate(deal.cushionPct ?? 0)})`,
                value: formatMoney(rehab.cushion),
                icon: ClipboardList,
              },
            ]}
          />
          <DealNumber
            name="cushionPct"
            label="Cushion for surprises"
            term="cushion"
            kind="percent"
            help="Most people plan for 10 to 20 percent. Old houses need more."
          />
          <ResultTable table={rehabTable(deal, numbers)} icon={Hammer} />
          {rehabItemTables(numbers).map((table) => (
            <ResultTable key={table.title} table={table} icon={ClipboardList} />
          ))}
          <RehabSqftGuess />
        </>
      }
    >
      <div className="category-tabs" role="group" aria-label="Part of the house">
        {rehabCategories.map(({ id, label }) => {
          const Icon = icons[id];
          return (
            <button key={id} type="button" aria-pressed={id === open} onClick={() => setOpen(id)}>
              <Icon aria-hidden size={18} />
              {label}
            </button>
          );
        })}
      </div>
      <section className="category" aria-labelledby="category-title">
        <h2 id="category-title">{category.label}</h2>
        <div className="category-items">
          {Object.entries(category.items).map(([id, label]) => (
            <div key={id} className="category-item">
              <NumberField
                key={round}
                id={`rehab-${id}`}
                label={label}
                kind="money"
                value={deal.rehabItems[id] ?? null}
                onChange={(cost) => updateRehabItem(id, cost)}
              />
            </div>
          ))}
        </div>
        <p className="help">
          Type a price for each job that applies and skip the rest. The total goes straight to the{" "}
          <CalculatorLink path="/">Flip calculator</CalculatorLink>.
        </p>
      </section>
    </Calculator>
  );
}
