"use client";

import { useEffect } from "react";
import { ask, latestHouse, refreshHouse, startSaving } from "@/lib/storage";

/** Soon after a page opens, in case it was loaded while the last save was still on its way. */
const FIRST_MS = 1_500;
const BUSY_MS = 20_000;
const IDLE_MS = 60_000;
/** After this long without a tap or a key, the page asks less often. */
const IDLE_AFTER_MS = 5 * 60_000;

/**
 * Asks every few seconds whether this person may still be here. Someone an admin signs out is sent to the
 * sign-in page even if they never touch anything. It also brings in what a partner changed on the same house.
 */
export function SessionWatch({ person }: { person: string }) {
  useEffect(() => {
    void startSaving(person);
    let lastTouch = Date.now();
    let timer: ReturnType<typeof setTimeout>;
    const check = async () => {
      clearTimeout(timer);
      if (document.visibilityState === "hidden") return;
      try {
        const house = new URLSearchParams(window.location.search).get("house");
        const known = house ? latestHouse(house) : undefined;
        const { revision } = await ask<{ revision: number | null }>(`/api/session${known ? `?house=${known.id}` : ""}`);
        if (known && revision !== null && revision > known.revision) await refreshHouse(known.id);
      } catch {
        // No signal right now. A sign-in that ended has already gone to the sign-in page.
      }
      clearTimeout(timer);
      timer = setTimeout(check, Date.now() - lastTouch > IDLE_AFTER_MS ? IDLE_MS : BUSY_MS);
    };
    const touch = () => (lastTouch = Date.now());
    timer = setTimeout(check, FIRST_MS);
    const again = ["pageshow", "online"] as const;
    again.forEach((name) => window.addEventListener(name, check));
    document.addEventListener("visibilitychange", check);
    window.addEventListener("pointerdown", touch);
    window.addEventListener("keydown", touch);
    return () => {
      clearTimeout(timer);
      again.forEach((name) => window.removeEventListener(name, check));
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("pointerdown", touch);
      window.removeEventListener("keydown", touch);
    };
  }, [person]);
  return null;
}
