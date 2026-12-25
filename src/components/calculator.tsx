"use client";

import { ChevronDown, Download, RotateCcw, Undo2, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { isBlank } from "@/lib/saved-deal";
import { showExample, startOver, undo, useApp, useDeal } from "@/lib/store";

type Format = "pdf" | "xlsx" | "csv";

const FORMAT_KEY = "download-format";

function savedFormat(): Format {
  try {
    const v = localStorage.getItem(FORMAT_KEY);
    if (v === "xlsx" || v === "csv") return v;
  } catch {}
  return "pdf";
}

const LABELS: Record<Format, string> = { pdf: "PDF report", xlsx: "Excel workbook (.xlsx)", csv: "Plain data (.csv)" };

/** Split button: main download action on the left, format picker on the right. */
function DownloadButton() {
  const { deal, numbers } = useDeal();
  const [format, setFormat] = useState<Format>("pdf");
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<"ready" | "working" | "failed" | "blank">("ready");
  const menuRef = useRef<HTMLDivElement>(null);

  // Load saved preference once on mount (localStorage is not available during SSR)
  useEffect(() => { setFormat(savedFormat()); }, []);

  // Close menu on outside click or Escape
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    const onPress = (e: PointerEvent) => { if (menuRef.current && !menuRef.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("pointerdown", onPress);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      document.removeEventListener("pointerdown", onPress);
    };
  }, [open]);

  const run = async (fmt: Format) => {
    if (isBlank(deal)) return setState("blank");
    setState("working");
    try {
      if (fmt === "pdf") {
        const { downloadReport } = await import("@/lib/pdf");
        await downloadReport(deal, numbers);
      } else if (fmt === "xlsx") {
        const { downloadExcel } = await import("@/lib/excel");
        await downloadExcel(deal, numbers);
      } else {
        const { downloadCsv } = await import("@/lib/csv");
        downloadCsv(deal, numbers);
      }
      setState("ready");
    } catch {
      setState("failed");
    }
  };

  const pick = (fmt: Format) => {
    setFormat(fmt);
    setOpen(false);
    try { localStorage.setItem(FORMAT_KEY, fmt); } catch {}
    run(fmt);
  };

  const message = {
    ready: "",
    working: "Preparing\u2026",
    blank: isBlank(deal) ? "Type in some numbers first, then download." : "",
    failed: "Could not create the file. Check your connection and try again.",
  }[state];

  const busy = state === "working";

  return (
    <>
      <div className="split-btn" ref={menuRef}>
        <button
          type="button"
          className="button button-main split-btn-main"
          disabled={busy}
          onClick={() => run(format)}
          aria-label={`Download ${LABELS[format]}`}
        >
          <Download aria-hidden size={18} />
          Download
        </button>
        <button
          type="button"
          className="button button-main split-btn-arrow"
          disabled={busy}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-label="Choose download format"
          onClick={() => setOpen((o) => !o)}
        >
          <ChevronDown aria-hidden size={16} />
        </button>
        {open && (
          <ul className="split-btn-menu" role="listbox" aria-label="Download format">
            {(["pdf", "xlsx", "csv"] as Format[]).map((fmt) => (
              <li key={fmt} role="option" aria-selected={fmt === format}>
                <button type="button" onClick={() => pick(fmt)}>
                  {LABELS[fmt]}
                  {fmt === "csv" && <span className="split-btn-note">No formatting. For importing into other tools.</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <p className="band-message" role="status">
        {message}
      </p>
    </>
  );
}

/** Reads the answer out to screen readers once typing pauses, instead of on every key. */
function Announce({ text }: { text: string }) {
  const [spoken, setSpoken] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setSpoken(text), 1200);
    return () => clearTimeout(timer);
  }, [text]);
  return (
    <p className="visually-hidden" role="status">
      {spoken}
    </p>
  );
}

export interface BarItem {
  label: string;
  value: string;
}

/**
 * The frame around every calculator: the title band with its buttons, the fields on the left and the
 * results on the right. On a phone the results come after the fields, and a bar along the bottom keeps the
 * main numbers in view.
 */
export function Calculator({
  icon: Icon,
  title,
  lead,
  bar,
  results,
  children,
}: {
  icon: LucideIcon;
  title: string;
  lead: string;
  bar: BarItem[];
  results: ReactNode;
  children: ReactNode;
}) {
  const ready = useApp((app) => app.ready);
  const canUndo = useApp((app) => app.past.length > 0);
  const blank = useApp((app) => isBlank(app.deal));
  const { rating } = useDeal().numbers;

  return (
    <div className="shell">
      <header className="band on-navy">
        <span className="band-icon" aria-hidden>
          <Icon size={32} strokeWidth={1.75} />
        </span>
        <div className="band-text">
          <h1>{title}</h1>
          <p>{lead}</p>
        </div>
        <div className="band-actions">
          {(canUndo || !blank) && (
            <button type="button" className="button" disabled={!canUndo} onClick={undo}>
              <Undo2 aria-hidden size={18} />
              Undo
            </button>
          )}
          {blank ? (
            <button type="button" className="button" onClick={showExample}>
              Try an example
            </button>
          ) : (
            <button type="button" className="button" onClick={startOver}>
              <RotateCcw aria-hidden size={18} />
              Start over
            </button>
          )}
          <DownloadButton />
        </div>
      </header>

      {/* The script in the layout hides this while a returning visitor's own numbers load. */}
      <div className={ready ? "columns" : "columns is-waiting"}>
        <div className="stack">{children}</div>
        <section id="results" className="stack" aria-label="Results">
          {results}
        </section>
      </div>

      <a href="#results" className={rating ? `results-bar on-navy is-${rating.level}` : "results-bar on-navy"}>
        {bar.map(({ label, value }) => (
          <span key={label} className="results-bar-item">
            <span>{label}</span>
            <strong>{value}</strong>
          </span>
        ))}
        <ChevronDown aria-hidden size={22} />
        <span className="visually-hidden">See all results</span>
      </a>
      <Announce text={[...bar.map(({ label, value }) => `${label} ${value}`), ...(rating ? [rating.words] : [])].join(". ")} />
    </div>
  );
}
