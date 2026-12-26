"use client";

import { ChevronDown, ChevronRight, Copy, Paperclip, Plus, RotateCcw, Trash2 } from "lucide-react";
import { Fragment, useEffect, useId, useRef, useState, type CSSProperties, type DragEvent, type FocusEvent, type KeyboardEvent, type ReactNode, type Ref } from "react";
import { cellText, cellWords, draftOf, needsDetails, newDraft, newRow, paidNow, readDraft, withCell, type Column } from "@/lib/bill-draft";
import { centsText, money, moneyCents, toCents } from "@/lib/cents";
import { billMath, isFiltered, jobStatuses, methods, paymentStatus, picksPayments, type Bill, type Filter, type JobStatus, type Method, type Totals } from "@/lib/expenses";
import { plural } from "@/lib/format";
import { newId } from "@/lib/house";
import { RECEIPT_TYPES } from "@/lib/receipt-files";
import { AddSub, PickedFiles, PickFiles, Plan, Rows, SameVendor, VendorList } from "./bill-form";
import { today, useBook } from "./book";
import { DrawTag, PaidWith, titleOf, UploadNotes } from "./parts";
import { ReceiptButton } from "./receipts";
import { restOf, returnOf, useBillDraft, type FormStart } from "./use-draft";

const columns: { id: Column | "owe"; label: string }[] = [
  { id: "date", label: "Date" },
  { id: "vendorName", label: "Store or sub" },
  { id: "description", label: "Description" },
  { id: "category", label: "Category" },
  { id: "total", label: "Total bill" },
  { id: "paid", label: "Paid" },
  { id: "owe", label: "Still owe" },
  { id: "method", label: "Paid by" },
  { id: "status", label: "Job status" },
  { id: "draw", label: "Draw" },
  { id: "note", label: "Note" },
];
const labelOf = (column: Column) => columns.find(({ id }) => id === column)!.label;
const editable = columns.flatMap(({ id }) => (id === "owe" ? [] : [id]));
const ALL = columns.length + 2;
const isMoney = (column: Column | "owe") => column === "total" || column === "paid" || column === "owe";
const cellId = (bill: string, column: Column) => `cell-${bill}-${column}`;

/** What is still owed on a bill, in bold, or in words that nothing is. */
function Owe({ bill }: { bill: Pick<Bill, "cents" | "payments" | "refunds"> }) {
  const { stillOwe, refundDue, overpaid } = billMath(bill);
  if (stillOwe > 0) return <strong>{moneyCents(stillOwe)}</strong>;
  if (refundDue > 0) return <span className="is-loss">Refund due {money(refundDue).slice(1)}</span>;
  if (overpaid > 0) return <span className="is-loss">Paid {money(overpaid).slice(1)} too much</span>;
  return paymentStatus(bill);
}

/** Files can be dropped anywhere on a row. */
function useDrop(onFiles: (files: File[]) => void) {
  const [over, setOver] = useState(false);
  const hasFiles = (event: DragEvent) => event.dataTransfer.types.includes("Files");
  return {
    over,
    props: {
      onDragOver: (event: DragEvent) => {
        if (!hasFiles(event)) return;
        event.preventDefault();
        setOver(true);
      },
      onDragLeave: (event: DragEvent) => !event.currentTarget.contains(event.relatedTarget as Node | null) && setOver(false),
      onDrop: (event: DragEvent) => {
        if (!hasFiles(event)) return;
        event.preventDefault();
        setOver(false);
        onFiles([...event.dataTransfer.files]);
      },
    },
  };
}

function Paperclips({ label, count = 0, onFiles }: { label: string; count?: number; onFiles: (files: File[]) => void }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" className="receipt-button is-missing" aria-label={label} title="Add a photo or PDF" onClick={() => input.current?.click()}>
        <Paperclip aria-hidden size={18} />
        {count > 0 && <span className="thumb-more">{count}</span>}
      </button>
      <input
        ref={input}
        type="file"
        hidden
        multiple
        accept={RECEIPT_TYPES}
        onChange={(event) => {
          onFiles([...(event.target.files ?? [])]);
          event.target.value = "";
        }}
      />
    </>
  );
}

/** The right kind of box for a column. The same ones are in the empty row and in a cell that is being changed. */
function CellInput({ column, value, onChange, list, ref, placeholder, onFocus, ...more }: {
  column: Column;
  value: string;
  onChange: (value: string) => void;
  list?: string;
  ref?: Ref<HTMLInputElement & HTMLSelectElement>;
  "aria-label": string;
  "aria-invalid"?: boolean;
  disabled?: boolean;
  onKeyDown?: (event: KeyboardEvent) => void;
  onBlur?: () => void;
  placeholder?: string;
  onFocus?: (event: FocusEvent<HTMLInputElement>) => void;
}) {
  const { book } = useBook();
  if (column === "category" || column === "method" || column === "status") {
    const options =
      column === "category"
        ? [{ value: "", label: "No category" }, ...book.categories.map(({ id, name }) => ({ value: id, label: name }))]
        : (column === "method" ? methods : jobStatuses).map((each) => ({ value: each as string, label: each as string }));
    return (
      <select ref={ref} value={value} onChange={(event) => onChange(event.target.value)} {...more}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    );
  }
  const kinds: Partial<Record<Column, object>> = {
    date: { type: "date" },
    vendorName: { list, maxLength: 120 },
    description: { maxLength: 500 },
    total: { inputMode: "decimal", maxLength: 18 },
    paid: { inputMode: "decimal", maxLength: 18 },
    draw: { inputMode: "numeric", maxLength: 2 },
    note: { maxLength: 2000 },
  };
  return <input ref={ref} type="text" autoComplete="off" value={value} onChange={(event) => onChange(event.target.value)} {...kinds[column]} placeholder={placeholder} onFocus={onFocus} {...more} />;
}

// ---------------------------------------------------------------- one cell of a saved bill

/** How someone left a cell: with Tab the next one opens, with Enter the keyboard stays there. */
type Leave = "next" | "stay" | "away";

function CellEditor({ column, start, label, list, byMouse, onSave, onLeave }: { column: Column; byMouse: boolean; start: string; label: string; list: string; onSave: (typed: string) => string; onLeave: (how: Leave) => void }) {
  const [typed, setTyped] = useState(start);
  const [wrong, setWrong] = useState(false);
  const box = useRef<HTMLInputElement & HTMLSelectElement>(null);
  /** Leaving takes the box away, and that alone would count as leaving again. */
  const left = useRef(false);
  useEffect(() => {
    const input = box.current;
    input?.focus();
    if (input && "select" in input && column !== "date") input.select();
    try {
      if (byMouse && input?.tagName === "SELECT") input.showPicker();
    } catch {
      // This browser opens the list only by itself.
    }
  }, [column, byMouse]);
  const leave = (how: Leave, value: string | null) => {
    if (left.current) return;
    left.current = true;
    if (value !== null && value.trim() !== start && onSave(value)) {
      left.current = false;
      setWrong(true);
      return;
    }
    onLeave(how);
  };
  return (
    <CellInput
      ref={box}
      column={column}
      value={typed}
      list={list}
      aria-label={label}
      aria-invalid={wrong || undefined}
      onChange={(value) => {
        setTyped(value);
        setWrong(false);
        // With the arrow keys each step is a change, so there it waits for Enter or Tab.
        if (byMouse && box.current?.tagName === "SELECT") leave("stay", value);
      }}
      onBlur={() => leave("away", typed)}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          leave("stay", null);
        } else if (event.key === "Enter") {
          event.preventDefault();
          leave("stay", typed);
        } else if (event.key === "Tab" && !event.shiftKey) {
          event.preventDefault();
          leave("next", typed);
        }
      }}
    />
  );
}

// ---------------------------------------------------------------- a saved bill

interface Saving {
  typed: string;
  failed: boolean;
}

function BillRow({ bill, list, editing, isOpen, locked, saving, onEdit, onSave, onOpen, onReceipts }: {
  bill: Bill;
  list: string;
  editing: Column | null;
  isOpen: boolean;
  /** Something in the details is not saved yet, so the cells wait. */
  locked: boolean;
  saving: Record<string, Saving>;
  onEdit: (column: Column | null) => void;
  onSave: (column: Column, typed: string) => string;
  onOpen: (open: boolean) => void;
  onReceipts: () => void;
}) {
  const { book, addFiles, uploads } = useBook();
  const title = titleOf(book, bill);
  const drop = useDrop((files) => addFiles(bill.id, files));
  const [byMouse, setByMouse] = useState(false);
  const draft = draftOf(book, bill, today());
  const { net, paid } = billMath(bill);
  const draws = [...new Set(bill.payments.flatMap(({ draw }) => draw ?? []))];

  const shown = (column: Column): ReactNode => {
    const typed = saving[cellId(bill.id, column)]?.typed;
    if (typed !== undefined) return column === "draw" && typed ? <DrawTag number={Number(typed)} /> : cellWords(column, typed, book.categories);
    if (column === "total") return moneyCents(net);
    if (column === "paid") return moneyCents(paid);
    if (column === "method") return [...new Set(bill.payments.map(({ method }) => method))].join(", ");
    if (column === "draw") return draws.map((number) => <DrawTag key={number} number={number} />);
    return cellWords(column, draft[column], book.categories);
  };
  const cell = (column: Column) => {
    const how = saving[cellId(bill.id, column)];
    const label = `${labelOf(column)} of ${title}`;
    if (editing === column) {
      return (
        <CellEditor
          column={column}
          start={how?.failed ? how.typed : cellText(draft, column)}
          label={label}
          list={list}
          byMouse={byMouse}
          onSave={(typed) => onSave(column, typed)}
          onLeave={(leaving) => {
            const next = leaving === "next" ? editable[editable.indexOf(column) + 1] : undefined;
            setByMouse(false);
            onEdit(next && !needsDetails(bill, next) ? next : null);
            if (leaving !== "away") requestAnimationFrame(() => (!next || needsDetails(bill, next)) && document.getElementById(cellId(bill.id, next ?? column))?.focus());
          }}
        />
      );
    }
    const words = shown(column);
    const empty = !words || (Array.isArray(words) && words.length === 0);
    return (
      <button
        type="button"
        id={cellId(bill.id, column)}
        className={how ? (how.failed ? "cell is-failed" : "cell is-saving") : "cell"}
        disabled={locked}
        title={typeof words === "string" && words.length > 12 ? words : undefined}
        onClick={(event) => {
          // A click made with the keyboard has no count.
          setByMouse(event.detail > 0);
          if (needsDetails(bill, column)) onOpen(true);
          else onEdit(column);
        }}
      >
        <span className="visually-hidden">{label}: </span>
        {empty ? <span className="visually-hidden">empty</span> : <span className="cell-words">{words}</span>}
      </button>
    );
  };

  return (
    <>
      <tr className={drop.over ? "bill is-over" : "bill"} id={`bill-${bill.id}`} {...drop.props}>
        <td className="col-open">
          <button type="button" className="row-arrow" aria-expanded={isOpen} aria-label={`Details of ${title}`} onClick={() => onOpen(!isOpen)}>
            {isOpen ? <ChevronDown aria-hidden size={18} /> : <ChevronRight aria-hidden size={18} />}
          </button>
        </td>
        <td className="col-receipt">
          {bill.receipts.length > 0 ? (
            <ReceiptButton receipt={bill.receipts[0]} more={bill.receipts.length - 1} label={`${plural(bill.receipts.length, "receipt")} for ${title}`} onClick={onReceipts} />
          ) : (
            <Paperclips label={`No receipt for ${title}. Add one`} onFiles={(files) => addFiles(bill.id, files)} />
          )}
        </td>
        {columns.map(({ id }) =>
          id === "owe" ? (
            <td key={id} className="col-owe is-money">
              <span className="cell">
                <Owe bill={bill} />
              </span>
            </td>
          ) : id === "vendorName" ? (
            <th key={id} scope="row" className="col-vendorName">
              {cell(id)}
            </th>
          ) : (
            <td key={id} className={isMoney(id) ? `col-${id} is-money` : `col-${id}`}>
              {cell(id)}
            </td>
          ),
        )}
      </tr>
      {uploads.some((upload) => upload.bill === bill.id) && (
        <Wide>
          <UploadNotes bill={bill.id} />
        </Wide>
      )}
    </>
  );
}

/** A line across the whole table that stays in view when the table is moved sideways. */
function Wide({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <tr className={className ? `wide ${className}` : "wide"}>
      <td colSpan={ALL}>
        <div className="wide-inside">{children}</div>
      </td>
    </tr>
  );
}

// ---------------------------------------------------------------- what is under the arrow

function BillDetails({ bill, person, onUnsaved, onClose, onCopy, onReceipt }: { bill: Bill; person: string; onUnsaved: (unsaved: boolean) => void; onClose: () => void; onCopy: () => void; onReceipt: (at: number) => void }) {
  const { book, act, busy, remove, addFiles } = useBook();
  const state = useBillDraft(person, { mode: "edit", bill });
  const { draft, change, touched } = state;
  const { net, paid, stillOwe } = billMath(bill);
  const title = titleOf(book, bill);
  useEffect(() => {
    onUnsaved(touched);
    return () => onUnsaved(false);
  }, [touched]); // eslint-disable-line react-hooks/exhaustive-deps -- only when it changes
  const submit = async () => {
    const read = state.read();
    if ("problem" in read) return state.setProblem(read.problem);
    if (await act("save-bill", { bill: read.bill, save: state.saveId })) state.forget();
  };
  const part = net > 0 && paid > 0 && stillOwe > 0;
  return (
    <form
      className="details-form"
      aria-label={`Details of ${title}`}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      {state.kept && <p className="note">This is what you typed before. It was not saved yet.</p>}
      <div className="details-columns">
        <section aria-label="Payments">
          <h2>Payments</h2>
          {part && (
            <p>
              {Math.round((paid / net) * 100)}% is paid now. {moneyCents(stillOwe)} to pay when done.
            </p>
          )}
          {net !== bill.cents && <p>The bill was {moneyCents(bill.cents)} before returns.</p>}
          {draft.plan !== "rows" && (
            <Plan state={state}>
              {draft.plan !== "later" && (
                <div className="fields">
                  <TextDate value={draft.first.date} onChange={(date) => change({ first: { ...draft.first, date } })} />
                  <PaidWith row={draft.first} onChange={(more) => change({ first: { ...draft.first, ...more } })} />
                </div>
              )}
            </Plan>
          )}
          {draft.plan === "rows" && <Rows kind="Payment" rows={draft.payments} onChange={(payments) => change({ payments })} />}
          <Rows kind="Return" rows={draft.refunds} onChange={(refunds) => change({ refunds })} />
          <div className="button-row">
            {draft.plan === "rows" && (
              <button type="button" className="button" onClick={() => change({ payments: [...draft.payments, draft.payments.length === bill.payments.length && stillOwe > 0 ? restOf(book, bill) : newRow(book, today())] })}>
                <Plus aria-hidden size={18} />
                Add a payment
              </button>
            )}
            {net > 0 && draft.refunds.length === bill.refunds.length && (
              <button type="button" className="button" onClick={() => change({ refunds: [...draft.refunds, returnOf(book, bill)] })}>
                <RotateCcw aria-hidden size={18} />
                Return or refund
              </button>
            )}
          </div>
        </section>
        <section aria-label="Receipts">
          <h2>Receipts</h2>
          {bill.receipts.length > 0 && (
            <ul className="thumbs">
              {bill.receipts.map((receipt, i) => (
                <li key={receipt.id}>
                  <ReceiptButton receipt={receipt} label={`Open ${receipt.name}`} onClick={() => onReceipt(i)} />
                </li>
              ))}
            </ul>
          )}
          <PickFiles onPick={(files) => addFiles(bill.id, files)} />
          <h2>This bill</h2>
          <div className="button-row">
            <button type="button" className="button" onClick={onCopy}>
              <Copy aria-hidden size={18} />
              Duplicate
            </button>
            <button type="button" className="button" disabled={busy} onClick={() => void remove({ kind: "bill", id: bill.id, words: `${title} deleted.` })}>
              <Trash2 aria-hidden size={18} />
              Delete
            </button>
          </div>
        </section>
      </div>
      {state.tooMuch > 0 && (
        <p className="note warn" role="status">
          <strong>Check the payments.</strong> They come to {money(state.tooMuch)} more than the bill.
        </p>
      )}
      {state.problem && (
        <p className="field-error" role="alert">
          {state.problem}
        </p>
      )}
      {touched && (
        <div className="button-row">
          <button type="submit" className="button button-main" disabled={busy}>
            {busy ? "Saving\u2026" : "Save changes"}
          </button>
          <button
            type="button"
            className="button"
            onClick={() => {
              state.forget();
              onClose();
            }}
          >
            Cancel
          </button>
        </div>
      )}
    </form>
  );
}

function TextDate({ value, onChange }: { value: string; onChange: (date: string) => void }) {
  const id = useId();
  return (
    <div className="field">
      <div className="field-top">
        <label htmlFor={id}>Date paid</label>
      </div>
      <div className="field-box">
        <input id={id} type="date" value={value} onChange={(event) => onChange(event.target.value)} />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- the empty row

function Entry({ person, start, list, focus, onSent }: { person: string; start: FormStart; list: string; focus: boolean; onSent: () => void }) {
  const { book, sendBill } = useBook();
  const state = useBillDraft(person, start);
  const { draft, change, files } = state;
  const [isOpen, setIsOpen] = useState(false);
  const row = useRef<HTMLTableRowElement>(null);
  const drop = useDrop((more) => state.setFiles([...files, ...more]));
  const toStart = () => row.current?.querySelector<HTMLInputElement>(".col-vendorName input")?.focus();
  useEffect(() => {
    if (focus) toStart();
  }, [focus]);

  const submit = () => {
    const read = state.read();
    if ("problem" in read) return state.setProblem(read.problem);
    void sendBill({ draft, files, save: state.saveId, problem: "" });
    // Most people pay the next one the same way, so that stays.
    state.restart({ ...newDraft(book, today()), first: { ...draft.first, id: newId(), date: today(), detail: draft.first.method === "Card" ? draft.first.detail : "" } });
    setIsOpen(false);
    onSent();
    toStart();
  };

  const clear = () => state.restart(newDraft(book, today()));
  const total = toCents(draft.total);
  const paid = total === null ? null : paidNow(draft, total);
  const values: Record<Column, string> = {
    date: draft.date, vendorName: draft.vendorName, description: draft.description, category: draft.category, total: draft.total, status: draft.status, note: draft.note,
    paid: draft.plan === "part" ? draft.paidNow : draft.plan === "full" ? draft.total : paid === null ? "" : centsText(paid),
    method: draft.first.method, draw: draft.first.draw,
  };
  const set = (column: Column, value: string) => {
    if (column === "vendorName") state.setVendor(value);
    else if (column === "paid") change({ plan: "part", paidNow: value });
    else if (column === "method") change({ first: { ...draft.first, method: value as Method, detail: "" } });
    else if (column === "draw") change({ first: { ...draft.first, draw: value } });
    else if (column === "status") change({ status: value as JobStatus });
    else change({ [column]: value });
  };
  const input = (column: Column) => (
    <CellInput
      column={column}
      value={values[column]}
      list={list}
      aria-label={`New bill: ${labelOf(column)}`}
      placeholder={column === "vendorName" ? "Add a bill" : undefined}
      onChange={(value) => set(column, value)}
      onFocus={isMoney(column) ? (event) => event.target.select() : undefined}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          submit();
        }
        if (event.key === "Escape" && state.touched) clear();
      }}
    />
  );
  const owed = total !== null && paid !== null && (total > 0 || draft.total !== "") ? total - paid : null;

  return (
    <>
      <tr ref={row} className={drop.over ? "entry is-over" : "entry"} {...drop.props}>
        <td className="col-open">
          <button type="button" className="row-arrow" aria-expanded={isOpen} aria-label="Details of the new bill" onClick={() => setIsOpen(!isOpen)}>
            {isOpen ? <ChevronDown aria-hidden size={18} /> : <ChevronRight aria-hidden size={18} />}
          </button>
        </td>
        <td className="col-receipt">
          <Paperclips label="New bill: add receipts" count={files.length} onFiles={(more) => state.setFiles([...files, ...more])} />
        </td>
        {columns.map(({ id }) => (
          <td key={id} className={isMoney(id) ? `col-${id} is-money` : `col-${id}`}>
            {id === "owe" ? <span className="cell">{owed === null ? "" : owed > 0 ? <strong>{moneyCents(owed)}</strong> : "Paid"}</span> : input(id)}
          </td>
        ))}
      </tr>
      {(isOpen || files.length > 0 || state.problem || state.kept || state.tooMuch > 0 || state.touched) && (
        <Wide className="entry-notes">
          {isOpen && (
            <Plan state={state}>
              {draft.plan !== "later" && <PaidWith only="detail" row={draft.first} onChange={(more) => change({ first: { ...draft.first, ...more } })} />}
            </Plan>
          )}
          <SameVendor value={draft.vendorName} onPick={state.setVendor} />
          <PickedFiles files={files} onChange={state.setFiles} />
          {state.tooMuch > 0 && (
            <p className="note warn" role="status">
              <strong>Check the payments.</strong> They come to {money(state.tooMuch)} more than the bill.
            </p>
          )}
          {state.problem && (
            <p className="field-error" role="alert">
              {state.problem}
            </p>
          )}
          {state.touched && (
            <div className="button-row">
              <button type="button" className="button button-main" onClick={submit}>
                Save bill
              </button>
              <button type="button" className="button" onClick={clear}>
                Clear
              </button>
              <AddSub state={state} />
              <span className="help">{state.kept ? "This is what you typed before. It was not saved yet." : "Enter saves the bill too."}</span>
            </div>
          )}
        </Wide>
      )}
    </>
  );
}

// ---------------------------------------------------------------- the table

export function BillTable({ person, shown, filter, totals, left, entry, onEntry, onReceipts }: {
  person: string;
  shown: Bill[];
  filter: Filter;
  totals: Totals;
  left: number | null;
  /** What the empty row starts with. The key changes when it starts over with something else. */
  entry: { key: number; start: FormStart };
  onEntry: (start: FormStart) => void;
  onReceipts: (bill: string, at?: number) => void;
}) {
  const { book, changeBill, setProblem } = useBook();
  const list = useId();
  const [editing, setEditing] = useState<{ bill: string; column: Column } | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [unsaved, setUnsaved] = useState(false);
  const [saving, setSaving] = useState<Record<string, Saving>>({});

  /** Shows what was typed right away, and sends it. Answers with what is wrong with it, or nothing. */
  const save = (bill: Bill, column: Column, typed: string): string => {
    const fresh = newRow(book, today());
    const changed = withCell(draftOf(book, bill, today()), column, typed, fresh);
    const read = "problem" in changed ? changed : readDraft(changed);
    if ("problem" in read) {
      setProblem(read.problem);
      return read.problem;
    }
    const id = cellId(bill.id, column);
    setSaving((all) => ({ ...all, [id]: { typed, failed: false } }));
    void changeBill(bill.id, (draft) => withCell(draft, column, typed, fresh)).then((saved) =>
      setSaving((all) => {
        // Something newer was typed in this cell in the meantime.
        if (all[id]?.typed !== typed) return all;
        if (!saved) return { ...all, [id]: { typed, failed: true } };
        return Object.fromEntries(Object.entries(all).filter(([cell]) => cell !== id));
      }),
    );
    return "";
  };

  // Columns of money are as wide as the longest amount in them.
  const longest = Math.max(10, moneyCents(totals.totalBills).length, ...shown.map((bill) => moneyCents(bill.cents).length));
  const filtered = isFiltered(filter);
  return (
    <div className="sheet" style={{ "--digits": longest } as CSSProperties} role="region" aria-label="Table of bills" tabIndex={-1}>
      <VendorList id={list} />
      <table>
        <colgroup>
          <col className="w-open" />
          <col className="w-receipt" />
          {columns.map(({ id }) => (
            <col key={id} className={isMoney(id) ? "w-money" : `w-${id}`} />
          ))}
        </colgroup>
        <thead>
          <tr>
            <th scope="col" className="col-open">
              <span className="visually-hidden">Details</span>
            </th>
            <th scope="col" className="col-receipt">
              Receipt
            </th>
            {columns.map(({ id, label }) => (
              <th key={id} scope="col" className={isMoney(id) ? `col-${id} is-money` : `col-${id}`}>
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="bills">
          <Entry key={entry.key} person={person} start={entry.start} list={list} focus={entry.key > 0} onSent={() => setOpen(null)} />
          {shown.map((bill) => (
            <Fragment key={bill.id}>
              <BillRow
                bill={bill}
                list={list}
                editing={editing?.bill === bill.id ? editing.column : null}
                isOpen={open === bill.id}
                locked={open === bill.id && unsaved}
                saving={saving}
                onEdit={(column) => setEditing(column && { bill: bill.id, column })}
                onSave={(column, typed) => save(bill, column, typed)}
                onOpen={(yes) => setOpen(yes ? bill.id : null)}
                onReceipts={() => onReceipts(bill.id)}
              />
              {open === bill.id && (
                <Wide className="bill-details">
                  <BillDetails
                    key={bill.revision}
                    bill={bill}
                    person={person}
                    onUnsaved={setUnsaved}
                    onClose={() => setOpen(null)}
                    onCopy={() => onEntry({ mode: "copy", bill })}
                    onReceipt={(at) => onReceipts(bill.id, at)}
                  />
                </Wide>
              )}
            </Fragment>
          ))}
          {shown.length === 0 && (
            <Wide>
              <p className="sheet-empty">{book.bills.length === 0 ? "No bills yet. Type the first one in the row above." : "No bill matches. Change the search or the filters."}</p>
            </Wide>
          )}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={6}>
              <span className="foot-words">
                <strong>Totals</strong> {filtered ? `Filter is on: ${shown.length} of ${plural(book.bills.length, "bill")}${picksPayments(filter) ? ". Paid counts only payments that fit it" : ""}` : plural(book.bills.length, "bill")}
              </span>
            </td>
            {([["Total bills", totals.totalBills], ["Paid", totals.paid], ["Still owe", totals.stillOwe]] as const).map(([label, cents]) => (
              <td key={label} className="is-money">
                <span className="foot-label">{label}</span>
                <strong>{moneyCents(cents)}</strong>
              </td>
            ))}
            <td colSpan={4}>
              <span className="foot-label">{filtered ? "Left in budget, all bills" : "Left in budget"}</span>
              <strong className={left !== null && left < 0 ? "is-loss" : undefined}>{left === null ? "\u2013" : moneyCents(left)}</strong>
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
