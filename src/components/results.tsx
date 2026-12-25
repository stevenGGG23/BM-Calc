"use client";

import { ChartNoAxesColumn, ChevronDown, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import type { TermId } from "@/config/terms";
import { positive } from "@/lib/calc";
import type { Deal, Numbers } from "@/lib/deal";
import { costChecks } from "@/lib/deal";
import { formatMoney, formatPercent } from "@/lib/format";
import type { Rating } from "@/lib/rating";
import { saleShares, type Table } from "@/lib/tables";
import { InfoTip } from "./info-tip";

/** The one number a calculator is about, with a green, orange or red ring for how good the whole flip is. */
export function AnswerCard({
  label,
  term,
  value,
  loss,
  rating,
  profit,
  note,
}: {
  label: string;
  term: TermId;
  value: string;
  loss?: boolean;
  rating: Rating | null;
  /** Said next to the rating on calculators where the big number is something else. */
  profit?: number;
  note: ReactNode;
}) {
  return (
    <div className={rating ? `answer on-navy is-${rating.level}` : "answer on-navy"}>
      <p className="answer-label">
        <ChartNoAxesColumn aria-hidden size={20} />
        {label}
        <InfoTip term={term} />
      </p>
      <p className={loss ? "answer-value is-loss" : "answer-value"}>{value}</p>
      {rating && (
        <p className={profit === undefined ? "answer-rating is-alone" : "answer-rating"}>
          <span className={`rating is-${rating.level}`}>{rating.words}</span>
          <span>
            {profit !== undefined && `${formatMoney(Math.abs(profit))} ${Math.round(profit) < 0 ? "loss" : "profit"} `}
            <InfoTip term="rating" />
          </span>
        </p>
      )}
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

function TableBody({ table: { title, columns, rows, note } }: { table: Table }) {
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
            <tr key={label} className={kind === "total" ? "is-total" : undefined}>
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

/** A table under a blue title bar. `folded` starts it closed, for detail most people only need sometimes. */
export function ResultTable({
  table,
  icon: Icon,
  folded,
  children,
}: {
  table: Table;
  icon: LucideIcon;
  folded?: boolean;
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
      <TableBody table={table} />
    </section>
  );
}

/** One bar cut into what the sale price pays for. The amounts are in the table under it. */
export function SaleBar({ numbers: { result } }: { numbers: Numbers }) {
  const shares = saleShares(result).filter(({ amount }) => amount > 0);
  const total = shares.reduce((sum, { amount }) => sum + amount, 0);
  if (total === 0 || !positive(result.arv)) return null;
  const short = result.profit < 0;
  const summary = shares.map(({ label, amount }) => `${label} ${formatPercent(amount / result.arv, 0)}`).join(", ");
  return (
    <div className="sale-bar">
      <div role="img" aria-label={`Where the sale price goes: ${summary}`}>
        {shares.map(({ label, amount, color }) => (
          <span key={label} style={{ flexGrow: amount / total, background: color }} />
        ))}
        {short && <i style={{ left: `${(result.arv / total) * 100}%` }} />}
      </div>
      <p>{short ? "The line marks the sale price. The costs run past it." : "Where the sale price goes"}</p>
    </div>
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
