import type { Deal } from "./deal";
import { readDeal } from "./saved-deal";

/**
 * Saving and loading. This is the only file that knows the numbers are kept in the browser.
 *
 * They are saved twice. The copy that belongs to this tab lets two tabs hold two different houses. The
 * shared copy brings the latest numbers back after the tab is closed.
 */
export const SAVED_AS = "house-flip";
const VERSION = 1;

export type SaveProblem = "full" | "blocked";

const thisTab = () => window.sessionStorage;
const anyTab = () => window.localStorage;

function read(store: () => Storage): Deal | null {
  try {
    const entry = JSON.parse(store().getItem(SAVED_AS) ?? "null");
    return entry?.version === VERSION ? readDeal(entry.data) : null;
  } catch {
    // Damaged, or the browser does not allow saved data. Either way there is nothing to load.
    return null;
  }
}

function write(store: () => Storage, text: string): SaveProblem | null {
  try {
    store().setItem(SAVED_AS, text);
    return null;
  } catch (error) {
    const name = error instanceof DOMException ? error.name : "";
    return name === "QuotaExceededError" || name === "NS_ERROR_DOM_QUOTA_REACHED" ? "full" : "blocked";
  }
}

export function loadDeal(): Deal | null {
  return read(thisTab) ?? read(anyTab);
}

/** Returns what went wrong, or null when the numbers are safe. */
export function saveDeal(deal: Deal): SaveProblem | null {
  const text = JSON.stringify({ version: VERSION, data: deal });
  write(thisTab, text);
  return write(anyTab, text);
}
