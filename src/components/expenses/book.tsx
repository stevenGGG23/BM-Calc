"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";
import { draftOf, readDraft, type BillDraft } from "@/lib/bill-draft";
import type { Book } from "@/lib/expenses";
import { dayText } from "@/lib/format";
import { newId } from "@/lib/house";
import { getReady, NotUsable, sendReceipt, type ReadyFile } from "@/lib/receipt-files";
import type { ExpenseAction } from "@/lib/server/expenses";
import { ask, DELETED, Refused } from "@/lib/storage";

export interface Upload {
  id: string;
  bill: string;
  file: File;
  /** Made once, so trying again does not shrink the photo again. */
  ready?: ReadyFile;
  problem: string;
  /** False for a file that would fail the same way again. */
  again: boolean;
}

/** A bill from the empty row, on its way to the site. The row is free for the next one right away. */
export interface Unsent {
  draft: BillDraft;
  files: File[];
  /** The same on every try, so a save whose answer got lost is not done twice. */
  save: string;
  problem: string;
}

export const today = () => dayText(new Date());

/** How long Undo stays on screen after something is deleted. */
const UNDO_MS = 8_000;

export interface Deleted {
  kind: "bill" | "receipt";
  id: string;
  words: string;
}

const words = (error: unknown) => (error instanceof TypeError ? "There is no connection. What you typed is still here. Try again in a moment." : (error as Error).message);

/** Everything on the page, and the ways to change it. Every change answers with the whole book, so the page always shows what is saved. */
export function useBookState(first: Book) {
  const [book, setBook] = useState(first);
  /** Someone deleted the house while its expenses were open here. */
  const [houseDeleted, setHouseDeleted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [deleted, setDeleted] = useState<Deleted | null>(null);
  const address = `/api/expenses/${first.house}`;
  const latest = useRef(first);
  /** One after the other, so each change starts from what the one before it left. */
  const line = useRef<Promise<unknown>>(Promise.resolve());
  const inLine = <T,>(job: () => Promise<T>): Promise<T> => {
    const mine = line.current.then(job, job);
    line.current = mine.catch(() => {});
    return mine;
  };
  const askNow = async (method: "GET" | "POST", body?: object) => {
    const next = await ask<Book>(address, method, body).catch((error) => {
      if (error instanceof Refused && error.status === DELETED) setHouseDeleted(true);
      throw error;
    });
    setHouseDeleted(false);
    latest.current = next;
    setBook(next);
  };
  const fetchBook = (method: "GET" | "POST", body?: object) => inLine(() => askNow(method, body));

  const refresh = () => fetchBook("GET").catch(() => {});
  const act = async (action: ExpenseAction, values: object = {}): Promise<boolean> => {
    setBusy(true);
    setProblem("");
    try {
      await fetchBook("POST", { action, ...values });
      return true;
    } catch (error) {
      setProblem(words(error));
      return false;
    } finally {
      setBusy(false);
    }
  };

  /** Changes one cell of a saved bill, on top of whatever was saved just before. */
  const changeBill = async (id: string, change: (draft: BillDraft) => BillDraft | { problem: string }): Promise<boolean> => {
    setProblem("");
    try {
      await inLine(async () => {
        const bill = latest.current.bills.find((each) => each.id === id);
        if (!bill) throw new Error("That bill is not in the list any more.");
        const changed = change(draftOf(latest.current, bill, today()));
        const read = "problem" in changed ? changed : readDraft(changed);
        if ("problem" in read) throw new Error(read.problem);
        await askNow("POST", { action: "save-bill", bill: read.bill, save: newId() });
      });
      return true;
    } catch (error) {
      setProblem(words(error));
      void refresh();
      return false;
    }
  };

  // ---------------------------------------------------------------- new bills on their way

  const [unsent, setUnsent] = useState<Unsent[]>([]);
  const dropUnsent = (id: string) => setUnsent((all) => all.filter(({ draft }) => draft.id !== id));
  const sendBill = async (item: Unsent) => {
    const read = readDraft(item.draft);
    if ("problem" in read) return;
    const mark = (problem: string) => setUnsent((all) => [...all.filter(({ draft }) => draft.id !== item.draft.id), { ...item, problem }]);
    mark("");
    try {
      await fetchBook("POST", { action: "save-bill", bill: read.bill, save: item.save, asSub: item.draft.asSub });
      dropUnsent(item.draft.id);
      if (item.files.length > 0) addFiles(item.draft.id, item.files);
    } catch (error) {
      mark(error instanceof TypeError ? "There is no connection." : (error as Error).message);
    }
  };

  // ---------------------------------------------------------------- receipts on their way

  const patch = (id: string, change: Partial<Upload>) => setUploads((all) => all.map((each) => (each.id === id ? { ...each, ...change } : each)));
  const send = async (list: Upload[]) => {
    // One at a time: shrinking photos takes memory, and phones have little.
    for (const upload of list) {
      patch(upload.id, { problem: "" });
      try {
        const ready = upload.ready ?? (await getReady(upload.file));
        patch(upload.id, { ready });
        await sendReceipt(upload.id, first.house, upload.bill, ready);
        await refresh();
        setUploads((all) => all.filter(({ id }) => id !== upload.id));
      } catch (error) {
        patch(upload.id, { problem: error instanceof NotUsable ? error.message : "It did not upload. Check your connection.", again: !(error instanceof NotUsable) });
      }
    }
  };
  const addFiles = (bill: string, files: File[]) => {
    const list = files.map((file): Upload => ({ id: newId(), bill, file, problem: "", again: true }));
    setUploads((all) => [...all, ...list]);
    void send(list);
  };
  const tryAgain = (list: Upload[]) => void send(list.filter(({ again }) => again));
  const forget = (id: string) => setUploads((all) => all.filter((each) => each.id !== id));

  // ---------------------------------------------------------------- deleting, with a moment to change your mind

  /** Undo is over, so the files go for good. If this never arrives, the daily cleanup does it. */
  const purge = ({ id }: Deleted) => void ask(address, "POST", { action: "purge", id }).catch(() => {});
  const remove = async (item: Deleted) => {
    if (!(await act("delete", { kind: item.kind, id: item.id }))) return;
    if (deleted) purge(deleted);
    setDeleted(item);
  };
  const undo = async () => {
    if (!deleted) return;
    const item = deleted;
    // Off the screen first, so the end of the undo time cannot get in between.
    setDeleted(null);
    if (!(await act("undelete", { kind: item.kind, id: item.id }))) setDeleted(item);
  };
  useEffect(() => {
    if (!deleted) return;
    const timer = setTimeout(() => {
      setDeleted(null);
      void ask(address, "POST", { action: "purge", id: deleted.id }).catch(() => {});
    }, UNDO_MS);
    return () => clearTimeout(timer);
  }, [deleted, address]);

  // A partner may have changed something while this page was in the background.
  const latestRefresh = useRef(refresh);
  useEffect(() => {
    latestRefresh.current = refresh;
  });
  useEffect(() => {
    const look = () => document.visibilityState === "visible" && void latestRefresh.current();
    document.addEventListener("visibilitychange", look);
    window.addEventListener("online", look);
    return () => {
      document.removeEventListener("visibilitychange", look);
      window.removeEventListener("online", look);
    };
  }, []);

  // Bills and files that are still on their way are only on this page.
  const pending = uploads.length > 0 || unsent.length > 0;
  useEffect(() => {
    if (!pending) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [pending]);

  return { book, houseDeleted, refresh, busy, problem, setProblem, act, changeBill, unsent, sendBill, dropUnsent, uploads, addFiles, tryAgain, forget, deleted, remove, undo };
}

export type BookState = ReturnType<typeof useBookState>;
export const BookContext = createContext<BookState | null>(null);
export function useBook(): BookState {
  const state = useContext(BookContext);
  if (!state) throw new Error("This part of the page needs a house around it.");
  return state;
}
