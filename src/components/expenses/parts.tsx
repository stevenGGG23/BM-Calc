"use client";

import { useId, type ComponentProps, type ReactNode } from "react";
import { takesDetail, type PaymentRow } from "@/lib/bill-draft";
import { methods, type Bill, type Book, type Method } from "@/lib/expenses";
import { plural } from "@/lib/format";
import { SelectField } from "../fields";
import { TextField } from "../form";
import { useBook } from "./book";

export function MoneyField({ label, help, id, ...input }: { label: string; help?: ReactNode } & ComponentProps<"input">) {
  const own = useId();
  const name = id ?? own;
  return (
    <div className="field">
      <div className="field-top">
        <label htmlFor={name}>{label}</label>
      </div>
      <div className="field-box">
        <span className="field-unit" aria-hidden>
          $
        </span>
        <input id={name} type="text" inputMode="decimal" autoComplete="off" maxLength={18} placeholder="0" aria-describedby={help ? `${name}-help` : undefined} {...input} />
      </div>
      {help && (
        <div className="field-notes" id={`${name}-help`}>
          {help}
        </div>
      )}
    </div>
  );
}

const detailLabels: Partial<Record<Method, [string, string]>> = {
  Check: ["Check number", ""],
  Card: ["Card nickname", "Such as Blue card. Never the card number."],
  Other: ["How was it paid?", ""],
};

/** How something was paid, and from which draw. The same fields are used for payments and for money back. */
export function PaidWith({ row, onChange, back, only }: { row: PaymentRow; onChange: (change: Partial<PaymentRow>) => void; back?: boolean; only?: "detail" }) {
  const id = useId();
  const [label, help] = detailLabels[row.method] ?? ["", ""];
  const detail = takesDetail(row.method) && <TextField label={label} help={help || undefined} value={row.detail} maxLength={40} onChange={(event) => onChange({ detail: event.target.value })} />;
  // In the table the other two have a column of their own.
  if (only) return detail;
  return (
    <>
      <SelectField<Method>
        id={`${id}-method`}
        label={back ? "Money back by" : "Paid by"}
        value={row.method}
        onChange={(method) => onChange({ method, detail: "" })}
        options={methods.map((method) => ({ value: method, label: method }))}
      />
      {detail}
      <TextField label="Draw (optional)" inputMode="numeric" maxLength={2} placeholder="None" value={row.draw} onChange={(event) => onChange({ draw: event.target.value })} />
    </>
  );
}

/** What a bill is called: its store or sub, or else its description. */
export const titleOf = ({ vendors }: Pick<Book, "vendors">, bill: Bill) => vendors.find(({ id }) => id === bill.vendor)?.name ?? (bill.description || "No name");

/** Each draw has its own soft color and always its name, so nobody has to know the colors. */
export const DrawTag = ({ number }: { number: number }) => <span className={`draw-tag is-draw-${((number - 1) % 6) + 1}`}>Draw {number}</span>;

/** Receipts of a bill that are on their way, or that did not arrive. */
export function UploadNotes({ bill }: { bill: string }) {
  const { uploads, tryAgain, forget } = useBook();
  const mine = uploads.filter((upload) => upload.bill === bill);
  const failed = mine.filter(({ problem }) => problem);
  return (
    <>
      {mine.length > failed.length && (
        <p className="bill-upload help" role="status">
          Adding {plural(mine.length - failed.length, "receipt")}&hellip;
        </p>
      )}
      {failed.map((upload) => (
        <div key={upload.id} className="bill-upload note save-note is-problem" role="alert">
          <p>
            <strong>{upload.file.name} is not saved.</strong> The bill is. {upload.problem}
          </p>
          <div className="button-row">
            {upload.again && (
              <button type="button" className="button button-main" onClick={() => tryAgain([upload])}>
                Try again
              </button>
            )}
            <button type="button" className="button" onClick={() => forget(upload.id)}>
              Leave it out
            </button>
          </div>
        </div>
      ))}
    </>
  );
}
