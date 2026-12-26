"use client";

import { Archive, Ellipsis, House as HouseIcon, Paperclip, Plus, ReceiptText, SlidersHorizontal, Undo2 } from "lucide-react";
import { useState, useSyncExternalStore, type ReactNode } from "react";
import { money, moneyCents } from "@/lib/cents";
import { dayWords } from "@/lib/expense-report";
import {
  billMath, drawTotals, everything, filterBills, isFiltered, jobStatuses, leftInBudget, methods, paymentStatus, picksPayments, shownTotals, sortBills, sorts, totalsOf,
  type Bill, type Book, type Filter, type JobStatus, type Method, type Sort, type Totals,
} from "@/lib/expenses";
import { plural } from "@/lib/format";
import { houseName } from "@/lib/house";
import type { Stage } from "@/lib/progress";
import { DownloadMenu, type Format } from "../download-menu";
import { SelectField } from "../fields";
import { TextField } from "../form";
import { Band, useReady } from "../frame";
import { HouseTabs } from "../house-tabs";
import { HouseProgress } from "../progress";
import { DeletedHouse } from "../restore-house";
import { BillForm } from "./bill-form";
import { BookContext, useBook, useBookState } from "./book";
import { BudgetForm, Categories, Draws, Vendors } from "./lists";
import { DrawTag, titleOf, UploadNotes } from "./parts";
import { ReceiptButton, ReceiptViewer } from "./receipts";
import { BillTable } from "./table";
import type { FormStart } from "./use-draft";

// ---------------------------------------------------------------- always in view

function Summary({ filter, shown, totals, left, onBudget }: { filter: Filter; shown: Bill[]; totals: Totals; left: number | null; onBudget: () => void }) {
  const { book } = useBook();
  const { budget } = book;
  const used = budget && left !== null ? (budget - left) / budget : 0;
  return (
    <section className="summary" aria-label="Totals">
      {isFiltered(filter) && (
        <p className="summary-note">
          Filter is on. Bills, paid and still owe are for the {plural(shown.length, "bill")} shown, out of {book.bills.length}
        </p>
      )}
      <dl>
        <div className="only-wide">
          <dt>Budget</dt>
          <dd>
            <button type="button" onClick={onBudget} aria-label={budget === null ? undefined : `Budget ${moneyCents(budget)}, change it`}>
              {budget === null ? "Set budget" : moneyCents(budget)}
            </button>
          </dd>
        </div>
        <div>
          <dt>Total bills</dt>
          <dd>{moneyCents(totals.totalBills)}</dd>
        </div>
        <div className="only-wide">
          <dt>{picksPayments(filter) ? "Paid, shown" : "Paid so far"}</dt>
          <dd>{moneyCents(totals.paid)}</dd>
        </div>
        <div>
          <dt>Still owe</dt>
          <dd>{moneyCents(totals.stillOwe)}</dd>
        </div>
        <div>
          <dt>Left in budget</dt>
          <dd className={left !== null && left < 0 ? "is-loss" : undefined}>
            <span className="only-wide">{left === null ? "\u2013" : moneyCents(left)}</span>
            <button type="button" className="only-narrow" onClick={onBudget} aria-label={left === null ? undefined : `Left in budget ${moneyCents(left)}, change the budget`}>
              {left === null ? "Set budget" : moneyCents(left)}
            </button>
          </dd>
        </div>
      </dl>
      {budget !== null && (
        <div className={used > 1 ? "meter is-near" : "meter"} role="img" aria-label={`${Math.round(used * 100)} percent of the budget is used`}>
          <span style={{ width: `${Math.min(100, used * 100)}%` }} />
        </div>
      )}
      {left !== null && left < 0 && <p className="field-error">Over budget by {money(-left)}</p>}
    </section>
  );
}

// ---------------------------------------------------------------- one bill on a phone

function BillCard({ bill, onOpen, onReceipts }: { bill: Bill; onOpen: (start: FormStart) => void; onReceipts: () => void }) {
  const { book, remove, busy } = useBook();
  const title = titleOf(book, bill);
  const { net, stillOwe, refundDue, overpaid } = billMath(bill);
  const draws = [...new Set(bill.payments.flatMap(({ draw }) => draw ?? []))];
  const count = bill.receipts.length;
  return (
    <li className="bill" id={`bill-${bill.id}`}>
      {count > 0 ? (
        <ReceiptButton receipt={bill.receipts[0]} more={count - 1} label={`${plural(count, "receipt")} for ${title}`} onClick={onReceipts} />
      ) : (
        <button type="button" className="receipt-button is-missing" onClick={onReceipts} aria-label={`No receipt for ${title}. Add one`}>
          <Paperclip aria-hidden size={18} />
        </button>
      )}
      <div className="bill-main">
        <h2>
          {/* The whole card opens the bill. */}
          <button type="button" onClick={() => onOpen({ mode: "edit", bill })}>
            <span className="visually-hidden">Edit </span>
            <span className="bill-title">{title}</span>
          </button>
        </h2>
        {title !== bill.description && bill.description && <p className="help bill-words">{bill.description}</p>}
        <p className="help bill-day">
          {dayWords(bill.date)} {draws.map((number) => <DrawTag key={number} number={number} />)}
        </p>
      </div>
      <div className="bill-money">
        <strong>{moneyCents(net)}</strong>
        <span className={stillOwe > 0 || overpaid > 0 ? "status is-owed" : "status"}>
          {stillOwe > 0 ? `Still owe ${moneyCents(stillOwe).slice(1)}` : refundDue > 0 ? `Refund due ${moneyCents(refundDue).slice(1)}` : overpaid > 0 ? `Paid ${moneyCents(overpaid).slice(1)} too much` : paymentStatus(bill)}
        </span>
      </div>
      <details className="menu">
        <summary aria-label={`More for ${title}`}>
          <Ellipsis aria-hidden size={20} />
        </summary>
        <div className="menu-items">
          {stillOwe > 0 && (
            <button type="button" className="button" onClick={() => onOpen({ mode: "pay", bill })}>
              Record payment
            </button>
          )}
          <button type="button" className="button" onClick={() => onOpen({ mode: "copy", bill })}>
            Duplicate
          </button>
          {net > 0 && (
            <button type="button" className="button" onClick={() => onOpen({ mode: "return", bill })}>
              Return or refund
            </button>
          )}
          <button type="button" className="button" disabled={busy} onClick={() => void remove({ kind: "bill", id: bill.id, words: `${title} deleted.` })}>
            Delete
          </button>
        </div>
      </details>
      <UploadNotes bill={bill.id} />
    </li>
  );
}

/** Bills from the empty row that are on their way, or that did not arrive. */
function UnsentBills({ onOpen }: { onOpen: (start: FormStart) => void }) {
  const { unsent, sendBill, dropUnsent } = useBook();
  return unsent.map((item) => {
    const name = `${item.draft.vendorName || item.draft.description}, $${item.draft.total.replace("$", "")},`;
    return item.problem ? (
      <div key={item.draft.id} className="note save-note is-problem" role="alert">
        <p>
          <strong>{name} is not saved.</strong> {item.problem}
        </p>
        <div className="button-row">
          <button type="button" className="button button-main" onClick={() => void sendBill(item)}>
            Try again
          </button>
          <button
            type="button"
            className="button"
            onClick={() => {
              dropUnsent(item.draft.id);
              onOpen({ mode: "new", draft: item.draft, files: item.files });
            }}
          >
            Change it
          </button>
        </div>
      </div>
    ) : (
      <p key={item.draft.id} className="visually-hidden" role="status">
        Saving {name}
      </p>
    );
  });
}

// ---------------------------------------------------------------- finding things

function Filters({ filter, onChange, children }: { filter: Filter; onChange: (change: Partial<Filter>) => void; children?: ReactNode }) {
  const { book } = useBook();
  const ready = useReady();
  const { draws, noDraw } = drawTotals(book);
  const years = [...new Set(book.bills.flatMap(({ payments }) => payments.map(({ date }) => date.slice(0, 4))))].sort().reverse();
  const year = years.find((each) => filter.from === `${each}-01-01` && filter.to === `${each}-12-31`);
  const [custom, setCustom] = useState(false);
  const any = { value: "", label: "All" };
  const choose = (name: "category" | "vendor" | "status" | "method", label: string, options: { value: string; label: string }[]) => (
    <SelectField id={`filter-${name}`} label={label} value={filter[name] ?? ""} onChange={(value) => onChange({ [name]: value || null })} options={[any, ...options]} />
  );
  return (
    <div className="fields filters" inert={!ready}>
      {children}
      <SelectField
        id="filter-draw"
        label="Draw"
        value={filter.draw === null ? "" : String(filter.draw)}
        onChange={(value) => onChange({ draw: value === "" ? null : value === "none" ? "none" : Number(value) })}
        options={[any, ...draws.map(({ number }) => ({ value: String(number), label: `Draw ${number}` })), ...(noDraw !== 0 ? [{ value: "none", label: "Not in a draw" }] : [])]}
      />
      {choose("category", "Category", [...book.categories.map(({ id, name }) => ({ value: id, label: name })), { value: "none", label: "No category" }])}
      {choose("vendor", "Store or sub", book.vendors.map(({ id, name }) => ({ value: id, label: name })))}
      {choose("status", "Job status", jobStatuses.map((status: JobStatus) => ({ value: status, label: status })))}
      {choose("method", "Paid by", methods.map((method: Method) => ({ value: method, label: method })))}
      <SelectField
        id="filter-dates"
        label="Dates paid"
        value={custom ? "custom" : (year ?? "")}
        onChange={(value) => {
          setCustom(value === "custom");
          if (value === "custom") return;
          onChange(value ? { from: `${value}-01-01`, to: `${value}-12-31` } : { from: "", to: "" });
        }}
        options={[any, ...years.map((each) => ({ value: each, label: `Tax year ${each}` })), { value: "custom", label: "Pick dates" }]}
      />
      {custom && (
        <>
          <TextField label="From" type="date" value={filter.from} onChange={(event) => onChange({ from: event.target.value })} />
          <TextField label="To" type="date" value={filter.to} onChange={(event) => onChange({ to: event.target.value })} />
        </>
      )}
      <label className="check">
        <input type="checkbox" checked={filter.owing} onChange={(event) => onChange({ owing: event.target.checked })} />
        <span>Still owe</span>
      </label>
      <label className="check">
        <input type="checkbox" checked={filter.noReceipt} onChange={(event) => onChange({ noReceipt: event.target.checked })} />
        <span>No receipt</span>
      </label>
    </div>
  );
}

// ---------------------------------------------------------------- the page

const WIDE = "(min-width: 768px)";
const watchWidth = (listener: () => void) => {
  const query = matchMedia(WIDE);
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
};
/** The server does not know how wide the screen is, so it sends both and the styles hide one. After that there is only one. */
const useView = () => useSyncExternalStore(watchWidth, () => (matchMedia(WIDE).matches ? "table" : "cards"), () => "both" as const);

const tabs = { bills: "Bills", draws: "Draws", categories: "Categories", vendors: "Stores and subs" };
type Tab = keyof typeof tabs;

export function ExpenseTracker({ person, first, stages, rehab }: { person: string; first: Book; stages: Stage[]; rehab: number }) {
  const state = useBookState(first);
  const { book, problem, busy, deleted, undo } = state;
  const ready = useReady();
  const [tab, setTab] = useState<Tab>("bills");
  const [filter, setFilter] = useState<Filter>(everything);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [filterRound, setFilterRound] = useState(0);
  const [sort, setSort] = useState<Sort>("newest");
  const view = useView();
  const [budgetOpen, setBudgetOpen] = useState(false);
  const [form, setForm] = useState<FormStart | null>(null);
  const [entry, setEntry] = useState<{ key: number; start: FormStart }>({ key: 0, start: { mode: "new" } });
  const [viewing, setViewing] = useState<{ bill: string; at: number } | null>(null);
  const [done, setDone] = useState("");
  const [withReceipts, setWithReceipts] = useState(false);
  const [zipState, setZipState] = useState("");

  const shown = sortBills(book, filterBills(book, filter), sort);
  const name = houseName(book.address);
  const report = { book, bills: shown, filter };
  const receipts = shown.reduce((count, bill) => count + bill.receipts.length, 0);

  const all = totalsOf(book.bills);
  const totals = isFiltered(filter) ? shownTotals(shown, filter) : all;
  const left = book.budget === null ? null : leftInBudget(book.budget, all.totalBills);

  /** On a computer a new bill goes in the empty row, on a phone in a form of its own. */
  const start = (next: FormStart) => {
    setDone("");
    if (view === "table") setEntry(({ key }) => ({ key: key + 1, start: next }));
    else setForm(next);
  };
  const saved = (words: string) => {
    const bill = form?.bill?.id;
    setForm(null);
    setDone(words);
    if (bill) requestAnimationFrame(() => document.getElementById(`bill-${bill}`)?.scrollIntoView({ block: "center" }));
  };

  const download = async (format: Format) => {
    if (format === "pdf") await (await import("@/lib/expense-pdf")).downloadExpensePdf(report, withReceipts);
    else if (format === "xlsx") await (await import("@/lib/expense-excel")).downloadExpenseExcel(report);
    else (await import("@/lib/expense-csv")).downloadExpenseCsv(report);
  };
  const downloadZip = async () => {
    setZipState("Getting the receipts\u2026");
    try {
      await (await import("@/lib/expense-zip")).downloadReceiptZip(report, (count) => setZipState(`Getting receipt ${count} of ${receipts}\u2026`));
      setZipState("");
    } catch {
      setZipState("Some receipts could not be reached, so nothing was downloaded. Check your connection and try again.");
    }
  };

  const menu = <DownloadMenu onDownload={download} blocked={book.bills.length === 0 ? "Add a bill first, then download the report." : undefined} />;
  const sorting = <SelectField<Sort> id="sort" label="Sort" hideLabel={view !== "cards"} value={sort} onChange={setSort} options={Object.entries(sorts).map(([value, label]) => ({ value: value as Sort, label }))} />;
  const viewed = book.bills.find(({ id }) => id === viewing?.bill);
  return (
    <BookContext value={state}>
      <div className="expenses">
      <div className="house-bar">
        <HouseIcon aria-hidden size={18} />
        <strong>{name}</strong>
        <span className="house-bar-state" />
        <HouseTabs house={book.house} current="expenses" />
      </div>
      {!state.houseDeleted && <HouseProgress house={book.house} first={stages} />}
      <div className="shell">
        <h1 className="visually-hidden only-narrow">Expenses</h1>
        <Band icon={ReceiptText} title="Expenses" lead="Every bill, payment and receipt of this house">
          {view !== "cards" && menu}
        </Band>
        <Summary filter={filter} shown={shown} totals={totals} left={left} onBudget={() => setBudgetOpen(true)} />
        {state.houseDeleted && <DeletedHouse house={book.house} onDone={() => void state.refresh()} />}
        <div className={state.houseDeleted ? "page-body read-only" : "page-body"} inert={!ready || state.houseDeleted}>
          {budgetOpen ? (
            <BudgetForm rehab={rehab} onClose={() => setBudgetOpen(false)} />
          ) : (
            <>
              <div className="category-tabs" role="group" aria-label="Show">
                {Object.entries(tabs).map(([id, label]) => (
                  <button key={id} type="button" aria-label={label} aria-pressed={tab === id} onClick={() => setTab(id as Tab)}>
                    {id === "vendors" ? (
                      <span>
                        Stores<span className="only-wide"> and subs</span>
                      </span>
                    ) : (
                      label
                    )}
                  </button>
                ))}
              </div>
              <p className="visually-hidden" role="status">
                {done}
              </p>
              {tab === "draws" && <Draws />}
              {tab === "categories" && <Categories />}
              {tab === "vendors" && <Vendors />}
              {tab === "bills" && (
                <>
                  {book.bills.length > 0 && (
                    <>
                      <div className="find">
                        <TextField label="Search" hideLabel type="search" placeholder="Search bills" value={filter.search} onChange={(event) => setFilter({ ...filter, search: event.target.value })} />
                        {view !== "cards" && sorting}
                        <button type="button" className="button" aria-expanded={filtersOpen} onClick={() => setFiltersOpen(!filtersOpen)}>
                          <SlidersHorizontal aria-hidden size={18} />
                          <span className="find-word">Filters</span>
                        </button>
                        {isFiltered(filter) && (
                          <button
                            type="button"
                            className="button"
                            onClick={() => {
                              setFilter(everything);
                              setFilterRound(filterRound + 1);
                            }}
                          >
                            Show all bills
                          </button>
                        )}
                      </div>
                      {filtersOpen && <Filters key={filterRound} filter={filter} onChange={(change) => setFilter((now) => ({ ...now, ...change }))}>{view === "cards" && sorting}</Filters>}
                      {filter.to && filter.from > filter.to && <p className="field-error">The first date is after the last one.</p>}
                    </>
                  )}
                  <UnsentBills onOpen={start} />
                  {problem && !form && (
                    <p className="field-error" role="alert">
                      {problem}
                    </p>
                  )}
                  {view !== "cards" && (
                    <div className="only-wide">
                      <BillTable person={person} shown={shown} filter={filter} totals={totals} left={left} entry={entry} onEntry={start} onReceipts={(bill, at = 0) => setViewing({ bill, at })} />
                    </div>
                  )}
                  {view !== "table" && (
                    <div className="only-narrow">
                      {shown.length === 0 ? (
                        <p className="note">{book.bills.length === 0 ? "No bills yet. Add the first one, with a photo of its receipt." : "No bill matches. Change the search or the filters."}</p>
                      ) : (
                        <ul className="bills">
                          {shown.map((bill) => (
                            <BillCard key={bill.id} bill={bill} onOpen={start} onReceipts={() => setViewing({ bill: bill.id, at: 0 })} />
                          ))}
                        </ul>
                      )}
                      <div className="add-bar">
                        <button type="button" className="button button-main" onClick={() => start({ mode: "new" })}>
                          <Plus aria-hidden size={18} />
                          Add bill
                        </button>
                      </div>
                    </div>
                  )}
                  {book.bills.length > 0 && (
                    <section className="card" aria-label="Download options">
                      <h2>Downloads</h2>
                      {view === "cards" && <div className="card-download">{menu}</div>}
                      <p className="help">
                        <span className="only-wide">PDF, Excel and CSV are at the top of the page. </span>Every file has the bills shown here, so a filter such as a tax year or a draw counts there too.
                      </p>
                      <label className="check">
                        <input type="checkbox" checked={withReceipts} onChange={(event) => setWithReceipts(event.target.checked)} />
                        <span>Add the receipts at the end of the PDF</span>
                      </label>
                      <button type="button" className="button" disabled={receipts === 0 || zipState.endsWith("\u2026")} onClick={downloadZip}>
                        <Archive aria-hidden size={18} />
                        {receipts === 0 ? "No receipts to download" : `Download ${plural(receipts, "receipt")} as a zip`}
                      </button>
                      <p role="status">{zipState}</p>
                    </section>
                  )}
                </>
              )}
              {problem && tab !== "bills" && (
                <p className="field-error" role="alert">
                  {problem}
                </p>
              )}
            </>
          )}
        </div>
      </div>
      {form && <BillForm key={`${form.mode}-${form.bill?.id}`} person={person} start={form} onClose={() => setForm(null)} onSaved={saved} />}
      {viewed && <ReceiptViewer bill={viewed} first={viewing?.at} title={titleOf(book, viewed)} onClose={() => setViewing(null)} />}
      {deleted && (
        <div className="toast on-navy" role="status">
          <span>{deleted.words}</span>
          <button type="button" className="button" disabled={busy} onClick={() => void undo()}>
            <Undo2 aria-hidden size={18} />
            Undo
          </button>
        </div>
      )}
      </div>
    </BookContext>
  );
}

