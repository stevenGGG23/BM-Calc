"use client";
import { Copy, Wrench, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import ReactDOM from "react-dom";
import { arvGroupId, toolGroups } from "@/config/links";
import { useApp } from "@/lib/store";

interface ToolsPanelProps {
  open: boolean;
  onClose: () => void;
  initialGroup?: string;
}

function ToolsPanel({ open, onClose, initialGroup }: ToolsPanelProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState(false);
  const address = useApp((app) => app.deal.address);

  const copy = async () => {
    if (!address) return;
    await navigator.clipboard.writeText(address);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Focus trap: cycle through focusable elements inside the panel
  const trapFocus = useCallback((e: KeyboardEvent) => {
    if (!open || !panelRef.current) return;
    if (e.key === "Escape") { onClose(); return; }
    if (e.key !== "Tab") return;
    const focusable = Array.from(
      panelRef.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )
    ).filter((el) => !el.closest("[hidden]"));
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (e.shiftKey) {
      if (document.activeElement === first) { e.preventDefault(); last.focus(); }
    } else {
      if (document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    document.addEventListener("keydown", trapFocus);
    // Focus the first focusable element in the panel
    const timer = setTimeout(() => {
      const first = panelRef.current?.querySelector<HTMLElement>(
        'button:not([disabled]), a[href]'
      );
      first?.focus();
    }, 50);
    return () => {
      document.removeEventListener("keydown", trapFocus);
      clearTimeout(timer);
    };
  }, [open, trapFocus]);

  // Scroll to initialGroup when opened
  useEffect(() => {
    if (!open || !initialGroup) return;
    const timer = setTimeout(() => {
      const el = document.getElementById(`tools-group-${initialGroup}`);
      el?.scrollIntoView({ block: "nearest" });
    }, 100);
    return () => clearTimeout(timer);
  }, [open, initialGroup]);

  if (typeof window === "undefined") return null;

  return ReactDOM.createPortal(
    <>
      {/* Backdrop (mobile only via CSS) */}
      <div
        className={open ? "tools-backdrop is-open" : "tools-backdrop"}
        aria-hidden="true"
        onClick={onClose}
      />
      {/* Panel */}
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="Tools and resources"
        className={open ? "tools-panel is-open" : "tools-panel"}
        hidden={!open}
      >
        <div className="tools-panel-header">
          <h2>Tools</h2>
          <button
            type="button"
            className="icon-button"
            onClick={onClose}
            aria-label="Close tools panel"
          >
            <X aria-hidden size={20} />
          </button>
        </div>
        {address && (
          <div className="tools-section">
            <button type="button" className="button" onClick={copy}>
              <Copy aria-hidden size={16} />
              {copied ? "Copied" : "Copy address"}
            </button>
          </div>
        )}
        {toolGroups.map((group) => (
          <section key={group.id} className="tools-section" id={`tools-group-${group.id}`}>
            {group.folded ? (
              <details>
                <summary className="tools-group-title">{group.title}</summary>
                <div className="tools-links">
                  {group.links.map((link, i) =>
                    link.url ? (
                      <a key={i} href={link.url} target="_blank" rel="noopener noreferrer" className="tools-link">
                        {link.label}
                      </a>
                    ) : (
                      <p key={i} className="tools-text">{link.label}</p>
                    )
                  )}
                </div>
              </details>
            ) : (
              <>
                <h3 className="tools-group-title">{group.title}</h3>
                <div className="tools-links">
                  {group.links.map((link, i) => (
                    <a key={i} href={link.url} target="_blank" rel="noopener noreferrer" className="tools-link">
                      {link.label}
                    </a>
                  ))}
                </div>
                {group.id === arvGroupId && (
                  <p className="tools-note">
                    Start within half a mile, sold in the last 6 months, and within 10 percent of your square feet.
                    If there are too few, widen one at a time, to 1 mile, 12 months and 20 percent.
                    Use homes that are already renovated and as close to yours as you can find.
                    When comps disagree, use the lower number.
                  </p>
                )}
              </>
            )}
          </section>
        ))}
      </div>
    </>,
    document.body
  );
}

/** Dispatched on `window` to open the tools panel to a specific group from anywhere on the page. */
export const OPEN_TOOLS_EVENT = "bm:open-tools";

export function ToolsButton() {
  const [open, setOpen] = useState(false);
  const [initialGroup, setInitialGroup] = useState<string | undefined>(undefined);
  // useSyncExternalStore safely returns false on server and true on client,
  // avoiding the SSR/hydration mismatch that typeof window checks cause.
  const mounted = useSyncExternalStore(() => () => {}, () => true, () => false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const handleClose = useCallback(() => {
    setOpen(false);
    setInitialGroup(undefined);
    // Return focus to the trigger button
    triggerRef.current?.focus();
  }, []);

  const openPanel = useCallback((group?: string) => {
    setInitialGroup(group);
    setOpen(true);
  }, []);

  // Listen for the open-tools event from anywhere on the page
  useEffect(() => {
    const handler = (e: Event) => {
      const group = (e as CustomEvent<{ group?: string }>).detail?.group;
      openPanel(group);
    };
    window.addEventListener(OPEN_TOOLS_EVENT, handler);
    return () => window.removeEventListener(OPEN_TOOLS_EVENT, handler);
  }, [openPanel]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="button"
        onClick={() => openPanel()}
        aria-expanded={open}
      >
        <Wrench aria-hidden size={16} />
        Tools
      </button>
      {mounted && (
        <ToolsPanel open={open} onClose={handleClose} initialGroup={initialGroup} />
      )}
    </>
  );
}

