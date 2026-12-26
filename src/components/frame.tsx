"use client";

import { ChevronDown, RotateCcw, Undo2, type LucideIcon } from "lucide-react";
import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import type { Rating } from "@/lib/rating";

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

const never = () => () => {};
/** False until the page can react to typing. Anything typed into a field before that would be lost. */
export const useReady = () => useSyncExternalStore(never, () => true, () => false);

export interface BarItem {
  label: string;
  value: string;
}

/** The dark band at the top of every page: an icon, the title, one line about it, and the buttons. */
export function Band({ icon: Icon, title, lead, children }: { icon: LucideIcon; title: string; lead: string; children?: ReactNode }) {
  return (
    <header className="band on-navy">
      <span className="band-icon" aria-hidden>
        <Icon size={32} strokeWidth={1.75} />
      </span>
      <div className="band-text">
        <h1>{title}</h1>
        <p>{lead}</p>
      </div>
      {children && <div className="band-actions">{children}</div>}
    </header>
  );
}

/** Undo, and either Try an example or Start over. */
export function StepButtons({
  blank,
  canUndo,
  onUndo,
  onExample,
  onStartOver,
}: {
  blank: boolean;
  canUndo: boolean;
  onUndo: () => void;
  onExample: () => void;
  onStartOver: () => void;
}) {
  return (
    <>
      {(canUndo || !blank) && (
        <button type="button" className="button" disabled={!canUndo} onClick={onUndo}>
          <Undo2 aria-hidden size={18} />
          Undo
        </button>
      )}
      {blank ? (
        <button type="button" className="button" onClick={onExample}>
          Try an example
        </button>
      ) : (
        <button type="button" className="button" onClick={onStartOver}>
          <RotateCcw aria-hidden size={18} />
          Start over
        </button>
      )}
    </>
  );
}

/**
 * The frame around every calculator: the title band with its buttons, the fields on the left and the
 * results on the right. On a phone the results come after the fields, and a bar along the bottom keeps the
 * main numbers in view.
 */
export function Frame({
  icon,
  title,
  lead,
  actions,
  bar,
  rating,
  results,
  children,
}: {
  icon: LucideIcon;
  title: string;
  lead: string;
  actions: ReactNode;
  bar: BarItem[];
  rating?: Rating | null;
  results: ReactNode;
  children: ReactNode;
}) {
  const ready = useReady();
  return (
    <div className="shell">
      <Band icon={icon} title={title} lead={lead}>
        {actions}
      </Band>

      {/* The script in the layout hides this while a returning visitor's own numbers load. */}
      <div className={ready ? "columns" : "columns is-waiting"} inert={!ready}>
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
