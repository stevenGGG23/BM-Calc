"use client";

import Link from "next/link";
import { useState } from "react";
import type { House } from "@/lib/house";
import { sawHouse } from "@/lib/storage";
import { useSend } from "./form";

/** Brings a deleted house back with everything in it. It always ends with words: it worked, or why it did not. */
export function useRestore(house: string, onDone: () => void) {
  const { busy, problem, send } = useSend();
  const restore = async () => {
    const found = await send<House>(`/api/houses/${house}`, "PATCH", { deleted: false });
    if (!found) return;
    // The calculators may have this house on screen. The answer is its newest version.
    sawHouse(found);
    onDone();
  };
  return { busy, problem: problem && `It was not restored. ${problem}`, restore };
}

export const BACK = "is back, with its numbers, bills, payments, receipts and budget.";

/** On the page of a house that someone deleted. */
export function DeletedHouse({ house, onDone }: { house: string; onDone: () => void }) {
  const { busy, problem, restore } = useRestore(house, onDone);
  return (
    <div className={problem ? "note save-note is-problem" : "note save-note"} role="alert">
      <p>
        <strong>This house was deleted.</strong> {problem || "Restore it to work on it again. Until then nothing in it can be changed."}
      </p>
      <div className="button-row">
        <Link href="/houses" prefetch={false} className="button">
          All houses
        </Link>
        <button type="button" className="button button-main" disabled={busy} onClick={() => void restore()}>
          {busy ? "Restoring\u2026" : "Restore it"}
        </button>
      </div>
    </div>
  );
}

/** Goes away by itself after a few seconds. */
export function useNews(): [string, (words: string) => void] {
  const [news, setNews] = useState({ words: "", timer: 0 });
  const tell = (words: string) => {
    window.clearTimeout(news.timer);
    setNews({ words, timer: words ? window.setTimeout(() => setNews({ words: "", timer: 0 }), 8_000) : 0 });
  };
  return [news.words, tell];
}
