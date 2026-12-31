"use client";
import { useState } from "react";
import { positive } from "@/lib/calc";
import { rehabRates } from "@/config/rehab-rates";
import { formatMoney } from "@/lib/format";
import { useDeal, useStore } from "@/lib/store";
import { NumberField } from "./fields";

export function RehabSqftGuess() {
  const { deal } = useDeal();
  const { updateDeal } = useStore();
  const sqft = positive(deal.sqft);
  const [pending, setPending] = useState<number | null>(null);

  // Cost per sqft before the cushion (using the list total if from list, else the typed total)
  const listTotal = Object.values(deal.rehabItems).reduce<number>((s, v) => s + (v ?? 0), 0);
  const rawRehab = deal.rehabFrom === "list" ? listTotal : positive(deal.rehabCost);
  const costPerSqft = sqft > 0 && rawRehab > 0 ? rawRehab / sqft : 0;

  const light = sqft > 0 ? {
    low: sqft * rehabRates.light.low,
    high: sqft * rehabRates.light.high,
    mid: sqft * ((rehabRates.light.low + rehabRates.light.high) / 2),
  } : null;
  const gut = sqft > 0 ? {
    low: sqft * rehabRates.gut.low,
    high: sqft * rehabRates.gut.high,
    mid: sqft * ((rehabRates.gut.low + rehabRates.gut.high) / 2),
  } : null;

  const hasExisting = positive(deal.rehabCost) > 0 || Object.values(deal.rehabItems).some((v) => (v ?? 0) > 0);

  const applyMid = (mid: number) => {
    if (hasExisting && pending !== mid) {
      setPending(mid);
      return;
    }
    setPending(null);
    updateDeal({ rehabCost: mid, rehabFrom: "total" });
  };

  // Per-sqft range warnings
  const lightWarnLow = sqft > 0 && costPerSqft > 0 && costPerSqft < rehabRates.light.low;
  const lightWarnHigh = sqft > 0 && costPerSqft > 0 && costPerSqft > rehabRates.light.high && costPerSqft <= rehabRates.gut.low;
  const gutWarnLow = sqft > 0 && costPerSqft > 0 && costPerSqft < rehabRates.gut.low;
  const gutWarnHigh = sqft > 0 && costPerSqft > 0 && costPerSqft > rehabRates.gut.high;

  return (
    <details className="sqft-guess">
      <summary>Quick guess by square foot</summary>
      <div className="fields" style={{ marginTop: 12 }}>
        <NumberField
          id="sqft"
          label="Square feet"
          unit="sq ft"
          value={deal.sqft}
          onChange={(sqft) => updateDeal({ sqft })}
        />
      </div>
      {sqft > 0 && (
        <>
          <p className="help" style={{ marginTop: 10 }}>
            A rough guess to get to an offer, not a budget. Use {sqft.toLocaleString()} square feet.
          </p>
          {costPerSqft > 0 && (
            <p className="help" style={{ marginTop: 6 }}>
              Your current rehab is {formatMoney(costPerSqft)} per square foot (before the cushion).
              {lightWarnLow && " That is below the light rehab range."}
              {lightWarnHigh && " That is above the light rehab range."}
              {gutWarnLow && " That is below the full gut range."}
              {gutWarnHigh && " That is above the full gut range."}
            </p>
          )}
          <table className="statement" style={{ marginTop: 10 }}>
            <thead>
              <tr><th>Level</th><th>Low</th><th>High</th><th><span className="visually-hidden">Use it</span></th></tr>
            </thead>
            <tbody>
              {light && (
                <tr>
                  <td>Light rehab (${rehabRates.light.low}&ndash;${rehabRates.light.high}/sqft)</td>
                  <td>{formatMoney(light.low)}</td>
                  <td>{formatMoney(light.high)}</td>
                  <td>
                    {pending === light.mid ? (
                      <span className="inline-confirm">
                        Replace the current number?{" "}
                        <button type="button" className="button" onClick={() => { updateDeal({ rehabCost: light.mid, rehabFrom: "total" }); setPending(null); }}>Yes</button>
                        <button type="button" className="link-button" onClick={() => setPending(null)}>No</button>
                      </span>
                    ) : (
                      <button type="button" className="button" onClick={() => applyMid(light.mid)}>Use {formatMoney(light.mid)}</button>
                    )}
                  </td>
                </tr>
              )}
              {gut && (
                <tr>
                  <td>Full gut (${rehabRates.gut.low}&ndash;${rehabRates.gut.high}/sqft)</td>
                  <td>{formatMoney(gut.low)}</td>
                  <td>{formatMoney(gut.high)}</td>
                  <td>
                    {pending === gut.mid ? (
                      <span className="inline-confirm">
                        Replace the current number?{" "}
                        <button type="button" className="button" onClick={() => { updateDeal({ rehabCost: gut.mid, rehabFrom: "total" }); setPending(null); }}>Yes</button>
                        <button type="button" className="link-button" onClick={() => setPending(null)}>No</button>
                      </span>
                    ) : (
                      <button type="button" className="button" onClick={() => applyMid(gut.mid)}>Use {formatMoney(gut.mid)}</button>
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </>
      )}
    </details>
  );
}
