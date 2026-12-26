"use client";

import { ChartNoAxesColumn, ChartPie, ChevronDown, type LucideIcon } from "lucide-react";
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { ringMeaning, type TermId } from "@/config/terms";
import { positive, type FlipResult } from "@/lib/calc";
import type { Deal, Numbers } from "@/lib/deal";
import { costChecks } from "@/lib/deal";
import { formatPercent } from "@/lib/format";
import type { Rating } from "@/lib/rating";
import { dealTable, saleShares, type Table } from "@/lib/tables";
import { InfoTip } from "./info-tip";

/**
 * The one number a calculator is about, with a soft green, orange or red ring for how good the whole flip
 * is. The "i" says what the color means, and screen readers hear it, because they cannot see it.
 */
export function AnswerCard({
  label,
  term,
  value,
  loss,
  rating,
  note,
}: {
  label: string;
  term: TermId;
  value: string;
  loss?: boolean;
  rating: Rating | null;
  note: ReactNode;
}) {
  return (
    <div className={rating ? `answer on-navy is-${rating.level}` : "answer on-navy"}>
      <p className="answer-label">
        <ChartNoAxesColumn aria-hidden size={20} />
        {label}
        <InfoTip term={term} more={rating ? ringMeaning : undefined} />
      </p>
      <p className={loss ? "answer-value is-loss" : "answer-value"}>{value}</p>
      {rating && <p className="visually-hidden">{rating.words}</p>}
      <p className="answer-note">{note}</p>
    </div>
  );
}

export interface Tile {
  label: string;
  value: string;
  icon: LucideIcon;
  term?: TermId;
}

/** The next most important numbers, two to a row. */
export function Tiles({ tiles }: { tiles: Tile[] }) {
  return (
    <dl className="tiles">
      {tiles.map(({ label, value, icon: Icon, term }) => (
        <div key={label} className="tile">
          <dt>
            <Icon aria-hidden size={18} />
            {label}
            {term && <InfoTip term={term} />}
          </dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Tells which row with a color the mouse is on. Fingers have the bar itself, which they can slide along. */
type OnPoint = (label: string | null) => void;

function TableBody({ table: { title, columns, rows, note }, onPoint }: { table: Table; onPoint?: OnPoint }) {
  const layout = [columns && "has-columns", rows.some(({ level }) => level) && "has-rating"];
  return (
    <>
      <table className={["statement", ...layout].filter(Boolean).join(" ")}>
        <caption className="visually-hidden">{title}</caption>
        {columns && (
          <thead>
            <tr>
              {columns.map((name, i) => (
                <th key={name || i} scope="col">
                  {name || <span className="visually-hidden">Item</span>}
                </th>
              ))}
            </tr>
          </thead>
        )}
        <tbody>
          {rows.map(({ label, term, detail, values, kind, loss, level, color }) => (
            <tr
              key={label}
              className={kind === "total" ? "is-total" : undefined}
              onPointerEnter={(event) => color && event.pointerType === "mouse" && onPoint?.(label)}
              onPointerLeave={(event) => color && event.pointerType === "mouse" && onPoint?.(null)}
            >
              <th scope="row">
                {color && <span className="swatch" style={{ background: color }} aria-hidden />}
                {label}
                {term && <InfoTip term={term} />}
                {detail && <span className="row-detail">{detail}</span>}
              </th>
              {values.map((value, i) => (
                <td key={i} className={loss && value.startsWith("-") ? "is-loss" : undefined}>
                  {level && i === values.length - 1 ? <span className={`rating is-${level}`}>{value}</span> : value}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {note && <p className="table-note">{note}</p>}
    </>
  );
}

/** A table under a black title bar. `folded` starts it closed, for detail most people only need sometimes. */
export function ResultTable({
  table,
  icon: Icon,
  folded,
  onPoint,
  children,
}: {
  table: Table;
  icon: LucideIcon;
  folded?: boolean;
  onPoint?: OnPoint;
  /** Goes between the title bar and the first row. */
  children?: ReactNode;
}) {
  const title = (
    <>
      <Icon aria-hidden size={18} />
      <span className="table-title">{table.title}</span>
      {table.total && <span className="table-total">{table.total}</span>}
    </>
  );
  if (folded) {
    return (
      <details className="table-card">
        <summary className="table-bar on-navy">
          {title}
          <ChevronDown aria-hidden size={20} className="table-arrow" />
        </summary>
        <TableBody table={table} />
      </details>
    );
  }
  return (
    <section className="table-card">
      <h2 className="table-bar on-navy">
        {title}
        {table.term && <InfoTip term={table.term} />}
      </h2>
      {children}
      <TableBody table={table} onPoint={onPoint} />
    </section>
  );
}

/** How close is close enough to a thin piece of the bar, so a cost of one percent can still be pointed at. */
const REACH = 8;

/** The piece under a pointer, counting from the left. */
function pieceAt(track: Element, x: number): number {
  const distances = [...track.querySelectorAll(".sale-piece")].map((piece) => {
    const { left, right, width } = piece.getBoundingClientRect();
    const fromMiddle = Math.abs(x - (left + right) / 2);
    // Below zero, so a thin piece wins over the wide one next to it.
    if (width < REACH * 2 && fromMiddle < REACH) return fromMiddle / REACH - 1;
    return Math.max(left - x, x - right, 0);
  });
  return distances.indexOf(Math.min(...distances));
}

/**
 * One bar cut into what the sale price pays for. Point at a piece, tap it, slide along the bar or use the
 * arrow keys, and it shows that piece's share of the sale price.
 */
function SaleBar({ result, shown, onShow }: { result: FlipResult; shown: string | null; onShow: (label: string | null) => void }) {
  const track = useRef<HTMLDivElement>(null);
  const shares = saleShares(result).filter(({ amount }) => amount > 0);
  const total = shares.reduce((sum, { amount }) => sum + amount, 0);
  const at = shares.findIndex(({ label }) => label === shown);
  const isOpen = at >= 0;

  // A tap leaves the share on screen. The next tap anywhere else puts it away.
  useEffect(() => {
    if (!isOpen) return;
    const onPress = (event: PointerEvent) => {
      if (!track.current?.contains(event.target as Node)) onShow(null);
    };
    document.addEventListener("pointerdown", onPress);
    return () => document.removeEventListener("pointerdown", onPress);
  }, [isOpen, onShow]);

  if (total === 0 || !positive(result.arv)) return null;
  const short = result.profit < 0;
  const percent = (amount: number) => formatPercent(amount / result.arv);
  const showAt = (event: ReactPointerEvent) => onShow(shares[pieceAt(event.currentTarget, event.clientX)].label);
  const onKey = (event: KeyboardEvent) => {
    const last = shares.length - 1;
    const next = { ArrowRight: Math.min(last, at + 1), ArrowLeft: Math.max(0, at - 1), Home: 0, End: last }[event.key];
    if (event.key === "Escape") onShow(null);
    if (next === undefined) return;
    event.preventDefault();
    onShow(shares[next].label);
  };

  const before = shares.slice(0, at).reduce((sum, { amount }) => sum + amount, 0);
  const middle = isOpen ? ((before + shares[at].amount / 2) / total) * 100 : 0;
  return (
    <div className="sale-bar">
      <p>{short ? "The line marks the sale price. The costs run past it." : "Where the sale price goes"}</p>
      <div
        ref={track}
        className={isOpen ? "sale-track is-pointed" : "sale-track"}
        role="img"
        aria-label={`Where the sale price goes: ${shares.map(({ label, amount }) => `${label} ${percent(amount)}`).join(", ")}`}
        tabIndex={0}
        onPointerMove={showAt}
        onPointerDown={showAt}
        onPointerLeave={(event) => event.pointerType === "mouse" && onShow(null)}
        onFocus={() => !isOpen && onShow(shares[0].label)}
        onBlur={() => onShow(null)}
        onKeyDown={onKey}
      >
        {shares.map(({ label, amount, color }, i) => (
          <span key={label} className={i === at ? "sale-piece is-shown" : "sale-piece"} style={{ flexGrow: amount / total, background: color }} />
        ))}
        {short && <i className="sale-mark" style={{ left: `${(result.arv / total) * 100}%` }} />}
        {isOpen && (
          <span className="sale-share" style={{ "--middle": `${middle}%` } as CSSProperties}>
            <span className="swatch" style={{ background: shares[at].color }} />
            {shares[at].label} <strong>{percent(shares[at].amount)}</strong>
          </span>
        )}
      </div>
    </div>
  );
}

/** Where the sale price goes, as a bar and a list. Pointing at a color in either one shows its share on the bar. */
export function SaleBreakdown({ numbers }: { numbers: Numbers }) {
  const [shown, setShown] = useState<string | null>(null);
  return (
    <ResultTable table={dealTable(numbers)} icon={ChartPie} onPoint={setShown}>
      <SaleBar result={numbers.result} shown={shown} onShow={setShown} />
    </ResultTable>
  );
}

/** Opens the group a field is in, brings it into view and puts the cursor in it. */
function goToField(id: string) {
  const field = document.getElementById(id);
  const group = field?.closest("details");
  if (group) group.open = true;
  field?.scrollIntoView({ block: "center" });
  field?.focus({ preventScroll: true });
}

/** Costs that are still zero, each one a link to its field. */
export function CostChecks({ deal, numbers }: { deal: Deal; numbers: Numbers }) {
  const checks = costChecks(deal, numbers);
  if (checks.length === 0) return null;
  return (
    <div className="note">
      <p>
        <strong>Easy to forget.</strong> These are still zero:
      </p>
      <ul>
        {checks.map(({ text, field }) => (
          <li key={field}>
            <a
              href={`#${field}`}
              onClick={(event) => {
                event.preventDefault();
                goToField(field);
              }}
            >
              {text}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
