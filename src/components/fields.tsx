"use client";

import { useRef, useState, type ReactNode } from "react";
import type { TermId } from "@/config/terms";
import type { Deal, Num, NumberKey } from "@/lib/deal";
import { parseNumber } from "@/lib/format";
import { useApp, useStore } from "@/lib/store";
import { InfoTip } from "./info-tip";

/** Beyond this, a number is far more likely to be a slip of the thumb than a house price. */
const LARGEST = 999_999_999;

interface Common {
  id: string;
  label: string;
  /** Adds an "i" button that explains the label in simple words. */
  term?: TermId;
  help?: ReactNode;
  /** We filled this in and nobody has changed it yet. */
  isDefault?: boolean;
  /** Takes the full width of the card. */
  wide?: boolean;
  /** Only screen readers get the label, where the box says by itself what it is. */
  hideLabel?: boolean;
}

function FieldFrame({
  id,
  label,
  term,
  help,
  isDefault,
  wide,
  hideLabel,
  error,
  children,
}: Common & { error?: string; children: ReactNode }) {
  return (
    <div className={wide ? "field span-all" : "field"}>
      <div className={hideLabel ? "field-top visually-hidden" : "field-top"}>
        <label htmlFor={id}>{label}</label>
        {term && <InfoTip term={term} />}
        {isDefault && (
          <span className="default-note" id={`${id}-default`}>
            Default
          </span>
        )}
      </div>
      {children}
      {(error || help) && (
        <div className="field-notes">
          {error && (
            <p className="field-error" id={`${id}-error`}>
              {error}
            </p>
          )}
          {help && <div id={`${id}-help`}>{help}</div>}
        </div>
      )}
    </div>
  );
}

function describedBy(id: string, parts: { help?: ReactNode; isDefault?: boolean; error?: string; unit?: boolean }) {
  const ids = [
    parts.unit && `${id}-unit`,
    parts.error && `${id}-error`,
    parts.help && `${id}-help`,
    parts.isDefault && `${id}-default`,
  ].filter(Boolean);
  return ids.length ? ids.join(" ") : undefined;
}

type NumberKind = "money" | "percent" | "plain";

function showNumber(value: Num, kind: NumberKind): string {
  if (value === null) return "";
  // Percents are saved as decimals. Rounding hides the tiny errors that come from multiplying by 100.
  const shown = kind === "percent" ? Number((value * 100).toPrecision(12)) : value;
  return shown.toLocaleString("en-US", { maximumFractionDigits: kind === "percent" ? 4 : 2 });
}

function problemWith(text: string, value: Num, kind: NumberKind): string | undefined {
  if (!parseNumber(text).ok) return "Use a number, like 250,000 or 1.5.";
  if (value === null) return undefined;
  if (value < 0) return "Use zero or more. This counts as zero for now.";
  if (kind === "percent" && value > 1) return "Check this. It is more than 100 percent.";
  if (value > LARGEST) return "Check this number. It looks too large.";
  return undefined;
}

export function NumberField({
  value,
  onChange,
  kind = "plain",
  unit,
  ...common
}: Common & {
  value: Num;
  onChange: (value: Num) => void;
  kind?: NumberKind;
  /** Short unit shown after the number, such as "months". */
  unit?: string;
}) {
  const { id, help, isDefault } = common;
  const input = useRef<HTMLInputElement>(null);
  const [typing, setTyping] = useState(false);
  // What is being typed, exactly as typed. Null when the box should show the saved value.
  const [draft, setDraft] = useState<string | null>(null);

  const text = draft !== null && (typing || value === null) ? draft : showNumber(value, kind);
  const error = typing ? undefined : problemWith(text, value, kind);
  const after = kind === "percent" ? "%" : unit;

  const change = (next: string) => {
    setDraft(next);
    const parsed = parseNumber(next);
    if (!parsed.ok || parsed.value === null) onChange(null);
    else onChange(kind === "percent" ? Number((parsed.value / 100).toPrecision(12)) : parsed.value);
  };

  return (
    <FieldFrame {...common} error={error}>
      <div className="field-box" onClick={() => input.current?.focus()}>
        {kind === "money" && (
          <span className="field-unit" aria-hidden>
            $
          </span>
        )}
        <input
          ref={input}
          id={id}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          enterKeyHint="done"
          maxLength={24}
          placeholder="0"
          value={text}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(id, { help, isDefault, error, unit: Boolean(after) })}
          onFocus={(event) => {
            setTyping(true);
            event.currentTarget.select();
          }}
          onChange={(event) => change(event.target.value)}
          onKeyDown={(event) => {
            // Hides the phone keyboard, and shows the number with its commas.
            if (event.key === "Enter") event.currentTarget.blur();
          }}
          onBlur={(event) => {
            setTyping(false);
            // Text that is not a number stays put, next to the message about it.
            if (parseNumber(event.target.value).ok) setDraft(null);
          }}
        />
        {after && (
          <span className="field-unit" id={`${id}-unit`}>
            {after}
          </span>
        )}
      </div>
    </FieldFrame>
  );
}

type FieldProps = Omit<Common, "id" | "isDefault">;

/** A number from the shared set. Its id on screen is the name it is saved under. */
export function DealNumber({ name, ...field }: FieldProps & { name: NumberKey; kind?: NumberKind; unit?: string }) {
  const value = useApp((app) => app.deal[name]);
  const isDefault = useApp((app) => app.deal.defaults.includes(name));
  const round = useApp((app) => app.round);
  const { updateDeal } = useStore();
  return (
    <NumberField
      key={round}
      id={name}
      value={value}
      isDefault={isDefault}
      onChange={(next) => updateDeal({ [name]: next })}
      {...field}
    />
  );
}

type TextKey = "address" | "evaluator" | "exitPlan" | "closingDate" | "notes";

export function DealText({
  name,
  type = "text",
  autoComplete = "off",
  ...field
}: FieldProps & { name: TextKey; type?: "text" | "date" | "long"; autoComplete?: string }) {
  const value = useApp((app) => app.deal[name]);
  const { updateDeal } = useStore();
  const shared = {
    id: name,
    value,
    "aria-describedby": describedBy(name, field),
    onChange: (event: { target: { value: string } }) => updateDeal({ [name]: event.target.value }),
  };
  return (
    <FieldFrame id={name} {...field}>
      <div className="field-box">
        {type === "long" ? (
          <textarea rows={3} maxLength={2000} {...shared} />
        ) : (
          <input
            type={type}
            autoComplete={autoComplete}
            maxLength={type === "date" ? undefined : 200}
            max={type === "date" ? "2099-12-31" : undefined}
            {...shared}
          />
        )}
      </div>
    </FieldFrame>
  );
}

/** A menu with a few set answers. */
export function SelectField<Value extends string>({
  value,
  options,
  onChange,
  ...common
}: Common & { value: Value; options: { value: Value; label: string }[]; onChange: (value: Value) => void }) {
  return (
    <FieldFrame {...common}>
      <div className="field-box field-select">
        <select id={common.id} value={value} aria-describedby={describedBy(common.id, common)} onChange={(event) => onChange(event.target.value as Value)}>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
    </FieldFrame>
  );
}

type ChoiceKey = "occupied" | "loanBasis" | "interestOn" | "titleBase" | "targetKind";

export function DealSelect<Key extends ChoiceKey>({
  name,
  ...field
}: FieldProps & { name: Key; options: { value: Deal[Key]; label: string }[] }) {
  const value = useApp((app) => app.deal[name]);
  const { updateDeal } = useStore();
  return <SelectField<Deal[Key]> id={name} value={value} onChange={(next) => updateDeal({ [name]: next })} {...field} />;
}
