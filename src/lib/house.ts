import type { Deal } from "./deal";

/** A house as the browser gets it. */
export interface House {
  id: string;
  deal: Deal;
  /** Goes up with every save. */
  revision: number;
  updatedAt: string;
  /** The name of whoever saved it last. */
  updatedBy: string | null;
  deletedAt: string | null;
}

/** How long a deleted house or company can be brought back. */
export const DAYS_TO_RESTORE = 30;

const DAY = 24 * 60 * 60 * 1000;
export const daysLeft = (deletedAt: string, now = Date.now()) => Math.max(0, Math.ceil((Date.parse(deletedAt) + DAYS_TO_RESTORE * DAY - now) / DAY));

export const canRestore = (deletedAt: string, now = Date.now()) => Date.parse(deletedAt) + DAYS_TO_RESTORE * DAY > now;

export const NO_ADDRESS = "No address yet";
export const houseName = (address: string) => address.trim() || NO_ADDRESS;

/** True when what was typed to confirm a delete is the name on screen. Capital letters do not matter. */
export const sameName = (typed: string, name: string) => typed.trim().toLowerCase() === name.trim().toLowerCase();

export const newId = (): string => crypto.randomUUID();
