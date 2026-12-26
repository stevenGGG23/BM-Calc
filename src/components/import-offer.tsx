"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { Deal } from "@/lib/deal";
import { houseName } from "@/lib/house";
import { dealsOnDevice, importDeal } from "@/lib/storage";

const answeredKey = (person: string) => `import-answered:${person}`;

/** Offers to add deals that were saved on this device before the site had logins. Nothing is deleted unless it was added. */
export function ImportOffer({ person, company }: { person: string; company: string }) {
  const [deals, setDeals] = useState<Deal[]>([]);
  const [state, setState] = useState<"asking" | "working" | "failed" | "done">("asking");
  const [added, setAdded] = useState<string[]>([]);

  useEffect(() => {
    try {
      if (localStorage.getItem(answeredKey(person))) return;
    } catch {
      return;
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the server cannot see what this browser kept
    setDeals(dealsOnDevice());
  }, [person]);

  if (state === "done") {
    return (
      <div className="banner" role="status">
        <div className="wrap">
          <p>Added {added.join(" and ")} to your houses.</p>
          <Link href="/houses" className="button" onClick={() => setState("asking")}>
            See all houses
          </Link>
        </div>
      </div>
    );
  }
  if (deals.length === 0) return null;

  const names = deals.map(({ address }) => (address.trim() ? houseName(address) : "a house with no address"));
  const add = async () => {
    setState("working");
    try {
      for (const deal of deals) await importDeal(deal);
      setAdded(names);
      setDeals([]);
      setState("done");
    } catch {
      setState("failed");
    }
  };
  const refuse = () => {
    localStorage.setItem(answeredKey(person), "no");
    setDeals([]);
  };
  return (
    <div className="banner" role="region" aria-label="Deals on this device">
      <div className="wrap">
        <p>
          <strong>Saved on this device from before: {names.join(" and ")}.</strong>{" "}
          {state === "failed" ? "It could not be added, so it is still on this device. Check your connection and try again." : `Add it to the houses of ${company}?`}
        </p>
        <div className="button-row">
          <button type="button" className="button" disabled={state === "working"} onClick={refuse}>
            No thanks
          </button>
          <button type="button" className="button button-main" disabled={state === "working"} onClick={add}>
            {state === "working" ? "Adding\u2026" : "Add to our houses"}
          </button>
        </div>
      </div>
    </div>
  );
}
