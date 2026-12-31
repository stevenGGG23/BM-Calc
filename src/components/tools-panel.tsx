"use client";
import { Copy, Wrench, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { arvGroupId, toolGroups } from "@/config/links";
import { useApp } from "@/lib/store";

export function ToolsButton() {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const address = useApp((app) => app.deal.address);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  useEffect(() => {
    if (!open) triggerRef.current?.focus();
  }, [open]);

  const copy = async () => {
    if (!address) return;
    await navigator.clipboard.writeText(address);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <>
      <button ref={triggerRef} type="button" className="button" onClick={() => setOpen(true)} aria-expanded={open}>
        <Wrench aria-hidden size={16} />
        Tools
      </button>
      {open && (
        <div className="tools-overlay" onClick={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
          <div ref={panelRef} role="dialog" aria-modal="true" aria-label="Tools and resources" className="tools-panel">
            <div className="tools-panel-header">
              <h2>Tools</h2>
              <button type="button" className="icon-button" onClick={() => setOpen(false)} aria-label="Close tools panel">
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
                          <a key={i} href={link.url} target="_blank" rel="noopener noreferrer" className="tools-link">{link.label}</a>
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
                        <a key={i} href={link.url} target="_blank" rel="noopener noreferrer" className="tools-link">{link.label}</a>
                      ))}
                    </div>
                    {group.id === arvGroupId && (
                      <p className="tools-note">Within half a mile to 1 mile, sold in the last 6 to 12 months, and within 10 to 20 percent of your square feet. Use homes that are already renovated. When comps disagree, use the lower number.</p>
                    )}
                  </>
                )}
              </section>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
