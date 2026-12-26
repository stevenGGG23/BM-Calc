"use client";

import { Camera, Paperclip, Plus, Trash2, X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { newRow, type PaymentRow, type PayPlan } from "@/lib/bill-draft";
import { money, toCents } from "@/lib/cents";
import { findVendor, jobStatuses, similarVendors, splitDeposit, type JobStatus } from "@/lib/expenses";
import { RECEIPT_TYPES } from "@/lib/receipt-files";
import { SelectField } from "../fields";
import { TextField } from "../form";
import { today, useBook } from "./book";
import { MoneyField, PaidWith } from "./parts";
import { useBillDraft, type DraftState, type FormStart } from "./use-draft";

// ---------------------------------------------------------------- the store or sub

export function VendorList({ id }: { id: string }) {
  const { book } = useBook();
  return (
    <datalist id={id}>
      {book.vendors.map(({ id: vendor, name, sub, trade }) => (
        <option key={vendor} value={name}>
          {sub ? `Sub${trade ? `, ${trade}` : ""}` : undefined}
        </option>
      ))}
    </datalist>
  );
}

/** "HD" may be Home Depot, and a slip of one letter is probably not a new store. */
export function SameVendor({ value, onPick }: { value: string; onPick: (name: string) => void }) {
  const { book } = useBook();
  const similar = findVendor(book.vendors, value) ? [] : similarVendors(book.vendors, value).slice(0, 2);
  if (similar.length === 0) return null;
  return (
    <div className="did-you-mean" role="status">
      <span>Is this the same as</span>
      {similar.map(({ id, name }) => (
        <button key={id} type="button" className="button" onClick={() => onPick(name)}>
          {name}?
        </button>
      ))}
    </div>
  );
}

/** Puts a new sub in the list while adding the bill. A store does not need it. */
export function AddSub({ state: { draft, change } }: { state: DraftState }) {
  const { book } = useBook();
  if (!draft.vendorName.trim() || findVendor(book.vendors, draft.vendorName)?.sub) return null;
  return (
    <label className="check">
      <input type="checkbox" checked={draft.asSub === true} onChange={(event) => change({ asSub: event.target.checked })} />
      <span>Add to our list of subs</span>
    </label>
  );
}

function VendorField({ value, onChange }: { value: string; onChange: (name: string) => void }) {
  const { book } = useBook();
  const list = useId();
  const known = findVendor(book.vendors, value);
  return (
    <>
      <TextField
        label="Store or sub"
        list={list}
        maxLength={120}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        help={known && known.name.toLowerCase() !== value.trim().toLowerCase() ? `Saved as ${known.name}` : undefined}
      />
      <VendorList id={list} />
      <SameVendor value={value} onPick={onChange} />
    </>
  );
}

// ---------------------------------------------------------------- picking files

export function PickFiles({ onPick }: { onPick: (files: File[]) => void }) {
  const input = (label: string, camera: boolean) => (
    <label className={camera ? "button pick-file only-touch" : "button pick-file"}>
      {camera ? <Camera aria-hidden size={18} /> : <Paperclip aria-hidden size={18} />}
      {label}
      <input
        type="file"
        className="visually-hidden"
        accept={camera ? "image/*" : RECEIPT_TYPES}
        capture={camera ? "environment" : undefined}
        multiple={!camera}
        onChange={(event) => {
          onPick([...(event.target.files ?? [])]);
          // Without this, picking the same file again would do nothing.
          event.target.value = "";
        }}
      />
    </label>
  );
  return (
    <div className="button-row">
      {input("Take photo", true)}
      {input("Choose files", false)}
    </div>
  );
}

/** Files that go up as soon as the bill is saved. */
export function PickedFiles({ files, onChange }: { files: File[]; onChange: (files: File[]) => void }) {
  if (files.length === 0) return null;
  return (
    <ul className="picked">
      {files.map((file, i) => (
        <li key={i}>
          <span>{file.name}</span>
          <button type="button" className="icon-button" aria-label={`Do not add ${file.name}`} onClick={() => onChange(files.filter((_, other) => other !== i))}>
            <X aria-hidden size={20} />
          </button>
        </li>
      ))}
    </ul>
  );
}

// ---------------------------------------------------------------- payments and returns that are already on the bill

export function Rows({ rows, kind, only, onChange }: { rows: PaymentRow[]; kind: "Payment" | "Return"; only?: boolean; onChange: (rows: PaymentRow[]) => void }) {
  return rows.map((row, i) => {
    const change = (more: Partial<PaymentRow>) => onChange(rows.map((each) => (each.id === row.id ? { ...each, ...more } : each)));
    return (
      <fieldset key={row.id} className="pay-row">
        <legend>
          {kind} {!only && i + 1}
        </legend>
        <div className="fields">
          <TextField label="Date" type="date" value={row.date} onChange={(event) => change({ date: event.target.value })} />
          <MoneyField label="Amount" value={row.amount} onChange={(event) => change({ amount: event.target.value })} />
          <PaidWith row={row} onChange={change} back={kind === "Return"} />
          <TextField label="Note (optional)" maxLength={500} value={row.note} onChange={(event) => change({ note: event.target.value })} />
        </div>
        {kind === "Return" && (
          <label className="check">
            <input type="checkbox" checked={row.received} onChange={(event) => change({ received: event.target.checked })} />
            <span>The money is back</span>
          </label>
        )}
        {!only && (
          <button type="button" className="button" onClick={() => onChange(rows.filter(({ id }) => id !== row.id))}>
            <Trash2 aria-hidden size={18} />
            Remove this {kind.toLowerCase()}
          </button>
        )}
      </fieldset>
    );
  });
}

// ---------------------------------------------------------------- how a bill without a payment gets paid

const plans: [PayPlan, string][] = [
  ["full", "Paid in full"],
  ["later", "Not paid yet"],
  ["part", "Part of it"],
  ["percent", "Percent now, rest when done"],
];

export function Plan({ state: { draft, change, id }, children }: { state: DraftState; children?: ReactNode }) {
  const total = toCents(draft.total);
  const percent = /^\d{1,2}$/.test(draft.percent.trim()) ? Number(draft.percent) : null;
  const split = total && percent ? splitDeposit(total, percent) : null;
  return (
    <fieldset className="plan">
      <legend>How is it paid?</legend>
      <div className="plan-choices">
        {plans.map(([plan, label]) => (
          <label key={plan} className="check">
            <input type="radio" name={`${id}-plan`} checked={draft.plan === plan} onChange={() => change({ plan })} />
            <span>{label}</span>
          </label>
        ))}
      </div>
      {draft.plan === "part" && <MoneyField label="Paid now" value={draft.paidNow} onChange={(event) => change({ paidNow: event.target.value })} />}
      {draft.plan === "percent" && (
        <>
          <TextField label="Percent to pay now" inputMode="numeric" maxLength={2} value={draft.percent} onChange={(event) => change({ percent: event.target.value })} />
          <p role="status">{split && `${money(split.now)} now and ${money(split.later)} when done`}</p>
        </>
      )}
      {children}
    </fieldset>
  );
}

// ---------------------------------------------------------------- the form of a phone: the whole screen, one column

/** Follows the part of the screen that the keyboard leaves free, so the button at the bottom is always above it. */
function useFreeScreen() {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = box.current;
    const seen = window.visualViewport;
    const fit = () => {
      if (!dialog || !seen) return;
      dialog.style.setProperty("--free-height", `${seen.height}px`);
      dialog.style.setProperty("--free-top", `${seen.offsetTop}px`);
    };
    dialog?.showModal();
    fit();
    seen?.addEventListener("resize", fit);
    seen?.addEventListener("scroll", fit);
    return () => {
      seen?.removeEventListener("resize", fit);
      seen?.removeEventListener("scroll", fit);
      dialog?.close();
    };
  }, []);
  return box;
}

/** Adding a bill, changing one, recording a payment and recording a return are all this one form, opened in different ways. */
export function BillForm({ person, start, onClose, onSaved }: { person: string; start: FormStart; onClose: () => void; onSaved: (words: string) => void }) {
  const { book, act, busy, problem: refused, addFiles } = useBook();
  const state = useBillDraft(person, start);
  const { draft, change, files, id } = state;
  const { mode, bill } = start;
  const quick = mode === "pay" || mode === "return";
  const box = useFreeScreen();
  const title = useId();

  const submit = async () => {
    const read = state.read();
    if ("problem" in read) return state.setProblem(read.problem);
    if (!(await act("save-bill", { bill: read.bill, save: state.saveId, asSub: draft.asSub }))) return;
    state.forget();
    if (files.length > 0) addFiles(draft.id, files);
    onSaved(mode === "pay" ? "Payment saved." : mode === "return" ? "Return saved." : "Bill saved.");
  };
  const close = () => {
    state.forget();
    onClose();
  };

  const name = bill && (book.vendors.find(({ id: vendor }) => vendor === bill.vendor)?.name ?? (bill.description || "this bill"));
  const titles = { new: "Add a bill", copy: "Add a bill", edit: "Change this bill", pay: `Record a payment to ${name}`, return: `Return or refund from ${name}` };
  const problem = state.problem || refused;
  return (
    <dialog
      ref={box}
      className="bill-screen"
      aria-labelledby={title}
      onCancel={(event) => {
        // Closing takes the window away by itself.
        event.preventDefault();
        close();
      }}
    >
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <div className="bill-screen-top">
          <h2 id={title}>{titles[mode]}</h2>
          <button type="button" className="icon-button" aria-label="Close" onClick={close}>
            <X aria-hidden size={22} />
          </button>
        </div>
        <div className="bill-screen-body">
          {state.kept && (
            <div className="note save-note">
              <p>This is what you typed before. It was not saved yet.</p>
              <button type="button" className="button" onClick={() => state.restart()}>
                Start again
              </button>
            </div>
          )}
          {!quick && (
            <>
              <div className="picked">
                <PickFiles onPick={(more) => state.setFiles([...files, ...more])} />
                {mode === "edit" && bill!.receipts.length > 0 && <p className="help">{bill!.receipts.length} on this bill already.</p>}
                <PickedFiles files={files} onChange={state.setFiles} />
              </div>
              <VendorField value={draft.vendorName} onChange={state.setVendor} />
              <AddSub state={state} />
              <MoneyField label="Total bill" value={draft.total} onChange={(event) => change({ total: event.target.value })} />
              <TextField label="Date" type="date" value={draft.date} onChange={(event) => change({ date: event.target.value })} />
              <TextField label="Description" maxLength={500} value={draft.description} onChange={(event) => change({ description: event.target.value })} />
            </>
          )}
          {draft.plan !== "rows" && <Plan state={state} />}
          {draft.plan === "rows" && mode !== "return" && (
            <>
              <Rows kind="Payment" only={mode === "pay"} rows={mode === "pay" ? draft.payments.slice(-1) : draft.payments} onChange={(rows) => change({ payments: mode === "pay" ? [...draft.payments.slice(0, -1), ...rows] : rows })} />
              {mode === "edit" && (
                <button type="button" className="button" onClick={() => change({ payments: [...draft.payments, newRow(book, today())] })}>
                  <Plus aria-hidden size={18} />
                  Add a payment
                </button>
              )}
            </>
          )}
          {draft.plan === "rows" && mode !== "pay" && (
            <Rows kind="Return" only={mode === "return"} rows={mode === "return" ? draft.refunds.slice(-1) : draft.refunds} onChange={(rows) => change({ refunds: mode === "return" ? [...draft.refunds.slice(0, -1), ...rows] : rows })} />
          )}
          {!quick && (
            <details className="more-details">
              <summary>More details</summary>
              {draft.plan !== "rows" && draft.plan !== "later" && <PaidWith row={draft.first} onChange={(more) => change({ first: { ...draft.first, ...more } })} />}
              <SelectField
                id={`${id}-category`}
                label="Category"
                value={draft.category}
                onChange={(category) => change({ category })}
                options={[{ value: "", label: "No category" }, ...book.categories.map(({ id: value, name: label }) => ({ value, label }))]}
              />
              <SelectField<JobStatus>
                id={`${id}-status`}
                label="Job status"
                value={draft.status}
                onChange={(status) => change({ status })}
                options={jobStatuses.map((status) => ({ value: status, label: status }))}
              />
              <TextField label="Note (optional)" maxLength={2000} value={draft.note} onChange={(event) => change({ note: event.target.value })} />
            </details>
          )}
        </div>
        <div className="bill-screen-save">
          {state.tooMuch > 0 && (
            <p className="note warn" role="status">
              <strong>Check the payments.</strong> They come to {money(state.tooMuch)} more than the bill.
            </p>
          )}
          {problem && (
            <p className="field-error" role="alert">
              {problem}
            </p>
          )}
          <button type="submit" className="button button-main" disabled={busy}>
            {busy ? "Saving\u2026" : mode === "pay" ? "Save payment" : mode === "return" ? "Save return" : "Save bill"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
