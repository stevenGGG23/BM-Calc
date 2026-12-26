"use client";

import { useEffect, useState } from "react";
import { copyOf, draftOf, newDraft, newRow, readDraft, typedTooMuch, type BillDraft, type PaymentRow } from "@/lib/bill-draft";
import { centsText } from "@/lib/cents";
import { billMath, findVendor, type Bill, type Book } from "@/lib/expenses";
import { newId } from "@/lib/house";
import { today, useBook } from "./book";

export interface FormStart {
  mode: "new" | "edit" | "copy" | "pay" | "return";
  bill?: Bill;
  /** What was typed before and could not be saved. */
  draft?: BillDraft;
  files?: File[];
}

// What was typed stays on the device until it is saved.

function readKept(key: string, start: BillDraft): BillDraft | null {
  try {
    const kept = JSON.parse(localStorage.getItem(key) ?? "null") as BillDraft | null;
    return kept && kept.revision === start.revision && typeof kept.total === "string" && Array.isArray(kept.payments) && kept.first ? { ...start, ...kept } : null;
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

/** A payment of whatever is still owed. */
export const restOf = (book: Book, bill: Bill): PaymentRow => ({ ...newRow(book, today()), amount: centsText(billMath(bill).stillOwe) });

/** All of it back, the way it was paid. */
export function returnOf(book: Book, bill: Bill): PaymentRow {
  const last = bill.payments.at(-1);
  return { ...newRow(book, today()), ...(last && { method: last.method, detail: last.method === "Check" ? "" : last.detail, draw: last.draw ? String(last.draw) : "" }), amount: centsText(billMath(bill).net) };
}

function freshDraft(book: Book, { mode, bill, draft: given }: FormStart): BillDraft {
  if (given) return given;
  if (mode === "new" || !bill) return newDraft(book, today());
  if (mode === "copy") return copyOf(book, bill, today());
  const draft = draftOf(book, bill, today());
  if (mode === "pay") draft.payments.push(restOf(book, bill));
  if (mode === "return") draft.refunds.push(returnOf(book, bill));
  // Nothing was paid yet, so it can still be paid in full, in part, or by percent.
  if (mode === "edit" && bill.payments.length === 0 && bill.refunds.length === 0 && bill.cents > 0) draft.plan = "later";
  return draft;
}

/** A bill while someone types it, wherever on the page that is. */
export function useBillDraft(person: string, start: FormStart) {
  const { book, setProblem: clearRefused } = useBook();
  const { mode, bill } = start;
  const key = `bill-draft:${person}:${book.house}:${mode}:${bill?.id ?? ""}`;
  const [begin] = useState((): { draft: BillDraft; kept: boolean } => {
    const fresh = freshDraft(book, start);
    const kept = start.draft ? null : readKept(key, fresh);
    return { draft: kept ?? fresh, kept: kept !== null };
  });
  const [draft, setDraft] = useState(begin.draft);
  const [kept, setKept] = useState(begin.kept);
  const [touched, setTouched] = useState(begin.kept || start.draft !== undefined || mode === "copy");
  const [problem, setProblem] = useState("");
  const [files, setFiles] = useState<File[]>(start.files ?? []);
  /** The same id on every try, so a save whose answer got lost is not done twice. A change makes it a new save. */
  const [saveId, setSaveId] = useState(newId);
  useEffect(() => {
    if (touched) keep(key, draft);
  }, [touched, draft, key]);
  useEffect(() => clearRefused(""), []); // eslint-disable-line react-hooks/exhaustive-deps -- once, so an old message is not shown here

  const change = (more: Partial<BillDraft>) => {
    setDraft((now) => ({ ...now, ...more }));
    setTouched(true);
    setProblem("");
    setSaveId(newId());
  };
  return {
    draft, change, kept, touched, problem, setProblem, files, setFiles, saveId, id: key,
    tooMuch: typedTooMuch(draft),
    read: () => readDraft(draft),
    /** Forgets what the device kept: it was saved, or it is not wanted any more. */
    forget: () => keep(key, null),
    restart: (next: BillDraft = freshDraft(book, { mode, bill })) => {
      keep(key, null);
      setDraft(next);
      setTouched(false);
      setKept(false);
      setProblem("");
      setFiles([]);
      setSaveId(newId());
    },
    setVendor: (vendorName: string) => {
      // A store or sub usually does the same kind of work, so its last category is filled in.
      const vendor = findVendor(book.vendors, vendorName);
      const last = vendor && !draft.category ? book.bills.findLast((each) => each.vendor === vendor.id && each.category)?.category : null;
      change({ vendorName, ...(last && { category: last }) });
    },
  };
}
export type DraftState = ReturnType<typeof useBillDraft>;
