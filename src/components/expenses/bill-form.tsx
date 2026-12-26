"use client";

import { Camera, Paperclip, Plus, Trash2, X } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { copyOf, draftOf, newDraft, newRow, readDraft, typedTooMuch, type BillDraft, type PaymentRow, type PayPlan } from "@/lib/bill-draft";
import { centsText, money, toCents } from "@/lib/cents";
import { billMath, findVendor, jobStatuses, similarVendors, splitDeposit, type Bill, type JobStatus } from "@/lib/expenses";
import { dayText } from "@/lib/format";
import { newId } from "@/lib/house";
import { RECEIPT_TYPES } from "@/lib/receipt-files";
import { SelectField } from "../fields";
import { Panel, TextField } from "../form";
import { useBook } from "./book";
import { MoneyField, PaidWith } from "./parts";

export const today = () => dayText(new Date());

// ---------------------------------------------------------------- what was typed stays on the device until it is saved

function readKept(key: string, revision: number): BillDraft | null {
  try {
    const kept = JSON.parse(localStorage.getItem(key) ?? "null") as BillDraft | null;
    return kept && kept.revision === revision && typeof kept.total === "string" && Array.isArray(kept.payments) && kept.first ? kept : null;
  } catch {
    return null;
  }
}
function keep(key: string, draft: BillDraft | null) {
  try {
    if (draft) localStorage.setItem(key, JSON.stringify(draft));
    else localStorage.removeItem(key);
  } catch {
    // This browser does not keep data. The form still holds it while it is open.
  }
}

// ---------------------------------------------------------------- the store or sub

function VendorField({ value, onChange }: { value: string; onChange: (name: string) => void }) {
  const { book } = useBook();
  const list = useId();
  const known = findVendor(book.vendors, value);
  const similar = known ? [] : similarVendors(book.vendors, value).slice(0, 2);
  return (
    <div>
      <TextField
        label="Store or sub"
        list={list}
        maxLength={120}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        help={known && known.name.toLowerCase() !== value.trim().toLowerCase() ? `Saved as ${known.name}` : undefined}
      />
      <datalist id={list}>
        {book.vendors.map(({ id, name }) => (
          <option key={id} value={name} />
        ))}
      </datalist>
      {similar.length > 0 && (
        <div className="did-you-mean" role="status">
          <span>Is this the same as</span>
          {similar.map(({ id, name }) => (
            <button key={id} type="button" className="button" onClick={() => onChange(name)}>
              {name}?
            </button>
          ))}
        </div>
      )}
    </div>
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
      {input("Take a photo", true)}
      {input("Choose files", false)}
    </div>
  );
}

// ---------------------------------------------------------------- payments and returns that are already on the bill

function Rows({ rows, kind, only, onChange }: { rows: PaymentRow[]; kind: "Payment" | "Return"; only?: boolean; onChange: (rows: PaymentRow[]) => void }) {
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

const plans: [PayPlan, string][] = [
  ["full", "Paid in full"],
  ["percent", "Percent now, rest when done"],
  ["later", "Not paid yet"],
];

export interface FormStart {
  mode: "new" | "edit" | "copy" | "pay" | "return";
  bill?: Bill;
}

/** Adding a bill, changing one, recording a payment and recording a return are all this one form, opened in different ways. */
export function BillForm({ person, start: { mode, bill }, onClose, onSaved }: { person: string; start: FormStart; onClose: () => void; onSaved: (words: string) => void }) {
  const { book, act, busy, problem: refused, clearProblem, addFiles } = useBook();
  const key = `bill-draft:${person}:${book.house}:${mode}:${bill?.id ?? ""}`;
  const quick = mode === "pay" || mode === "return";
  const fresh = (): BillDraft => {
    if (mode === "new" || !bill) return newDraft(book, today());
    if (mode === "copy") return copyOf(book, bill, today());
    const draft = draftOf(book, bill, today());
    const { stillOwe, net } = billMath(bill);
    const last = draft.payments.at(-1);
    if (mode === "pay") draft.payments.push({ ...newRow(book, today()), amount: centsText(stillOwe) });
    if (mode === "return")
      draft.refunds.push({ ...newRow(book, today()), ...(last && { method: last.method, detail: last.method === "Check" ? "" : last.detail, draw: last.draw }), amount: centsText(net) });
    return draft;
  };
  const [begin] = useState((): { draft: BillDraft; kept: boolean } => {
    const start = fresh();
    const kept = readKept(key, start.revision);
    return { draft: kept ?? start, kept: kept !== null };
  });
  const [draft, setDraft] = useState(begin.draft);
  const [kept, setKept] = useState(begin.kept);
  const [touched, setTouched] = useState(begin.kept);
  const [problem, setProblem] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  /** The same id on every try, so a save whose answer got lost is not done twice. A change makes it a new save. */
  const [saveId, setSaveId] = useState(newId);

  const change = (more: Partial<BillDraft>) => {
    setDraft((now) => ({ ...now, ...more }));
    setTouched(true);
    setProblem("");
    setSaveId(newId());
  };
  useEffect(() => {
    if (touched) keep(key, draft);
  }, [touched, draft, key]);
  useEffect(() => clearProblem(), []); // eslint-disable-line react-hooks/exhaustive-deps -- once, so an old message is not shown here

  const close = () => {
    keep(key, null);
    onClose();
  };
  const submit = async () => {
    const read = readDraft(draft);
    if ("problem" in read) return setProblem(read.problem);
    if (!(await act("save-bill", { bill: read.bill, save: saveId }))) return;
    keep(key, null);
    if (files.length > 0) addFiles(draft.id, files);
    onSaved(mode === "pay" ? "Payment saved." : mode === "return" ? "Return saved." : "Bill saved.");
  };

  const setVendor = (vendorName: string) => {
    // A store or sub usually does the same kind of work, so its last category is filled in.
    const vendor = findVendor(book.vendors, vendorName);
    const last = vendor && !draft.category ? book.bills.findLast((each) => each.vendor === vendor.id && each.category)?.category : null;
    change({ vendorName, ...(last && { category: last }) });
  };

  const total = toCents(draft.total);
  const percent = /^\d{1,2}$/.test(draft.percent.trim()) ? Number(draft.percent) : null;
  const split = total && percent ? splitDeposit(total, percent) : null;
  const tooMuch = typedTooMuch(draft);
  const name = bill && (book.vendors.find(({ id }) => id === bill.vendor)?.name ?? (bill.description || "this bill"));
  const titles = { new: "Add a bill", copy: "Add a bill", edit: "Change this bill", pay: `Record a payment to ${name}`, return: `Return or refund from ${name}` };

  return (
    <Panel title={titles[mode]} onClose={close}>
      <form
        className="form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        {kept && (
          <div className="note save-note">
            <p>This is what you typed before. It was not saved yet.</p>
            <button
              type="button"
              className="button"
              onClick={() => {
                keep(key, null);
                setDraft(fresh());
                setTouched(false);
                setKept(false);
              }}
            >
              Start again
            </button>
          </div>
        )}

        {!quick && (
          <div className="fields">
            <VendorField value={draft.vendorName} onChange={setVendor} />
            <MoneyField label="Total bill" value={draft.total} onChange={(event) => change({ total: event.target.value })} />
            <TextField label="Date" type="date" value={draft.date} onChange={(event) => change({ date: event.target.value })} />
            <SelectField
              id={`${key}-category`}
              label="Category"
              value={draft.category}
              onChange={(category) => change({ category })}
              options={[{ value: "", label: "No category" }, ...book.categories.map(({ id, name: label }) => ({ value: id, label }))]}
            />
            <div className="span-all">
              <TextField label="Description" maxLength={500} value={draft.description} onChange={(event) => change({ description: event.target.value })} />
            </div>
          </div>
        )}

        {draft.plan !== "rows" && (
          <fieldset className="plan">
            <legend>How is it paid?</legend>
            <div className="plan-choices">
              {plans.map(([plan, label]) => (
                <label key={plan} className="check">
                  <input type="radio" name="plan" checked={draft.plan === plan} onChange={() => change({ plan })} />
                  <span>{label}</span>
                </label>
              ))}
            </div>
            {draft.plan === "percent" && (
              <>
                <TextField label="Percent to pay now" inputMode="numeric" maxLength={2} value={draft.percent} onChange={(event) => change({ percent: event.target.value })} />
                <p role="status">{split && `${money(split.now)} now and ${money(split.later)} when done`}</p>
              </>
            )}
            {draft.plan !== "later" && (
              <div className="fields">
                <PaidWith row={draft.first} onChange={(more) => change({ first: { ...draft.first, ...more } })} />
              </div>
            )}
          </fieldset>
        )}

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
          <>
            <div className="fields">
              <SelectField<JobStatus>
                id={`${key}-status`}
                label="Job status"
                value={draft.status}
                onChange={(status) => change({ status })}
                options={jobStatuses.map((status) => ({ value: status, label: status }))}
              />
              <TextField label="Note (optional)" maxLength={2000} value={draft.note} onChange={(event) => change({ note: event.target.value })} />
            </div>
            <div className="picked">
              <strong>Receipts</strong>
              {mode === "edit" && bill!.receipts.length > 0 && <p className="help">{bill!.receipts.length} on this bill already. Add more here.</p>}
              {files.length > 0 && (
                <ul>
                  {files.map((file, i) => (
                    <li key={i}>
                      <span>{file.name}</span>
                      <button type="button" className="icon-button" aria-label={`Do not add ${file.name}`} onClick={() => setFiles(files.filter((_, other) => other !== i))}>
                        <X aria-hidden size={20} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <PickFiles onPick={(more) => setFiles([...files, ...more])} />
            </div>
          </>
        )}

        {tooMuch > 0 && (
          <p className="note warn" role="status">
            <strong>Check the payments.</strong> They come to {money(tooMuch)} more than the bill.
          </p>
        )}
        {(problem || refused) && (
          <p className="field-error" role="alert">
            {problem || refused}
          </p>
        )}
        <button type="submit" className="button button-main" disabled={busy}>
          {busy ? "Saving\u2026" : mode === "pay" ? "Save payment" : mode === "return" ? "Save return" : "Save bill"}
        </button>
      </form>
    </Panel>
  );
}
