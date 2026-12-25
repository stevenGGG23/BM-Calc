/** The calculators, in the order the header lists them. */
export const calculators = [
  { id: "flip", path: "/", label: "Flip", more: " calculator" },
  { id: "rehab", path: "/rehab", label: "Rehab", more: " estimator" },
  { id: "cash", path: "/cash-to-close", label: "Cash to close", more: "" },
  { id: "oop", path: "/out-of-pocket", label: "Out of pocket", more: "" },
] as const;
