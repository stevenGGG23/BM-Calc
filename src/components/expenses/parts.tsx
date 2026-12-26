"use client";

import { useId, type ComponentProps, type ReactNode } from "react";
import { takesDetail, type PaymentRow } from "@/lib/bill-draft";
import { methods, type Method } from "@/lib/expenses";
import { SelectField } from "../fields";
import { TextField } from "../form";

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
export function PaidWith({ row, onChange, back }: { row: PaymentRow; onChange: (change: Partial<PaymentRow>) => void; back?: boolean }) {
  const id = useId();
  const [label, help] = detailLabels[row.method] ?? ["", ""];
  return (
    <>
      <SelectField<Method>
        id={`${id}-method`}
        label={back ? "Money back by" : "Paid by"}
        value={row.method}
        onChange={(method) => onChange({ method, detail: "" })}
        options={methods.map((method) => ({ value: method, label: method }))}
      />
      {takesDetail(row.method) && <TextField label={label} help={help || undefined} value={row.detail} maxLength={40} onChange={(event) => onChange({ detail: event.target.value })} />}
      <TextField label="Draw (optional)" inputMode="numeric" maxLength={2} placeholder="None" value={row.draw} onChange={(event) => onChange({ draw: event.target.value })} />
    </>
  );
}
