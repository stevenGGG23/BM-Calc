import { example } from "@/config/defaults";
import type { Deal } from "./deal";
import { newId, type House } from "./house";
import { isBlank, readChanges, readDeal, withChanges } from "./saved-deal";

/**
 * Saving houses. This is the only file that knows they are kept in the database.
 *
 * Everything typed goes into this browser at once, and to the database a moment later. The copy in the browser
 * is cleared only after the database has confirmed it, so losing signal, closing the page or a dead battery
 * loses nothing. The next visit picks up where this one stopped.
 */
export type SaveState = "saved" | "saving" | "waiting" | "refused";

export interface SaveStatus {
  state: SaveState;
  /** False when this browser does not allow saved data, so unsaved numbers live only on this page. */
  kept: boolean;
  /** Why the database refused, when it did. */
  problem: string;
}

interface Unsaved {
  changes: Partial<Deal>;
  isNew: boolean;
}

const PAUSE_MS = 700;
const LOOK_AGAIN_MS = 2_000;
const RETRY_MS = [2_000, 5_000, 10_000, 30_000];
/** A browser lets this much finish sending after the page is closed. */
const KEEPALIVE_BYTES = 60_000;

const tab = newId();
const unsaved = new Map<string, Unsaved>();
/** The newest version of each house this page has seen. */
const latest = new Map<string, House>();
/** Deleted houses with something typed just before. It is kept, and sent if the house comes back. */
const held = new Set<string>();
const statusListeners = new Set<() => void>();
const houseListeners = new Set<(house: House) => void>();

let person = "";
let status: SaveStatus = { state: "saved", kept: true, problem: "" };
let timer: ReturnType<typeof setTimeout> | undefined;
let sending: Promise<void> | null = null;
let failures = 0;

function setStatus(change: Partial<SaveStatus>) {
  status = { ...status, ...change };
  statusListeners.forEach((listener) => listener());
}

export const saveStatus = () => status;
export function onStatus(listener: () => void): () => void {
  statusListeners.add(listener);
  return () => statusListeners.delete(listener);
}
/** Tells the page when a house was saved, or when someone else in the company changed it. */
export function onHouse(listener: (house: House) => void): () => void {
  houseListeners.add(listener);
  return () => houseListeners.delete(listener);
}

export const latestHouse = (id: string) => latest.get(id);
export const unsavedChanges = (id: string) => unsaved.get(id)?.changes;

/** Leaves everything behind and goes to the sign-in page. What is not saved yet stays in this browser for next time. */
export function goToSignIn() {
  const back = encodeURIComponent(window.location.pathname + window.location.search);
   
  window.location.replace(`/sign-in?ended=1&next=${back}`);
}

// ---------------------------------------------------------------- the copy in this browser

const PREFIX = "unsaved:";
const keyOf = (house: string) => `${PREFIX}${person}:${tab}:${house}`;

function keep(house: string) {
  try {
    const item = unsaved.get(house);
    if (item) localStorage.setItem(keyOf(house), JSON.stringify({ ...item, at: Date.now() }));
    else localStorage.removeItem(keyOf(house));
    if (!status.kept) setStatus({ kept: true });
  } catch {
    if (status.kept) setStatus({ kept: false });
  }
}

/** Takes over what earlier visits could not send. Other tabs that are still open look after their own. True when there were any of those. */
async function pickUpLeftovers(): Promise<boolean> {
  const openTabs = new Set((await navigator.locks?.query().catch(() => null))?.held?.map(({ name }) => name));
  const mine = `${PREFIX}${person}:`;
  let inOtherTabs = false;
  const found = Object.keys(localStorage)
    .filter((key) => key.startsWith(mine) && !key.startsWith(`${mine}${tab}:`))
    .flatMap((key) => {
      const [otherTab, house] = key.slice(mine.length).split(":");
      if (openTabs.has(`tab:${otherTab}`)) {
        inOtherTabs = true;
        return [];
      }
      try {
        const { changes, isNew, at } = JSON.parse(localStorage.getItem(key) ?? "");
        return [{ key, house, at: Number(at), isNew: isNew === true, changes: readChanges(changes) }];
      } catch {
        localStorage.removeItem(key);
        return [];
      }
    })
    .sort((a, b) => a.at - b.at);
  for (const { key, house, isNew, changes } of found) {
    const newer = unsaved.get(house);
    unsaved.set(house, { changes: merge(changes, newer?.changes ?? {}), isNew: isNew || newer?.isNew === true });
    keep(house);
    if (status.kept) localStorage.removeItem(key);
  }
  return inOtherTabs;
}

function merge(older: Partial<Deal>, newer: Partial<Deal>): Partial<Deal> {
  const merged = { ...older, ...newer };
  if (older.rehabItems && newer.rehabItems) merged.rehabItems = { ...older.rehabItems, ...newer.rehabItems };
  return merged;
}

/** What was typed after the last save went out. */
function typedSince(now: Partial<Deal>, sent: Partial<Deal>): Partial<Deal> {
  const items = Object.entries(now.rehabItems ?? {}).filter(([item, cost]) => sent.rehabItems?.[item] !== cost);
  const fields = Object.entries(now).filter(([field, value]) => field !== "rehabItems" && JSON.stringify(sent[field as keyof Deal]) !== JSON.stringify(value));
  return { ...Object.fromEntries(fields), ...(items.length > 0 && { rehabItems: Object.fromEntries(items) }) };
}

// ---------------------------------------------------------------- sending

export class Refused extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}
/** The answer for a house that is deleted and can still be brought back. */
export const DELETED = 423;

/** Sends one request and gives back the answer. Throws a Refused with words for the person, or any other error to try again later. */
export async function ask<T>(address: string, method = "GET", body?: object): Promise<T> {
  const text = body && JSON.stringify(body);
  const response = await fetch(address, {
    method,
    body: text,
    headers: body && { "Content-Type": "application/json" },
    keepalive: text !== undefined && text.length < KEEPALIVE_BYTES,
    cache: "no-store",
  });
  if (response.ok) return response.json();
  if (response.status === 401) goToSignIn();
  const { problem } = await response.json().catch(() => ({ problem: "" }));
  if (response.status >= 500 || response.status === 401 || response.status === 429) throw new Error(problem || "The site did not answer.");
  throw new Refused(problem || "Something went wrong. Try again.", response.status);
}

/** Notes a version that came from the database, and passes it on unless a newer one was already here. */
export function sawHouse(house: House) {
  if ((latest.get(house.id)?.revision ?? 0) > house.revision) return;
  latest.set(house.id, house);
  if (!house.deletedAt && held.delete(house.id)) wait(0);
  houseListeners.forEach((listener) => listener(house));
}

async function sendAll() {
  for (const [house, { changes, isNew }] of [...unsaved]) {
    if (held.has(house)) continue;
    try {
      const saved = await ask<House>(`/api/houses/${house}`, "PUT", { changes, isNew });
      const rest = typedSince(unsaved.get(house)?.changes ?? {}, changes);
      if (Object.keys(rest).length > 0) unsaved.set(house, { changes: rest, isNew: false });
      else unsaved.delete(house);
      keep(house);
      sawHouse(saved);
    } catch (error) {
      if (!(error instanceof Refused)) throw error;
      if (error.status === DELETED) {
        held.add(house);
        // The page then says so, and offers to restore it.
        await refreshHouse(house);
        continue;
      }
      const known = latest.get(house);
      if (known && !isNew) {
        // Someone deleted it for good while it was open here. What is on screen starts it again.
        unsaved.set(house, { changes: withChanges(known.deal, changes), isNew: true });
        latest.delete(house);
        continue;
      }
      unsaved.delete(house);
      keep(house);
      setStatus({ state: "refused", problem: error.message });
    }
  }
}

function send(): Promise<void> {
  clearTimeout(timer);
  if (unsaved.size === 0) return Promise.resolve();
  sending ??= sendAll()
    .then(
      () => {
        failures = 0;
        if ([...unsaved.keys()].some((house) => !held.has(house))) wait(PAUSE_MS);
        else if (status.state !== "refused") setStatus({ state: "saved" });
      },
      () => {
        setStatus({ state: "waiting" });
        wait(RETRY_MS[Math.min(failures++, RETRY_MS.length - 1)]);
      },
    )
    .finally(() => (sending = null));
  return sending;
}

function wait(ms: number) {
  clearTimeout(timer);
  timer = setTimeout(send, ms);
}

/** Someone typed something. A new house sends everything once, and after that only what changed. */
export function save(house: string, changes: Partial<Deal>, isNew = false) {
  const before = unsaved.get(house);
  unsaved.set(house, { changes: merge(before?.changes ?? {}, changes), isNew: isNew || before?.isNew === true });
  keep(house);
  if (status.state !== "waiting") setStatus({ state: "saving", problem: "" });
  wait(PAUSE_MS);
}

/** Sends everything now. True when nothing is left. */
export async function saveNow(): Promise<boolean> {
  await sending;
  await send();
  return [...unsaved.keys()].every((house) => held.has(house));
}

export const retrySave = () => void saveNow();

/** Asks the database for the newest version of a house. */
export async function refreshHouse(id: string): Promise<void> {
  sawHouse(await ask<House>(`/api/houses/${id}`));
}

/** Runs once for each page load. Done when everything earlier visits left behind is back in place. */
let starting: Promise<void> | null = null;
export const startSaving = (who: string): Promise<void> => (starting ??= begin(who));

async function begin(who: string) {
  person = who;
  // Other tabs can see this lock for as long as this page is open.
  void navigator.locks?.request(`tab:${tab}`, () => new Promise(() => {})).catch(() => {});
  document.addEventListener("visibilitychange", () => void send());
  window.addEventListener("pagehide", () => void send());
  window.addEventListener("online", () => void send());
  try {
    // After a refresh, the browser can take a moment to notice that the old page is gone.
    if (await pickUpLeftovers()) setTimeout(() => void pickUpLeftovers().then(send, () => {}), LOOK_AGAIN_MS);
  } catch {
    // The browser does not allow saved data, so nothing was left behind either.
  }
  if (unsaved.size > 0) setStatus({ state: "saving" });
  void send();
}

// ---------------------------------------------------------------- deals from before there were logins

const OLD_KEY = "house-flip";
const OLD_IMPORT = "house-flip-import";
const stores = () => [localStorage, sessionStorage];

function readOld(store: Storage): Deal | null {
  try {
    const entry = JSON.parse(store.getItem(OLD_KEY) ?? "null");
    return entry?.version === 1 ? readDeal(entry.data) : null;
  } catch {
    return null;
  }
}

/** Deals the site kept in this browser before it had logins. Blank ones and the example do not count. */
export function dealsOnDevice(): Deal[] {
  try {
    const found = stores().flatMap((store) => readOld(store) ?? []);
    const real = found.filter((deal) => !isBlank(deal) && deal.address !== example.address);
    return real.filter((deal, i) => real.findIndex((other) => JSON.stringify(other) === JSON.stringify(deal)) === i);
  } catch {
    return [];
  }
}

/** Adds an old deal to the company's houses. The copy on this device goes only once the database has sent the house back. */
export async function importDeal(deal: Deal): Promise<House> {
  const text = JSON.stringify(deal);
  // The same id is used if this has to be tried again, so it can never be added twice.
  const tried = JSON.parse(localStorage.getItem(OLD_IMPORT) ?? "{}") as Record<string, string>;
  const id = (tried[text] ??= newId());
  localStorage.setItem(OLD_IMPORT, JSON.stringify(tried));
  const saved = await ask<House>(`/api/houses/${id}`, "PUT", { changes: deal, isNew: true });
  if (JSON.stringify(saved.deal) !== text) throw new Error("The house did not arrive complete.");
  for (const store of stores()) if (JSON.stringify(readOld(store)) === text) store.removeItem(OLD_KEY);
  localStorage.removeItem(OLD_IMPORT);
  return saved;
}
