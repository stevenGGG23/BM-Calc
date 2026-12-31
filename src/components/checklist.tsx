"use client";
import { ClipboardCheck } from "lucide-react";
import { useState } from "react";
import { toolGroups } from "@/config/links";
import type { CheckStatus, Deal } from "@/lib/deal";
import { useApp, useStore } from "@/lib/store";
import { Card } from "./card";

interface CheckItem {
  field: keyof Pick<Deal, "checkFloodZone" | "checkHistoric" | "checkRoad" | "checkStructure" | "checkSqft" | "checkComps" | "checkWalked" | "checkLender">;
  label: string;
  linkUrl?: string;
  linkLabel?: string;
}

const checkItems: CheckItem[] = [
  {
    field: "checkFloodZone",
    label: "Not in a flood zone",
    linkUrl: toolGroups.find((g) => g.id === "check")?.links.find((l) => l.label.includes("FEMA"))?.url,
    linkLabel: "FEMA flood map",
  },
  {
    field: "checkHistoric",
    label: "No historic zoning or overlay",
    linkUrl: toolGroups.find((g) => g.id === "check")?.links.find((l) => l.label.includes("Parcel"))?.url,
    linkLabel: "Parcel Viewer",
  },
  { field: "checkRoad", label: "Not on a busy main road" },
  { field: "checkStructure", label: "Floors are level, no big structural problems" },
  {
    field: "checkSqft",
    label: "Square footage matches the assessor",
    linkUrl: toolGroups.find((g) => g.id === "check")?.links.find((l) => l.label.includes("assessor"))?.url,
    linkLabel: "Property assessor",
  },
  { field: "checkComps", label: "At least 3 good comps prove the ARV" },
  { field: "checkWalked", label: "Walked it in person" },
  { field: "checkLender", label: "Lender confirmed the loan and our out-of-pocket cash" },
];

function CheckRow({ item }: { item: CheckItem }) {
  const value = useApp((app) => app.deal[item.field] as CheckStatus);
  const { updateDeal } = useStore();
  return (
    <div className="checklist-row">
      <span className="checklist-label">
        {item.label}
        {item.linkUrl && (
          <>
            {" "}
            <a href={item.linkUrl} target="_blank" rel="noopener noreferrer" className="tools-link">
              {item.linkLabel}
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
  const checked = checkItems.filter((item) => deal[item.field] !== "").length;
  const problems = checkItems.filter((item) => deal[item.field] === "problem").length;
  const [isOpen, setIsOpen] = useState(() => checked > 0);

  return (
    <Card title="Before you offer" icon={ClipboardCheck}>
      <details open={isOpen} onToggle={(e) => setIsOpen((e.target as HTMLDetailsElement).open)}>
        <summary className="checklist-summary">
          {checked} of {checkItems.length} checked
          {problems > 0 && (
            <span className="checklist-problems">
              {" "}- {problems} {problems === 1 ? "problem" : "problems"} to solve
            </span>
          )}
        </summary>
        <div className="checklist">
          {checkItems.map((item) => (
            <CheckRow key={item.field} item={item} />
          ))}
        </div>
      </details>
    </Card>
  );
}
