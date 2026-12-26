"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";
import type { Book } from "@/lib/expenses";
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
  /** Answers can arrive out of order. Only the newest one is shown. */
  const asked = useRef(0);
  const shown = useRef(0);
  const fetchBook = async (method: "GET" | "POST", body?: object) => {
    const turn = ++asked.current;
    const next = await ask<Book>(address, method, body).catch((error) => {
      if (error instanceof Refused && error.status === DELETED) setHouseDeleted(true);
      throw error;
    });
    setHouseDeleted(false);
    if (turn > shown.current) {
      shown.current = turn;
      setBook(next);
    }
  };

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

  // Files that are still on their way are only on this page.
  const pending = uploads.length > 0;
  useEffect(() => {
    if (!pending) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [pending]);

  return { book, houseDeleted, refresh, busy, problem, clearProblem: () => setProblem(""), act, uploads, addFiles, tryAgain, forget, deleted, remove, undo };
}

export type BookState = ReturnType<typeof useBookState>;
export const BookContext = createContext<BookState | null>(null);
export function useBook(): BookState {
  const state = useContext(BookContext);
  if (!state) throw new Error("This part of the page needs a house around it.");
  return state;
}
