"use client";
import { ClipboardCheck } from "lucide-react";
import { checklist } from "@/config/checklist";
import type { CheckStatus } from "@/lib/deal";
import { useApp, useStore } from "@/lib/store";
import { Card } from "./card";

type CheckItem = (typeof checklist)[number];

function CheckRow({ item }: { item: CheckItem }) {
  const value = useApp((app) => app.deal[item.field]);
  const link = "link" in item ? item.link : null;
  const { updateDeal } = useStore();
  return (
    <div className="checklist-row">
      <span className="checklist-label">
        {item.label}
        {link && (
          <>
            {" "}
            <a href={link.url} target="_blank" rel="noopener noreferrer" className="tools-link">
              {link.label}
            </a>
          </>
        )}
      </span>
      <div className="checklist-options" role="group" aria-label={item.label}>
        {(["", "good", "problem"] as CheckStatus[]).map((status) => (
          <label key={status} className={`checklist-option checklist-option-${status || "none"}`}>
            <input
              type="radio"
              name={item.field}
              value={status}
              checked={value === status}
              onChange={() => updateDeal({ [item.field]: status })}
            />
            {status === "" ? "Not checked" : status === "good" ? "Good" : "Problem"}
          </label>
        ))}
      </div>
    </div>
  );
}

export function ChecklistCard() {
  const deal = useApp((app) => app.deal);
  const checked = checklist.filter((item) => deal[item.field] !== "").length;
  const problems = checklist.filter((item) => deal[item.field] === "problem").length;

  return (
    <Card title="Before you offer" icon={ClipboardCheck}>
      <details>
        <summary className="checklist-summary">
          {checked} of {checklist.length} checked
          {problems > 0 && (
            <span className="checklist-problems">
              , {problems} {problems === 1 ? "problem" : "problems"} to solve
            </span>
          )}
        </summary>
        <div className="checklist">
          {checklist.map((item) => (
            <CheckRow key={item.field} item={item} />
          ))}
        </div>
      </details>
    </Card>
  );
}
