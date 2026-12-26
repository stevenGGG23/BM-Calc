/** Undo, for any set of numbers. */
export interface Steps<T> {
  now: T;
  /** Earlier versions, newest last. */
  past: T[];
  /** Goes up when every field gets new contents at once, so half-typed text does not stay behind. */
  round: number;
  lastEdit: { field: string; at: number };
}

const HISTORY_LIMIT = 50;
/** Typing in one field counts as a single step to undo, as long as there is no long pause. */
const SAME_EDIT_MS = 4_000;
const noEdit = { field: "", at: 0 };

export const firstStep = <T>(now: T): Steps<T> => ({ now, past: [], round: 0, lastEdit: noEdit });

const withNow = <T>({ past, now }: Steps<T>) => [...past, now].slice(-HISTORY_LIMIT);

/** Someone changed one field. */
export function edit<T>(steps: Steps<T>, now: T, field: string, at = Date.now()): Steps<T> {
  const sameEdit = steps.lastEdit.field === field && at - steps.lastEdit.at < SAME_EDIT_MS;
  return { ...steps, now, past: sameEdit ? steps.past : withNow(steps), lastEdit: { field, at } };
}

/** A whole new set of numbers. Undo brings the old ones back. */
export const swap = <T>(steps: Steps<T>, now: T): Steps<T> => ({ now, past: withNow(steps), round: steps.round + 1, lastEdit: noEdit });

export function stepBack<T>(steps: Steps<T>): Steps<T> {
  if (steps.past.length === 0) return steps;
  return { now: steps.past[steps.past.length - 1], past: steps.past.slice(0, -1), round: steps.round + 1, lastEdit: noEdit };
}
