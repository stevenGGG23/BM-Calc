"use client";

import { ChevronDown, Download, Mail, MessageSquare, Phone, Plus, Undo2, Users } from "lucide-react";
import Link from "next/link";
import { useId, useRef, useState } from "react";
import { moneyCents } from "@/lib/cents";
import { billTotals, dialed, findContacts, loanTypes, needsW9, paidIn, subTotals, trades, yearsOf, type Contact, type ContactBook, type Kind, type Sub } from "@/lib/contacts";
import { dayWords } from "@/lib/expense-report";
import { dayText, plural } from "@/lib/format";
import { houseName } from "@/lib/house";
import { SelectField } from "./fields";
import { Dialog, Form, TextField, useSend } from "./form";
import { Band, useReady } from "./frame";

const words = {
  sub: { one: "sub", tab: "Subs", trade: "Trade", list: trades, empty: "No subs yet. Add the people and companies who work on your houses." },
  lender: { one: "lender", tab: "Lenders", trade: "Loan type", list: loanTypes, empty: "No lenders yet. Add the people and companies who lend for your houses." },
};
const isSub = (contact: Contact): contact is Sub => "bills" in contact;
const blank: Contact = { id: "", name: "", business: "", trade: "", phone: "", email: "", note: "", w9: false, w9On: "" };

// ---------------------------------------------------------------- adding and editing

function ContactForm({ kind, contact, names, onClose, onSaved }: { kind: Kind; contact: Contact | null; names: string[]; onClose: () => void; onSaved: (book: ContactBook) => void }) {
  const { busy, problem, send } = useSend();
  const start = contact ?? blank;
  const [w9, setW9] = useState(start.w9);
  const lists = useId();
  const { one, trade, list } = words[kind];
  const submit = async (values: Record<string, string>) => {
    const book = await send<ContactBook>("/api/contacts", "POST", { action: "save", kind, ...values, id: start.id || null, w9 });
    if (book) onSaved(book);
  };
  return (
    <Dialog title={contact ? contact.name : `Add a ${one}`} onClose={onClose}>
      <Form busy={busy} problem={problem} button={`Save ${one}`} onSubmit={submit}>
        <TextField label="Name" name="name" maxLength={120} required defaultValue={start.name} list={contact || kind === "lender" ? undefined : `${lists}-names`} help={kind === "sub" && !contact ? "Names from your bills are in this list too." : undefined} />
        <div className="fields">
          <TextField label="Company (optional)" name="business" maxLength={120} defaultValue={start.business} />
          <TextField label={`${trade} (optional)`} name="trade" maxLength={60} defaultValue={start.trade} list={`${lists}-trades`} />
          <TextField label="Phone (optional)" name="phone" type="tel" maxLength={40} defaultValue={start.phone} />
          <TextField label="Email (optional)" name="email" type="email" maxLength={200} defaultValue={start.email} />
        </div>
        <TextField label="Notes (optional)" name="note" maxLength={2000} defaultValue={start.note} />
        <fieldset>
          <legend>W-9</legend>
          <label className="check">
            <input type="checkbox" checked={w9} onChange={(event) => setW9(event.target.checked)} />
            <span>W-9 received</span>
          </label>
          {w9 && <TextField label="Date received" name="w9On" type="date" defaultValue={start.w9On || dayText(new Date())} />}
          <p className="help">Keep the W-9 itself somewhere safe, not on this site.</p>
        </fieldset>
        <datalist id={`${lists}-names`}>
          {names.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
        <datalist id={`${lists}-trades`}>
          {list.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
      </Form>
    </Dialog>
  );
}

// ---------------------------------------------------------------- one sub or lender

function Reach({ contact }: { contact: Contact }) {
  const number = dialed(contact.phone);
  return (
    <div className="contact-reach">
      {contact.phone && (
        <>
          <a className="icon-button only-touch" href={`tel:${number}`} aria-label={`Call ${contact.name}`}>
            <Phone aria-hidden size={20} />
          </a>
          <a className="icon-button only-touch" href={`sms:${number}`} aria-label={`Text ${contact.name}`}>
            <MessageSquare aria-hidden size={20} />
          </a>
          <a className="only-mouse" href={`tel:${number}`}>
            {contact.phone}
          </a>
        </>
      )}
      {contact.email && (
        <>
          <a className="icon-button only-touch" href={`mailto:${contact.email}`} aria-label={`Email ${contact.name}`}>
            <Mail aria-hidden size={20} />
          </a>
          <a className="only-mouse" href={`mailto:${contact.email}`}>
            {contact.email}
          </a>
        </>
      )}
    </div>
  );
}

function SubBills({ sub, year }: { sub: Sub; year: string }) {
  if (sub.bills.length === 0) return <p className="help">No bills yet.</p>;
  return (
    <ul className="sub-bills">
      {sub.bills.map((bill) => {
        const { net, stillOwe } = billTotals(bill);
        return (
          <li key={bill.id}>
            <span>{dayWords(bill.date)}</span>
            <span className="sub-bill-name">
              <Link href={`/houses/${bill.house}/expenses`} prefetch={false}>
                {houseName(bill.address)}
              </Link>
              {bill.description && <span className="help">{bill.description}</span>}
            </span>
            <span className="contact-money">
              <span className="contact-label">Total bill</span>
              {moneyCents(net)}
            </span>
            <span className="contact-money">
              <span className="contact-label">Paid in {year}</span>
              {moneyCents(paidIn(bill, year))}
            </span>
            <span className="contact-money">
              <span className="contact-label">Still owe</span>
              {stillOwe > 0 ? <strong>{moneyCents(stillOwe)}</strong> : "Paid"}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function ContactRow({ contact, year, busy, onEdit, onRemove }: { contact: Contact; year: string; busy: boolean; onEdit: () => void; onRemove: () => void }) {
  const [open, setOpen] = useState(false);
  const sub = isSub(contact) ? contact : null;
  const totals = sub && subTotals(sub, year);
  return (
    <li className={["contact", !sub && "is-lender", open && "is-open"].filter(Boolean).join(" ")}>
      <div className="contact-name">
        <h2>{contact.name}</h2>
        {(contact.business || contact.trade) && <p>{[contact.business, contact.trade].filter(Boolean).join(", ")}</p>}
        {contact.note && <p className="help">{contact.note}</p>}
      </div>
      <Reach contact={contact} />
      <div className="contact-w9">
        {contact.w9 ? (
          <>
            <span className="status">W-9 received</span>
            {contact.w9On && <span className="help">{dayWords(contact.w9On)}</span>}
          </>
        ) : sub && needsW9(sub) ? (
          <span className="status is-off">Paid, no W-9</span>
        ) : (
          <span className="help contact-no-w9">No W-9 yet</span>
        )}
      </div>
      {totals && (
        <>
          <div className="contact-money">
            <span className="contact-label">Paid in {year}</span>
            {moneyCents(totals.paidInYear)}
          </div>
          <div className="contact-money">
            <span className="contact-label">Still owe</span>
            {totals.stillOwe > 0 ? <strong>{moneyCents(totals.stillOwe)}</strong> : moneyCents(0)}
          </div>
        </>
      )}
      <div className="contact-actions">
        {!sub && (
          <button type="button" className="button only-narrow" aria-expanded={open} aria-label={`More for ${contact.name}`} onClick={() => setOpen(!open)}>
            More
            <ChevronDown aria-hidden size={18} />
          </button>
        )}
        {sub && (
          <button type="button" className="button" aria-expanded={open} aria-label={`${plural(sub.bills.length, "bill")} of ${sub.name}`} onClick={() => setOpen(!open)}>
            {plural(sub.bills.length, "bill")}
            <ChevronDown aria-hidden size={18} />
          </button>
        )}
        <button type="button" className="button contact-change" aria-label={`Edit ${contact.name}`} onClick={onEdit}>
          Edit
        </button>
        <button type="button" className="button contact-change" disabled={busy} aria-label={`Delete ${contact.name}`} onClick={onRemove}>
          Delete
        </button>
      </div>
      {open && sub && <SubBills sub={sub} year={year} />}
    </li>
  );
}

// ---------------------------------------------------------------- the page

export function Contacts({ first }: { first: ContactBook }) {
  const ready = useReady();
  const [book, setBook] = useState(first);
  const [kind, setKind] = useState<Kind>("sub");
  const [search, setSearch] = useState("");
  const [trade, setTrade] = useState("");
  const thisYear = String(new Date().getFullYear());
  const [year, setYear] = useState(thisYear);
  const [editing, setEditing] = useState<Contact | "new" | null>(null);
  const [removed, setRemoved] = useState<{ kind: Kind; id: string; name: string } | null>(null);
  const [failed, setFailed] = useState("");
  const timer = useRef(0);
  const { busy, problem, send } = useSend();

  const { one, empty } = words[kind];
  const list: Contact[] = kind === "sub" ? book.subs : book.lenders;
  const shown = findContacts(list, search, trade);
  const used = [...new Set(list.map((contact) => contact.trade).filter(Boolean))].sort((a, b) => a.localeCompare(b));

  const remove = async (contact: Contact) => {
    const next = await send<ContactBook>("/api/contacts", "POST", { action: "remove", kind, id: contact.id });
    if (!next) return;
    setBook(next);
    setRemoved({ kind, id: contact.id, name: contact.name });
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setRemoved(null), 15_000);
  };
  const undo = async () => {
    if (!removed) return;
    const next = await send<ContactBook>("/api/contacts", "POST", { action: "restore", kind: removed.kind, id: removed.id });
    if (!next) return;
    setBook(next);
    setRemoved(null);
  };
  const download = async (format: "xlsx" | "csv") => {
    setFailed("");
    try {
      const { downloadContactsCsv, downloadContactsExcel } = await import("@/lib/contacts-export");
      if (format === "csv") downloadContactsCsv(book, year);
      else await downloadContactsExcel(book, year);
    } catch {
      setFailed("Could not create the file. Check your connection and try again.");
    }
  };

  return (
    <div className="expenses">
      <div className="shell">
        <Band icon={Users} title="Subs and lenders" lead="Only your company sees this list. All of its houses share it">
          <button type="button" className="button button-main" onClick={() => setEditing("new")}>
            <Plus aria-hidden size={18} />
            Add a {one}
          </button>
        </Band>
        <div className="page-body" inert={!ready}>
          <div className="category-tabs" role="group" aria-label="Show">
            {(["sub", "lender"] as const).map((each) => (
              <button
                key={each}
                type="button"
                aria-pressed={kind === each}
                onClick={() => {
                  setKind(each);
                  setTrade("");
                }}
              >
                {words[each].tab} ({(each === "sub" ? book.subs : book.lenders).length})
              </button>
            ))}
          </div>
          <div className="find">
            <TextField label="Search" hideLabel type="search" placeholder="Search by name, phone or email" value={search} onChange={(event) => setSearch(event.target.value)} />
            {used.length > 0 && <SelectField id="trade" label={words[kind].trade} hideLabel value={used.includes(trade) ? trade : ""} onChange={setTrade} options={[{ value: "", label: kind === "sub" ? "All trades" : "All loan types" }, ...used.map((name) => ({ value: name, label: name }))]} />}
            {kind === "sub" && <SelectField id="year" label="Year" hideLabel value={year} onChange={setYear} options={yearsOf(book.subs, thisYear).map((each) => ({ value: each, label: `Year ${each}` }))} />}
          </div>
          {removed && (
            <div className="note save-note" role="status">
              <p>
                {removed.name} was deleted from {words[removed.kind].tab}.{removed.kind === "sub" && " The bills are still there."}
              </p>
              <button type="button" className="button" disabled={busy} onClick={() => void undo()}>
                <Undo2 aria-hidden size={18} />
                Undo
              </button>
            </div>
          )}
          {(problem || failed) && (
            <p className="field-error" role="alert">
              {problem || failed}
            </p>
          )}
          {shown.length === 0 ? (
            <p className="note">{list.length === 0 ? empty : "Nobody matches. Change the search or the filter."}</p>
          ) : (
            <ul className="contacts">
              {shown.map((contact) => (
                <ContactRow key={contact.id} contact={contact} year={year} busy={busy} onEdit={() => setEditing(contact)} onRemove={() => void remove(contact)} />
              ))}
            </ul>
          )}
          {(book.subs.length > 0 || book.lenders.length > 0) && (
            <section className="card contact-files" aria-label="Downloads">
              <div>
                <h2>Download {year}</h2>
                <p className="help">Subs with their bills and what you paid them in {year}, and your lenders. Bills of deleted houses do not count.</p>
              </div>
              <div className="button-row">
                {(["xlsx", "csv"] as const).map((format) => (
                  <button key={format} type="button" className="button" onClick={() => void download(format)}>
                    <Download aria-hidden size={18} />
                    {format === "csv" ? "CSV" : "Excel"}
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
        {editing && (
          <ContactForm
            kind={kind}
            contact={editing === "new" ? null : editing}
            names={book.others}
            onClose={() => setEditing(null)}
            onSaved={(next) => {
              setBook(next);
              setEditing(null);
            }}
          />
        )}
      </div>
    </div>
  );
}
