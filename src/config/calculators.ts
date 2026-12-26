/** The calculators, in the order the header lists them. */
export const calculators = [
  { id: "flip", path: "/", label: "Flip", more: " calculator", title: "House flip calculator" },
  { id: "rehab", path: "/rehab", label: "Rehab", more: " estimator", title: "Rehab estimator" },
  { id: "cash", path: "/cash-to-close", label: "Cash to close", more: "", title: "Cash to close calculator" },
  { id: "oop", path: "/out-of-pocket", label: "Out of pocket", more: "", title: "Out-of-pocket calculator" },
] as const;
