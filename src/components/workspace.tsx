"use client";

import { House as HouseIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { brand } from "@/config/brand";
import { calculators } from "@/config/calculators";
import { houseName } from "@/lib/house";
import { isBlank } from "@/lib/saved-deal";
import type { Stage } from "@/lib/progress";
import { onStatus, retrySave, saveStatus, type SaveStatus } from "@/lib/storage";
import { createStore, StoreContext, useApp, type Opened } from "@/lib/store";
import { CashCalculator } from "./cash-calculator";
import { FlipCalculator } from "./flip-calculator";
import { HouseTabs } from "./house-tabs";
import { OutOfPocketCalculator } from "./out-of-pocket-calculator";
import { HouseProgress } from "./progress";
import { RehabCalculator } from "./rehab-calculator";
import { BACK, DeletedHouse, useNews } from "./restore-house";

const views = { flip: FlipCalculator, rehab: RehabCalculator, cash: CashCalculator, oop: OutOfPocketCalculator };

const start: SaveStatus = { state: "saved", kept: true, problem: "" };
export const useSaveStatus = () => useSyncExternalStore(onStatus, saveStatus, () => start);

const words = { saved: "Saved", saving: "Saving\u2026", waiting: "Not saved yet", refused: "Not saved" };

/** Says which house is on screen and whether its numbers are safe. */
function HouseBar() {
  const { state } = useSaveStatus();
  const house = useApp((app) => app.house);
  const address = useApp((app) => app.deal.address);
  const deleted = useApp((app) => app.deletedAt !== null);
  const example = useApp((app) => app.house === null && !isBlank(app.deal));
  return (
    <div className="house-bar">
      <HouseIcon aria-hidden size={18} />
      <strong>{house ? houseName(address) : example ? "Example" : "New house"}</strong>
      <span className="house-bar-state" role="status">
        {house ? (deleted ? "Deleted" : words[state]) : example ? "Change a number to save it as your own" : "Saves as you type"}
      </span>
      {house ? (
        <HouseTabs house={house} current="deal" />
      ) : (
        <Link href="/houses" prefetch={false}>
          All houses
        </Link>
      )}
    </div>
  );
}

/** Anything about saving that the person has to know or decide. */
function SaveMessages() {
  const { state, kept, problem } = useSaveStatus();
  const missing = useApp((app) => app.missing);
  const house = useApp((app) => app.house);
  const deletedAt = useApp((app) => app.deletedAt);
  const [news, tell] = useNews();
  if (house && deletedAt) return <DeletedHouse key={house} house={house} onDone={() => tell(`This house ${BACK}`)} />;
  if (news) {
    return (
      <p className="note save-note" role="status">
        {news}
      </p>
    );
  }
  if (missing) {
    return (
      <div className="note save-note" role="alert">
        <p>
          <strong>That house is not in your list.</strong> It may have been deleted for good. This is a blank one.
        </p>
      </div>
    );
  }
  if (state !== "waiting" && state !== "refused") return null;
  return (
    <div className="note save-note is-problem" role="alert">
      <p>
        <strong>{state === "refused" ? "Your last change was not saved." : "Your numbers are not saved yet."}</strong>{" "}
        {state === "refused"
          ? problem
          : kept
            ? "There is no connection. They are safe on this device and save by themselves when the signal is back."
            : "There is no connection, and this browser does not keep data. Leave this page open until it says Saved."}
      </p>
      {state === "waiting" && (
        <button type="button" className="button" onClick={retrySave}>
          Try again
        </button>
      )}
    </div>
  );
}

function CurrentCalculator() {
  const path = usePathname();
  const { id, title } = calculators.find((calculator) => calculator.path === path) ?? calculators[0];
  useEffect(() => {
    document.title = `${title} | ${brand.name}`;
  }, [title]);
  const deleted = useApp((app) => app.deletedAt !== null);
  const View = views[id];
  return (
    <div className={deleted ? "read-only" : undefined} inert={deleted}>
      <View />
    </div>
  );
}

/** How far the house on screen is. Not for one that is deleted, or not saved yet. */
function CurrentProgress({ of, stages }: { of: string | null; stages: Stage[] | null }) {
  const { state } = useSaveStatus();
  const house = useApp((app) => app.house);
  const deleted = useApp((app) => app.deletedAt !== null);
  if (!house || deleted) return null;
  return <HouseProgress key={house} house={house} first={house === of ? stages : null} saved={state === "saved"} />;
}

/** All four calculators around one house. The tabs switch between them without loading anything. */
export function Workspace({ stages, ...opened }: Opened & { stages: Stage[] | null }) {
  const [store] = useState(() => createStore(opened));
  useEffect(() => store.start(), [store]);
  return (
    <StoreContext value={store}>
      <HouseBar />
      <SaveMessages />
      <CurrentProgress of={opened.house?.id ?? null} stages={stages} />
      <CurrentCalculator />
    </StoreContext>
  );
}
