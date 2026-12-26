"use client";

import { Eye, EyeOff, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type ComponentProps, type FormEvent, type ReactNode } from "react";
import { ask } from "@/lib/storage";
import { useReady } from "./frame";

/** A labelled text box in the same style as the calculators' fields. */
export function TextField({ label, hideLabel, help, id, ...input }: { label: string; hideLabel?: boolean; help?: ReactNode } & ComponentProps<"input">) {
  const own = useId();
  const name = id ?? own;
  return (
    <div className="field">
      <div className={hideLabel ? "field-top visually-hidden" : "field-top"}>
        <label htmlFor={name}>{label}</label>
      </div>
      <div className="field-box">
        <input id={name} type="text" autoComplete="off" aria-describedby={help ? `${name}-help` : undefined} {...input} />
      </div>
      {help && (
        <div className="field-notes" id={`${name}-help`}>
          {help}
        </div>
      )}
    </div>
  );
}

export function PasswordField({ label, help, ...input }: { label: string; help?: ReactNode } & ComponentProps<"input">) {
  const id = useId();
  const [shown, setShown] = useState(false);
  const Icon = shown ? EyeOff : Eye;
  return (
    <div className="field">
      <div className="field-top">
        <label htmlFor={id}>{label}</label>
      </div>
      <div className="field-box">
        <input id={id} type={shown ? "text" : "password"} maxLength={72} autoCapitalize="none" autoCorrect="off" spellCheck={false} aria-describedby={help ? `${id}-help` : undefined} {...input} />
        <button type="button" className="show-password" aria-label={shown ? "Hide password" : "Show password"} onClick={() => setShown(!shown)}>
          <Icon aria-hidden size={20} />
        </button>
      </div>
      {help && (
        <div className="field-notes" id={`${id}-help`}>
          {help}
        </div>
      )}
    </div>
  );
}

/** Sends something to the site, keeps track of whether it is on its way, and holds what went wrong in plain words. */
export function useSend() {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const send = async <T,>(address: string, method: string, body: object): Promise<T | null> => {
    setBusy(true);
    setProblem("");
    try {
      return await ask<T>(address, method, body);
    } catch (error) {
      setProblem(error instanceof TypeError ? "There is no connection. Check your signal and try again." : (error as Error).message);
      return null;
    } finally {
      setBusy(false);
    }
  };
  return { busy, problem, send };
}

/** The usual form: fields, one button, and a place for what went wrong. Nothing can be sent before the page is ready. */
export function Form({
  onSubmit,
  busy,
  problem,
  button,
  danger,
  children,
}: {
  onSubmit: (values: Record<string, string>) => void;
  busy: boolean;
  problem: string;
  button: string;
  danger?: boolean;
  children?: ReactNode;
}) {
  const ready = useReady();
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSubmit(Object.fromEntries([...new FormData(event.currentTarget)].map(([name, value]) => [name, String(value)])));
  };
  return (
    <form method="post" className="form" onSubmit={submit} inert={!ready}>
      {children}
      {problem && (
        <p className="field-error" role="alert">
          {problem}
        </p>
      )}
      <button type="submit" className={danger ? "button button-danger" : "button button-main"} disabled={busy}>
        {busy ? "One moment\u2026" : button}
      </button>
    </form>
  );
}

/** A window over the page. Escape, the X or a press outside closes it. */
export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const dialog = box.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog ref={box} className="dialog" aria-labelledby={id} onClose={onClose} onPointerDown={(event) => event.target === box.current && onClose()}>
      <div className="dialog-inside">
        <div className="dialog-top">
          <h2 id={id}>{title}</h2>
          <button type="button" className="icon-button" aria-label="Close" onClick={onClose}>
            <X aria-hidden size={22} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

/** Takes the place of a list while someone works on one thing in it. Nothing is covered, and Escape or the X goes back. */
export function Panel({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const top = useRef<HTMLHeadingElement>(null);
  const id = useId();
  useEffect(() => {
    top.current?.focus();
    top.current?.scrollIntoView({ block: "center" });
  }, []);
  return (
    <section className="card panel" aria-labelledby={id} onKeyDown={(event) => event.key === "Escape" && onClose()}>
      <div className="panel-top">
        <h2 id={id} ref={top} tabIndex={-1}>
          {title}
        </h2>
        <button type="button" className="icon-button" aria-label="Close" onClick={onClose}>
          <X aria-hidden size={22} />
        </button>
      </div>
      {children}
    </section>
  );
}

/** Loads the page's own data again after something changed. */
export function useRefresh() {
  const router = useRouter();
  return () => router.refresh();
}

/** A date and time on the reader's own clock. The server does not know their clock, so it leaves the time out. */
export function When({ at }: { at: string }) {
  const ready = useReady();
  if (!ready) return null;
  const date = new Date(at);
  const today = new Date().toDateString() === date.toDateString();
  const time = date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  return <time dateTime={at}>{today ? `today at ${time}` : date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</time>;
}
