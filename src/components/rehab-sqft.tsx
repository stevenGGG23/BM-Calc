"use client";
import { useState } from "react";
import { positive } from "@/lib/calc";
import { rehabRates } from "@/config/rehab-rates";
import { formatMoney } from "@/lib/format";
import { useDeal, useStore } from "@/lib/store";

export function RehabSqftGuess() {
  const { deal } = useDeal();
  const { updateDeal } = useStore();
  const sqft = positive(deal.sqft);
  const [pending, setPending] = useState<number | null>(null);

  if (!sqft) return null;

  const light = {
    low: sqft * rehabRates.light.low,
    high: sqft * rehabRates.light.high,
    mid: sqft * ((rehabRates.light.low + rehabRates.light.high) / 2),
  };
  const gut = {
    low: sqft * rehabRates.gut.low,
    high: sqft * rehabRates.gut.high,
    mid: sqft * ((rehabRates.gut.low + rehabRates.gut.high) / 2),
  };

  const hasExisting = positive(deal.rehabCost) > 0 || Object.values(deal.rehabItems).some((v) => (v ?? 0) > 0);

  const applyMid = (mid: number) => {
    if (hasExisting && pending !== mid) {
      setPending(mid);
      return;
    }
    setPending(null);
    updateDeal({ rehabCost: mid, rehabFrom: "total" });
  };

  const listPerSqft = sqft > 0 ? Object.values(deal.rehabItems).reduce<number>((s, v) => s + (v ?? 0), 0) / sqft : 0;

  return (
    <details className="sqft-guess">
      <summary>Quick guess by square foot</summary>
      <p className="help">A rough guess to get to an offer, not a budget. Use {sqft.toLocaleString()} square feet.</p>
      <table className="statement">
        <thead>
          <tr><th>Level</th><th>Low</th><th>High</th><th></th></tr>
        </thead>
        <tbody>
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
        </tbody>
      </table>
      {deal.rehabFrom === "list" && sqft > 0 && listPerSqft > 0 && listPerSqft < 60 && (
        <p className="help note-quiet">That is {formatMoney(listPerSqft)} per square foot — lower than most rehabs. Check that nothing is missing from the list.</p>
      )}
    </details>
  );
}
