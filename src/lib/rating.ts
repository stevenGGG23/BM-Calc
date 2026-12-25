import type { FlipResult, Target } from "./calc";

/** Green, orange or red: how a flip compares with the target. The same rule colors the screen and the PDF. */
export type Level = "good" | "okay" | "poor";

export interface Rating {
  level: Level;
  words: string;
}

/** For the PDF. The screen has the same ones in globals.css. */
export const levelColors: Record<Level, { strong: string; tint: string }> = {
  good: { strong: "#16A34A", tint: "#D3F3DD" },
  okay: { strong: "#F08A00", tint: "#FFE3BF" },
  poor: { strong: "#DC2626", tint: "#FFDAD6" },
};

/** Orange starts here: at least two thirds of the way to the target. */
const OKAY = 2 / 3;

/** What was made, as a share of the target. 1 means the target is reached exactly. Null when there is no target. */
function shareOfTarget({ profit, returnOnCost }: FlipResult, { kind, value }: Target): number | null {
  if (value <= 0) return null;
  // Rounded, so a price set to the max offer never misses its own target by a hair.
  return Number(((kind === "profit" ? profit : (returnOnCost ?? 0)) / value).toFixed(3));
}

/** The verdict on the whole flip. Null when there is nothing to compare it with. */
export function rateFlip(result: FlipResult, target: Target): Rating | null {
  if (Math.round(result.profit) < 0) return { level: "poor", words: "Loses money" };
  const share = shareOfTarget(result, target);
  if (share === null) return null;
  if (share >= 1) return { level: "good", words: "Good deal" };
  return share >= OKAY ? { level: "okay", words: "Okay deal" } : { level: "poor", words: "Not worth it yet" };
}

const offerSteps: [share: number, rating: Rating][] = [
  [4 / 3, { level: "good", words: "Great" }],
  [7 / 6, { level: "good", words: "Very good" }],
  [1, { level: "good", words: "Good" }],
  [5 / 6, { level: "okay", words: "Fair" }],
  [OKAY, { level: "okay", words: "A bit high" }],
  [0, { level: "poor", words: "Too high" }],
];

/** One offer, in finer steps than the verdict, so offers close together can be told apart. */
export function rateOffer(result: FlipResult, target: Target): Rating | null {
  if (Math.round(result.profit) < 0) return { level: "poor", words: "Loses money" };
  const share = shareOfTarget(result, target);
  return share === null ? null : offerSteps.find(([atLeast]) => share >= atLeast)![1];
}
