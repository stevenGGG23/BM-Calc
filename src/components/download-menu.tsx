"use client";

import { ChevronDown, Download } from "lucide-react";
import { useState, useSyncExternalStore } from "react";

export type Format = "pdf" | "xlsx" | "csv";

const names: Record<Format, string> = { pdf: "PDF", xlsx: "Excel", csv: "CSV" };
const REMEMBERED_AS = "download-format";

let picked: Format | null = null;
const listeners = new Set<() => void>();

function lastPicked(): Format {
  if (picked) return picked;
  try {
    const saved = localStorage.getItem(REMEMBERED_AS);
    if (saved && saved in names) return saved as Format;
  } catch {
    // The browser does not allow saved data. PDF it is.
  }
  return "pdf";
}

function pick(format: Format) {
  picked = format;
  try {
    localStorage.setItem(REMEMBERED_AS, format);
  } catch {
    // It still counts until the page is closed.
  }
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** The menu that picks a kind of file, and the button that makes it. `blocked` says why there is nothing to download yet. */
export function DownloadMenu({ onDownload, blocked }: { onDownload: (format: Format) => Promise<void>; blocked?: string }) {
  const format = useSyncExternalStore(subscribe, lastPicked, () => "pdf" as Format);
  const [state, setState] = useState<"ready" | "working" | "failed" | "blocked">("ready");

  const run = async () => {
    if (blocked) return setState("blocked");
    setState("working");
    try {
      await onDownload(format);
      setState("ready");
    } catch {
      setState("failed");
    }
  };

  const message = {
    ready: "",
    working: "Preparing\u2026",
    blocked: blocked ?? "",
    failed: "Could not create the file. Check your connection and try again.",
  }[state];

  return (
    <>
      <div className="fmt-pick">
        <div className="fmt-select-wrap">
          <select className="fmt-select" value={format} aria-label="Download format" onChange={(event) => pick(event.target.value as Format)}>
            {Object.entries(names).map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
          <ChevronDown className="fmt-select-arrow" aria-hidden size={16} />
        </div>
        <button type="button" className="button button-main fmt-pick-download" disabled={state === "working"} onClick={run} aria-label={`Download as ${names[format]}`}>
          <Download aria-hidden size={18} />
          Download
        </button>
      </div>
      <p className="band-message" role="status">
        {message}
      </p>
    </>
  );
}
