import { FEMA, PARCELS, ASSESSOR } from "./links";

/** The "Before you offer" checklist. The page, the reports and the warning by the profit all use this list. */
export const checklist = [
  { field: "checkFloodZone", label: "Not in a flood zone", link: { label: "FEMA flood map", url: FEMA } },
  { field: "checkHistoric", label: "No historic zoning or overlay", link: { label: "Parcel Viewer", url: PARCELS } },
  { field: "checkRoad", label: "Not on a busy main road" },
  { field: "checkStructure", label: "Floors are level, no big structural problems" },
  { field: "checkSqft", label: "Square footage matches the assessor", link: { label: "Property assessor", url: ASSESSOR } },
  { field: "checkComps", label: "At least 3 good comps prove the ARV" },
  { field: "checkWalked", label: "Walked it in person" },
  { field: "checkLender", label: "Lender confirmed the loan and our out-of-pocket cash" },
] as const satisfies readonly { field: string; label: string; link?: { label: string; url: string } }[];
