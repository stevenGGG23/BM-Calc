"use client";

import { createContext, useContext, useMemo, useSyncExternalStore } from "react";
import { dealNumbers, type Deal, type Num, type Numbers } from "./deal";
import { newId, type House } from "./house";
import { dealChanges, exampleDeal, newDeal, withChanges } from "./saved-deal";
import { edit, firstStep, stepBack, swap, type Steps } from "./steps";
import { latestHouse, onHouse, refreshHouse, save, sawHouse, startSaving, unsavedChanges } from "./storage";

/** One version of what is on screen. The house is null until something is typed, because there is nothing to save yet. */
interface Sheet {
  house: string | null;
  deal: Deal;
}

export interface AppState extends Steps<Sheet> {
  house: string | null;
  deal: Deal;
  /** Set when someone in the company deleted this house. */
  deletedAt: string | null;
  /** The address asked for a house that is not in this company's list. */
  missing: boolean;
}

/** What the server found for this page. */
export interface Opened {
  person: string;
  house: House | null;
  /** The house that should be on screen, whether or not it was found. */
  asked: string | null;
  /** True when the address asked for it. Otherwise it is the last one that was open. */
  fromAddress: boolean;
}

/** Keeps the address and the next visit on the same house. */
function remember(house: string | null) {
  const url = new URL(window.location.href);
  if (house) url.searchParams.set("house", house);
  else url.searchParams.delete("house");
  if (url.href !== window.location.href) window.history.replaceState(null, "", url);
  document.cookie = `house=${house ?? ""}; path=/; samesite=lax; max-age=${house ? 60 * 60 * 24 * 365 : 0}`;
}

/** The numbers on one page. Each page load makes its own, so on the server nobody's numbers can end up with anyone else. */
export function createStore({ person, house, asked, fromAddress }: Opened) {
  const fill = (steps: Steps<Sheet>, more: Partial<AppState> = {}): AppState => ({ deletedAt: null, missing: false, ...steps, ...steps.now, ...more });
  const first = fill(firstStep({ house: house?.id ?? null, deal: house?.deal ?? newDeal() }), { deletedAt: house?.deletedAt ?? null });
  let state = first;
  const listeners = new Set<() => void>();
  const set = (next: AppState) => {
    state = next;
    listeners.forEach((listener) => listener());
  };

  /** Shows a new version and saves what is different about it. */
  const show = (steps: Steps<Sheet>) => {
    const { house: from, deal: before } = state;
    const { house: to, deal } = steps.now;
    if (to && to !== from && !latestHouse(to) && !unsavedChanges(to)) save(to, deal, true);
    else if (to && to === from) {
      const changes = dealChanges(before, deal);
      if (Object.keys(changes).length > 0) save(to, changes);
    }
    set(fill(steps, { deletedAt: to === from ? state.deletedAt : null }));
    if (to === from) return;
    remember(to);
    const known = to && latestHouse(to);
    if (known) {
      // Back to an earlier house. Someone else may have changed it in the meantime.
      onArrival(known);
      refreshHouse(known.id).catch(() => {});
    }
  };

  /** Fits in a version from the database, without touching what is not saved yet. Undo keeps other people's changes too. */
  const onArrival = (arrived: House) => {
    if (arrived.id !== state.house) return;
    const deal = withChanges(arrived.deal, unsavedChanges(arrived.id) ?? {});
    const changes = dealChanges(state.deal, deal);
    const update = (sheet: Sheet) => (sheet.house === arrived.id ? { ...sheet, deal: withChanges(sheet.deal, changes) } : sheet);
    if (Object.keys(changes).length === 0 && state.deletedAt === arrived.deletedAt) return;
    set(fill({ ...state, now: update(state.now), past: state.past.map(update) }, { deletedAt: arrived.deletedAt }));
  };

  const updateDeal = (change: Partial<Deal>, field = Object.keys(change).join()) => {
    // A deleted house stays as it was until someone brings it back.
    if (state.deletedAt) return;
    const defaults = state.deal.defaults.filter((name) => !(name in change));
    show(edit(state, { house: state.house ?? newId(), deal: { ...state.deal, ...change, defaults } }, field));
  };

  return {
    person,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    get: () => state,
    first: () => first,

    /** Runs once the page is on screen, and returns how to stop. */
    start() {
      const stop = onHouse(onArrival);
      if (house) remember(house.id);
      startSaving(person).then(() => {
        if (house) {
          sawHouse(house);
          const known = latestHouse(house.id);
          if (!known || known === house) return;
          // This page was brought back from memory, and more was saved since it was made.
          onArrival(known);
          refreshHouse(house.id).catch(() => {});
        } else if (asked && !state.house) {
          const typed = unsavedChanges(asked);
          if (typed) {
            set(fill(firstStep({ house: asked, deal: withChanges(newDeal(), typed) })));
            remember(asked);
          } else {
            remember(null);
            set({ ...state, missing: fromAddress });
          }
        }
      });
      return stop;
    },

    /** Changes some fields and remembers how they were. */
    updateDeal,
    /** A cost on the Rehab estimator. Typing one there makes the list the rehab cost that counts. */
    updateRehabItem: (item: string, cost: Num) =>
      updateDeal({ rehabItems: { ...state.deal.rehabItems, [item]: cost }, rehabFrom: "list" }, `rehab-${item}`),
    /** A blank page for another house. The last one stays saved in the list of houses, and Undo goes back to it. */
    startOver: () => show(swap(state, { house: null, deal: newDeal() })),
    /** The example is only saved once someone changes it. */
    showExample: () => show(swap(state, { house: null, deal: exampleDeal() })),
    /** Starts a new house from numbers typed somewhere else. */
    openNew: (deal: Deal) => show(swap(state, { house: newId(), deal })),
    undo: () => {
      const back = stepBack(state);
      if (back === state || state.deletedAt) return;
      // Undoing the first thing typed empties the house, instead of leaving half of it in the list.
      show({ ...back, now: { ...back.now, house: back.now.house ?? state.house } });
    },
  };
}

export type Store = ReturnType<typeof createStore>;
export const StoreContext = createContext<Store | null>(null);

export function useStore(): Store {
  const store = useContext(StoreContext);
  if (!store) throw new Error("This part of the page needs a house around it.");
  return store;
}

/** Reads part of the shared state. `select` must return a value from the state itself, not a new object. */
export function useApp<T>(select: (state: AppState) => T): T {
  const store = useStore();
  return useSyncExternalStore(
    store.subscribe,
    () => select(store.get()),
    () => select(store.first()),
  );
}

/** What was typed in, and everything worked out from it. */
export function useDeal(): { deal: Deal; numbers: Numbers } {
  const deal = useApp((app) => app.deal);
  return useMemo(() => ({ deal, numbers: dealNumbers(deal) }), [deal]);
}
