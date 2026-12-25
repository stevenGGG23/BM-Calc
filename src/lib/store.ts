"use client";

import { useMemo, useSyncExternalStore } from "react";
import { dealNumbers, type Deal, type Num, type Numbers } from "./deal";
import { exampleDeal, newDeal } from "./saved-deal";
import { loadDeal, saveDeal, type SaveProblem } from "./storage";

/**
 * The numbers on screen. Every change is saved right away, so a refresh, a closed tab or a dead battery
 * never loses typed work.
 */
export interface AppState {
  /** False on the server and for the first instant in the browser, before saved numbers are read. */
  ready: boolean;
  deal: Deal;
  /** Earlier versions, newest last. */
  past: Deal[];
  /** Goes up when every field gets new contents at once, so half-typed text does not stay behind. */
  round: number;
  problem: SaveProblem | null;
}

const HISTORY_LIMIT = 50;
/** Typing in one field counts as a single step to undo, as long as there is no long pause. */
const SAME_EDIT_MS = 4_000;

const firstState: AppState = { ready: false, deal: newDeal(), past: [], round: 0, problem: null };

let state = firstState;
let lastEdit = { field: "", at: 0 };
const listeners = new Set<() => void>();

function set(change: Partial<AppState>): void {
  state = { ...state, ...change };
  listeners.forEach((listener) => listener());
}

function currentState(): AppState {
  if (!state.ready && typeof window !== "undefined") {
    state = { ...state, ready: true, deal: loadDeal() ?? state.deal };
  }
  return state;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Reads part of the shared state. `select` must return a value from the state itself, not a new object. */
export function useApp<T>(select: (state: AppState) => T): T {
  return useSyncExternalStore(
    subscribe,
    () => select(currentState()),
    () => select(firstState),
  );
}

/** What was typed in, and everything worked out from it. */
export function useDeal(): { deal: Deal; numbers: Numbers } {
  const deal = useApp((app) => app.deal);
  return useMemo(() => ({ deal, numbers: dealNumbers(deal) }), [deal]);
}

// ---------------------------------------------------------------- changing the numbers

function put(deal: Deal, change: Partial<AppState>): void {
  set({ ...change, deal, problem: saveDeal(deal) });
}

/** Changes some fields and remembers how they were. */
export function updateDeal(change: Partial<Deal>, field = Object.keys(change).join()): void {
  const { deal, past } = currentState();
  const now = Date.now();
  const sameEdit = lastEdit.field === field && now - lastEdit.at < SAME_EDIT_MS;
  lastEdit = { field, at: now };
  const defaults = deal.defaults.filter((name) => !(name in change));
  put({ ...deal, ...change, defaults }, { past: sameEdit ? past : [...past, deal].slice(-HISTORY_LIMIT) });
}

/** A cost on the Rehab estimator. Typing one there makes the list the rehab cost that counts. */
export function updateRehabItem(item: string, cost: Num): void {
  const { rehabItems } = currentState().deal;
  updateDeal({ rehabItems: { ...rehabItems, [item]: cost }, rehabFrom: "list" }, `rehab-${item}`);
}

/** Swaps in a whole new set of numbers. Undo brings the old ones back. */
export function replaceAll(deal: Deal): void {
  const { deal: old, past, round } = currentState();
  lastEdit = { field: "", at: 0 };
  put(deal, { past: [...past, old].slice(-HISTORY_LIMIT), round: round + 1 });
}
export const startOver = () => replaceAll(newDeal());
export const showExample = () => replaceAll(exampleDeal());

export function undo(): void {
  const { past, round } = currentState();
  const previous = past.at(-1);
  if (!previous) return;
  lastEdit = { field: "", at: 0 };
  put(previous, { past: past.slice(0, -1), round: round + 1 });
}

export function retrySave(): void {
  put(currentState().deal, {});
}
