"use client";

import { Info } from "lucide-react";
import { useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { getTerm, type TermId } from "@/config/terms";

const EDGE = 12;
const WIDEST = 320;

/** Under the button when there is room, above it when there is not, and never past the side of the screen. */
function placeNear(button: DOMRect): CSSProperties {
  const width = Math.min(WIDEST, window.innerWidth - EDGE * 2);
  const middle = button.left + button.width / 2;
  const left = Math.max(EDGE, Math.min(window.innerWidth - width - EDGE, middle - width / 2));
  const roomBelow = window.innerHeight - button.bottom;
  return roomBelow < 200 && button.top > roomBelow
    ? { left, width, bottom: window.innerHeight - button.top - 8 }
    : { left, width, top: button.bottom - 8 };
}

/**
 * The small "i" that explains a word in simple terms. A mouse opens it by pointing. A tap or the Enter key
 * works everywhere else, because a phone has no way to point.
 */
export function InfoTip({ term, more }: { term: TermId; /** One more thing to say after the usual explanation. */ more?: string }) {
  const { name, meaning, example } = getTerm(term);
  const id = useId();
  const wrap = useRef<HTMLSpanElement>(null);
  const [place, setPlace] = useState<CSSProperties | null>(null);
  // Set by a press, so the explanation stays put when the mouse moves away.
  const [pinned, setPinned] = useState(false);

  const show = () => wrap.current && setPlace(placeNear(wrap.current.getBoundingClientRect()));
  const hide = () => {
    setPlace(null);
    setPinned(false);
  };

  const open = place !== null;
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      // Without this, Escape would also close the pull-up sheet the button is in.
      event.preventDefault();
      event.stopPropagation();
      hide();
    };
    const onPress = (event: PointerEvent) => {
      if (!wrap.current?.contains(event.target as Node)) hide();
    };
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("pointerdown", onPress);
    // Delay scroll/resize so a scroll or viewport resize caused by the tap that
    // opened the bubble (e.g. Android Chrome hiding its navigation bar) does not
    // immediately close it.
    const timer = setTimeout(() => {
      window.addEventListener("scroll", hide, true);
      window.addEventListener("resize", hide);
    }, 100);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("keydown", onKey, true);
      document.removeEventListener("pointerdown", onPress);
      window.removeEventListener("scroll", hide, true);
      window.removeEventListener("resize", hide);
    };
  }, [open]);

  return (
    <span
      ref={wrap}
      className="tip"
      onPointerEnter={(event) => event.pointerType === "mouse" && show()}
      onPointerLeave={(event) => event.pointerType === "mouse" && !pinned && hide()}
    >
      <button
        type="button"
        className="tip-button"
        aria-label={`What does ${name} mean?`}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => {
          if (pinned) return hide();
          show();
          setPinned(true);
        }}
      >
        <Info aria-hidden size={18} />
      </button>
      <span id={id} role="status">
        {open && (
          <span className="tip-bubble" style={place}>
            <span className="tip-text">
              <strong>{name}</strong>
              <span>{meaning}</span>
              {example && <span>{example}</span>}
              {more && <span>{more}</span>}
            </span>
          </span>
        )}
      </span>
    </span>
  );
}
