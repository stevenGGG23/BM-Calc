import type { jsPDF } from "jspdf";
import type { Numbers } from "./deal";
import { formatMoney, formatPercent, plainNumber, plural } from "./format";
import { moneyPath } from "./money-path";
import { blue, gray, ink, navy } from "./pdf-colors";
import { levelColors } from "./rating";

/**
 * The whole flip as boxes and arrows, drawn from the numbers of each deal. The lender sits above the four
 * steps and you sit under them, so no two arrows ever cross.
 */
const PADDING = 12;
const COLUMN_GAP = 28;
const INTRO = 24;
const SOURCE = 34;
const ARROW = 28;
const STEP = 70;
const FORK = 30;
const SHARE = 50;

const arrowColor = "#4F7392";

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

const middle = ({ x, width }: Box) => x + width / 2;
const bottom = ({ y, height }: Box) => y + height;

export const mapHeight = ({ result }: Numbers): number =>
  INTRO + (result.loan > 0 ? SOURCE + ARROW : 0) + STEP + ARROW + SOURCE + FORK + SHARE + PADDING;

export function drawMap(doc: jsPDF, { result, rating }: Numbers, left: number, top: number, width: number) {
  const path = moneyPath(result);
  const inner = { x: left + PADDING, width: width - PADDING * 2 };

  const write = (text: string, x: number, y: number, size: number, color: string, bold = false, align: "left" | "center" | "right" = "left") =>
    doc.setFont("helvetica", bold ? "bold" : "normal").setFontSize(size).setTextColor(color).text(text, x, y, { align });

  /** The main figure in a box. A very long one is printed smaller, so it stays inside. */
  const figure = (amount: number, at: Box, y: number, color: string, align: "left" | "center" = "left") => {
    const text = formatMoney(amount);
    const room = at.width - 16;
    const size = Math.min(13, (13 * room) / doc.setFont("helvetica", "bold").setFontSize(13).getTextWidth(text));
    write(text, align === "center" ? middle(at) : at.x + 8, y, size, color, true, align);
  };

  const box = ({ x, y, width: w, height }: Box, fill: string, edge: string, thickness = 1) =>
    doc.setFillColor(fill).setDrawColor(edge).setLineWidth(thickness).roundedRect(x, y, w, height, 6, 6, "FD");

  const line = (x1: number, y1: number, x2: number, y2: number) =>
    doc.setDrawColor(arrowColor).setLineWidth(1.4).line(x1, y1, x2, y2);

  /** An arrow that stops just short of the box it points to. Arrows only ever go right, down or up. */
  const arrow = (x1: number, y1: number, x2: number, y2: number, dashed = false) => {
    const [dx, dy] = [Math.sign(x2 - x1), Math.sign(y2 - y1)];
    const [tipX, tipY] = [x2 - dx * 2, y2 - dy * 2];
    const [baseX, baseY] = [tipX - dx * 7, tipY - dy * 7];
    doc.setLineDashPattern(dashed ? [2.5, 2.5] : [], 0);
    line(x1, y1, baseX, baseY);
    doc.setLineDashPattern([], 0).setFillColor(arrowColor).triangle(tipX, tipY, baseX + dy * 4, baseY + dx * 4, baseX - dy * 4, baseY - dx * 4, "F");
  };

  /** Boxes side by side, all the same size. */
  const rowOf = (count: number, y: number, height: number): Box[] => {
    const each = (inner.width - COLUMN_GAP * (count - 1)) / count;
    return Array.from({ length: count }, (_, i) => ({ x: inner.x + i * (each + COLUMN_GAP), y, width: each, height }));
  };

  /** Whoever pays, over or under the steps they pay for, with an arrow and an amount to each. */
  const payer = (from: Box, label: string, total: number, payments: [Box, number][]) => {
    box(from, navy, navy);
    write(label, middle(from), from.y + 13, 8.5, "#FFFFFF", false, "center");
    figure(total, from, from.y + 27.5, "#FFFFFF", "center");
    for (const [to, amount] of payments) {
      if (Math.round(amount) <= 0) continue;
      const down = to.y > from.y;
      const [start, end] = down ? [bottom(from), to.y] : [from.y, bottom(to)];
      arrow(middle(to), start, middle(to), end);
      write(formatMoney(amount), middle(to) + 8, (start + end) / 2 + 3, 8.5, ink, true);
    }
  };

  const hasLoan = result.loan > 0;
  const loss = Math.round(path.sale.profit) < 0;
  const ending = loss ? "Here it falls short, so part of your cash does not come back." : "What is left over is yours.";
  write(`Follow the arrows. Every dollar goes in at the start, and the sale price pays it back at the end. ${ending}`, inner.x, top + 15, 7.5, gray);

  const stepsTop = top + INTRO + (hasLoan ? SOURCE + ARROW : 0);
  const steps = rowOf(4, stepsTop, STEP);
  const [buy, fix, hold, sell] = steps;
  const over = (first: Box, last: Box, y: number): Box => ({ x: first.x, y, width: last.x + last.width - first.x, height: SOURCE });

  const parts: [title: string, total: number, lines: [string, number][]][] = [
    ["1. Buy the house", path.lender.buying + path.you.buying, [["Price", result.purchasePrice], ["Points and fees", result.points + result.otherLoanCosts + result.buying]]],
    ["2. Fix it up", path.lender.rehab + path.you.rehab, [["Rehab", result.rehab], ["Draw fees", result.drawFees]]],
    [`3. Hold it ${plural(result.months, "month")}`, path.you.holding, [["Interest", result.interest], ["Taxes and bills", result.holding], ["Staging, marketing", result.preSale]]],
  ];
  parts.forEach(([title, total, lines], i) => {
    const at = steps[i];
    box(at, "#E4EEF6", arrowColor);
    write(title, at.x + 8, at.y + 14, 8.5, navy, true);
    figure(total, at, at.y + 30, navy);
    lines
      .filter(([, amount]) => Math.round(amount) > 0)
      .forEach(([label, amount], j) => {
        write(label, at.x + 8, at.y + 43 + j * 9.5, 7, gray);
        write(formatMoney(amount), at.x + at.width - 8, at.y + 43 + j * 9.5, 7, ink, false, "right");
      });
  });
  box(sell, blue, blue);
  write("4. Sell it", sell.x + 8, sell.y + 14, 8.5, "#FFFFFF", true);
  figure(result.arv, sell, sell.y + 30, "#FFFFFF");
  write("Sale price (ARV)", sell.x + 8, sell.y + 43, 7, "#FFFFFF");
  steps.slice(1).forEach((to, i) => {
    const from = steps[i];
    arrow(from.x + from.width, from.y + STEP / 2, to.x, to.y + STEP / 2);
  });

  if (hasLoan) payer(over(buy, fix, top + INTRO), "The lender puts in", result.loan, [[buy, path.lender.buying], [fix, path.lender.rehab]]);
  const you = over(buy, hold, stepsTop + STEP + ARROW);
  payer(you, "You put in", result.cashNeeded, [[buy, path.you.buying], [fix, path.you.rehab], [hold, path.you.holding]]);

  // The sale price is shared out along one line, with an arrow down to everyone who gets a part of it.
  const { sellingCosts, loanPaidBack, cashBack, profit } = path.sale;
  const returned = `${formatPercent(result.returnOnCost ?? 0)} return`;
  const verdict = loss || !rating ? returned : `${rating.words}, ${returned}`;
  const shares: [label: string, amount: number, note: string][] = [
    ["Selling costs", sellingCosts, `${plainNumber(result.sellingPct * 100)}% of the sale, plus fees`],
    ...(hasLoan ? [["Loan paid back", loanPaidBack, "Everything you borrowed"] as [string, number, string]] : []),
    ["Your cash back", cashBack, loss ? `Out of ${formatMoney(result.cashNeeded)} you put in` : "Everything you put in"],
    [loss ? "Net loss" : "Net profit", profit, path.owedAtSale > 0 ? `You also owe ${formatMoney(path.owedAtSale)}` : verdict],
  ];
  const sharesTop = bottom(you) + FORK;
  const fork = bottom(you) + 11;
  const ends = rowOf(shares.length, sharesTop, SHARE);
  line(middle(sell), bottom(sell), middle(sell), fork);
  line(middle(ends[0]), fork, Math.max(middle(sell), middle(ends[ends.length - 1])), fork);
  ends.forEach((at, i) => {
    const [label, amount, note] = shares[i];
    const isProfit = i === shares.length - 1;
    const colors = isProfit && rating ? levelColors[rating.level] : null;
    // Dashed when none of the sale price gets there.
    arrow(middle(at), fork, middle(at), at.y, Math.round(amount) <= 0);
    box(at, colors?.tint ?? "#FFFFFF", colors?.strong ?? arrowColor, colors ? 2.5 : 1);
    write(label, middle(at), at.y + 14, 8.5, navy, true, "center");
    figure(amount, at, at.y + 30, navy, "center");
    write(note, middle(at), at.y + 42, 7, colors ? ink : gray, false, "center");
  });
}
