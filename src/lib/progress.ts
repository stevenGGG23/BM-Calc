/** How far a house is, from the stages people tick. */
export interface Stage {
  id: string;
  name: string;
  /** How much of the job it is, next to the other stages. */
  worth: number;
  /** The day it was done, like 2026-03-15. Empty while it is not. */
  date: string;
  note: string;
}

export type StageLine = Pick<Stage, "name" | "worth" | "date">;

export interface Progress {
  percent: number;
  next: string | null;
  /** "50% done. Next: Cabinets and tile" */
  words: string;
}

/** The worth of the ticked stages out of the worth of all of them. */
export function progressOf(stages: StageLine[]): Progress {
  const worth = (list: StageLine[]) => list.reduce((sum, stage) => sum + stage.worth, 0);
  const all = worth(stages);
  const left = stages.filter(({ date }) => !date);
  const exact = all > 0 ? (worth(stages.filter(({ date }) => date)) / all) * 100 : 0;
  // A house is only 100% done when nothing is left, however small.
  const percent = left.length === 0 && all > 0 ? 100 : Math.min(99, Math.round(exact));
  const next = left[0]?.name ?? null;
  const words = stages.length === 0 ? "No stages yet" : next ? `${percent}% done. Next: ${next}` : `${percent}% done`;
  return { percent, next, words };
}
