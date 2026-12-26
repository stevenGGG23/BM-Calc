"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { centsText, money, toCents } from "@/lib/cents";
import { dayWords } from "@/lib/expense-report";
import { drawTotals, groupBills, leftInBudget, type Category, type Draw, type Vendor } from "@/lib/expenses";
import { plural } from "@/lib/format";
import { SelectField } from "../fields";
import { Form, Panel, TextField } from "../form";
import { useBook } from "./book";
import { MoneyField } from "./parts";


/** Reads an amount that may be left empty. Undefined when it is not an amount. */
const optional = (typed: string) => (typed.trim() ? (toCents(typed) ?? undefined) : null);
const AMOUNT = "Type an amount like 1,250 or 437.90, or leave it empty.";

const Numbers = ({ items }: { items: [string, string][] }) => (
  <dl className="line-numbers">
    {items.map(([label, value]) => (
      <div key={label}>
        <dt>{label}</dt>
        <dd>{value}</dd>
      </div>
    ))}
  </dl>
);

// ---------------------------------------------------------------- budget

export function BudgetForm({ rehab, onClose }: { rehab: number; onClose: () => void }) {
  const { book, act, busy, problem } = useBook();
  const [typed, setTyped] = useState(book.budget === null ? "" : centsText(book.budget));
  const [wrong, setWrong] = useState("");
  const submit = async () => {
    const cents = optional(typed);
    if (cents === undefined) return setWrong(AMOUNT);
    if (await act("set-budget", { cents })) onClose();
  };
  return (
    <Panel title="Budget of this house" onClose={onClose}>
      <Form busy={busy} problem={wrong || problem} button="Save budget" onSubmit={submit}>
        <MoneyField label="Budget" value={typed} onChange={(event) => setTyped(event.target.value)} />
        {rehab > 0 && toCents(typed) !== rehab && (
          <button type="button" className="button" onClick={() => setTyped(centsText(rehab))}>
            Use {money(rehab)}, the rehab cost from the calculator
          </button>
        )}
      </Form>
    </Panel>
  );
}

// ---------------------------------------------------------------- draws

function DrawForm({ draw, onClose }: { draw: Draw | null; onClose: () => void }) {
  const { book, act, busy, problem } = useBook();
  const [wrong, setWrong] = useState("");
  const next = Math.max(0, ...drawTotals(book).draws.map(({ number }) => number)) + 1;
  const submit = async ({ number, requested, received, date, note }: Record<string, string>) => {
    const [asked, came] = [optional(requested), optional(received)];
    if (asked === undefined || came === undefined) return setWrong(AMOUNT);
    if (await act("save-draw", { number: draw?.number ?? Number(number), requested: asked, received: came, date, note })) onClose();
  };
  return (
    <Panel title={draw ? `Draw ${draw.number}` : "Add a draw"} onClose={onClose}>
      <Form busy={busy} problem={wrong || problem} button="Save draw" onSubmit={submit}>
        {!draw && <TextField label="Draw number" name="number" inputMode="numeric" maxLength={2} defaultValue={next} required />}
        <MoneyField label="Requested from the lender" name="requested" defaultValue={draw?.requested == null ? "" : centsText(draw.requested)} />
        <MoneyField label="Received" name="received" defaultValue={draw?.received == null ? "" : centsText(draw.received)} />
        <TextField label="Date received" name="date" type="date" defaultValue={draw?.date} />
        <TextField label="Note (optional)" name="note" maxLength={500} defaultValue={draw?.note} />
      </Form>
      {draw && book.draws.some(({ number }) => number === draw.number) && (
        <button type="button" className="button" disabled={busy} onClick={async () => (await act("remove-draw", { number: draw.number })) && onClose()}>
          Clear what was requested and received
        </button>
      )}
    </Panel>
  );
}

export function Draws() {
  const { book } = useBook();
  const [open, setOpen] = useState<Draw | "new" | null>(null);
  const { draws, noDraw } = drawTotals(book);
  if (open) return <DrawForm key={open === "new" ? "new" : open.number} draw={open === "new" ? null : open} onClose={() => setOpen(null)} />;
  return (
    <>
      <div className="list-top">
        <p className="help">Spent is worked out from the payments. A payment picks its draw, so one bill can be in two.</p>
        <button type="button" className="button" onClick={() => setOpen("new")}>
          <Plus aria-hidden size={18} />
          Add a draw
        </button>
      </div>
      {draws.length === 0 && <p className="note">No draws yet. Pick a draw on a payment, or add one here.</p>}
      <ul className="rows">
        {draws.map((draw) => (
          <li key={draw.number} className="row-card">
            <div className="row-main">
              <strong>Draw {draw.number}</strong>
              <Numbers
                items={[
                  ["Spent", money(draw.spent)],
                  ["Requested", draw.requested === null ? "Not set" : money(draw.requested)],
                  ["Received", draw.received === null ? "Not yet" : money(draw.received)],
                  ["Date", dayWords(draw.date) || "Not set"],
                ]}
              />
              {draw.note && <span className="help">{draw.note}</span>}
            </div>
            <button type="button" className="button" aria-label={`Edit draw ${draw.number}`} onClick={() => setOpen(draw)}>
              Edit
            </button>
          </li>
        ))}
        {noDraw !== 0 && (
          <li className="row-card">
            <div className="row-main">
              <strong>Not in a draw</strong>
              <Numbers items={[["Spent", money(noDraw)]]} />
            </div>
          </li>
        )}
      </ul>
    </>
  );
}

// ---------------------------------------------------------------- categories

function CategoryForm({ category, onClose }: { category: Category | null; onClose: () => void }) {
  const { book, act, busy, problem } = useBook();
  const [wrong, setWrong] = useState("");
  const [asking, setAsking] = useState(false);
  const used = category ? book.bills.filter((bill) => bill.category === category.id).length : 0;
  const submit = async ({ name, budget }: Record<string, string>) => {
    const cents = optional(budget ?? "");
    if (cents === undefined) return setWrong(AMOUNT);
    if (!category) return (await act("add-category", { name })) && onClose();
    if (name.trim() !== category.name && !(await act("rename-category", { id: category.id, name }))) return;
    if (cents !== category.budget && !(await act("set-category-budget", { category: category.id, cents }))) return;
    onClose();
  };
  return (
    <Panel title={category ? category.name : "Add a category"} onClose={onClose}>
      <Form busy={busy} problem={wrong || problem} button="Save category" onSubmit={submit}>
        <TextField label="Name" name="name" maxLength={60} defaultValue={category?.name} required help="The list is the same for all of your company's houses." />
        {category && <MoneyField label="Budget for this house (optional)" name="budget" defaultValue={category.budget === null ? "" : centsText(category.budget)} />}
      </Form>
      {category && (
        <>
          {asking && <p>Remove it from the list for every house? {used > 0 ? `${plural(used, "bill")} here will have no category.` : "Bills that use it will have no category."}</p>}
          <button
            type="button"
            className={asking ? "button button-danger" : "button"}
            disabled={busy}
            onClick={async () => (asking ? (await act("remove-category", { id: category.id })) && onClose() : setAsking(true))}
          >
            {asking ? "Yes, remove it" : "Remove this category"}
          </button>
        </>
      )}
    </Panel>
  );
}

export function Categories() {
  const { book } = useBook();
  const [open, setOpen] = useState<Category | "new" | null>(null);
  const groups = new Map(groupBills(book, book.bills, "category").map((group) => [group.id, group]));
  if (open) return <CategoryForm key={open === "new" ? "new" : open.id} category={open === "new" ? null : open} onClose={() => setOpen(null)} />;
  return (
    <>
      <div className="list-top">
        <p className="help">Give a category its own budget to see what is left in it.</p>
        <button type="button" className="button" onClick={() => setOpen("new")}>
          <Plus aria-hidden size={18} />
          Add a category
        </button>
      </div>
      <ul className="rows">
        {book.categories.map((category) => {
          const spent = groups.get(category.id)?.totalBills ?? 0;
          const left = category.budget === null ? null : leftInBudget(category.budget, spent);
          return (
            <li key={category.id} className="row-card">
              <div className="row-main">
                <strong>{category.name}</strong>
                <Numbers
                  items={[
                    ["Bills", money(spent)],
                    ...(category.budget === null ? [] : ([["Budget", money(category.budget)], [left! < 0 ? "Over budget" : "Left", money(Math.abs(left!))]] as [string, string][])),
                  ]}
                />
              </div>
              <button type="button" className="button" aria-label={`Edit ${category.name}`} onClick={() => setOpen(category)}>
                Edit
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}

// ---------------------------------------------------------------- stores and subs

function VendorForm({ vendor, onClose }: { vendor: Vendor; onClose: () => void }) {
  const { book, act, busy, problem } = useBook();
  const [into, setInto] = useState("");
  const others = book.vendors.filter(({ id }) => id !== vendor.id);
  return (
    <Panel title={vendor.name} onClose={onClose}>
      <Form busy={busy} problem={problem} button="Save name" onSubmit={async ({ name }) => (await act("rename-vendor", { id: vendor.id, name })) && onClose()}>
        <TextField label="Name" name="name" maxLength={120} defaultValue={vendor.name} required />
      </Form>
      {others.length > 0 && (
        <div className="form">
          <SelectField
            id="merge-into"
            label="The same as another one?"
            value={into}
            onChange={setInto}
            options={[{ value: "", label: "Pick the name to keep" }, ...others.map(({ id, name }) => ({ value: id, label: name }))]}
            help={`Every bill of ${vendor.name} moves to the name you pick. Typing ${vendor.name} later finds it too.`}
          />
          <button type="button" className="button" disabled={!into || busy} onClick={async () => (await act("merge-vendors", { from: vendor.id, into })) && onClose()}>
            Merge
          </button>
        </div>
      )}
    </Panel>
  );
}

export function Vendors() {
  const { book } = useBook();
  const [open, setOpen] = useState<Vendor | null>(null);
  const groups = new Map(groupBills(book, book.bills, "vendor").map((group) => [group.id, group]));
  if (open) return <VendorForm key={open.id} vendor={open} onClose={() => setOpen(null)} />;
  return (
    <>
      <div className="list-top">
        <p className="help">Names you type on bills are remembered here for all of your company&apos;s houses. The amounts are for this house.</p>
        <Link href="/contacts" prefetch={false} className="button">
          Subs and lenders
        </Link>
      </div>
      {book.vendors.length === 0 && <p className="note">No stores or subs yet.</p>}
      <ul className="rows">
        {book.vendors.map((vendor) => {
          const group = groups.get(vendor.id);
          return (
            <li key={vendor.id} className="row-card">
              <div className="row-main">
                <strong>{vendor.name}</strong>
                {vendor.aliases.length > 0 && <span className="help">Also {vendor.aliases.join(", ")}</span>}
                <Numbers items={group ? [["Bills", money(group.totalBills)], ["Paid", money(group.paid)], ["Still owe", money(group.stillOwe)]] : [["Bills", money(0)]]} />
              </div>
              <button type="button" className="button" aria-label={`Edit ${vendor.name}`} onClick={() => setOpen(vendor)}>
                Edit
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}
