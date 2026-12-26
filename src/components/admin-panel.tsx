"use client";

import { Building2, HardDrive, History, Plus, ShieldCheck, UserPlus } from "lucide-react";
import { useState } from "react";
import { plans, warnAt, type PlanId } from "@/config/plans";
import { formatBytes, searchCompanies, type AdminCompany, type AdminOverview, type LogLine } from "@/lib/admin";
import { formatPercent } from "@/lib/format";
import { daysLeft } from "@/lib/house";
import { ask } from "@/lib/storage";
import { AddCompany, AddPerson, ManageCompany, ManagePerson, useAdmin } from "./admin-panel-parts";
import { Card } from "./card";
import { SelectField } from "./fields";
import { TextField, When } from "./form";
import { Band, useReady } from "./frame";

function Meter({ label, used, limit }: { label: string; used: number; limit: number }) {
  const share = used / limit;
  const near = share >= warnAt;
  return (
    <div className="meter-group">
      <p>
        <strong>{label}</strong> {formatBytes(used)} of {formatBytes(limit)} ({formatPercent(share, share < 0.1 ? 1 : 0)})
      </p>
      <div className={near ? "meter is-near" : "meter"} aria-hidden>
        <span style={{ width: `${Math.min(100, share * 100)}%` }} />
      </div>
      {near && (
        <p className="field-error" role="alert">
          {share >= 1 ? "This is over the limit of your plan." : `Over ${warnAt * 100} percent is used.`} Upgrade the plan in Supabase before it fills up. ADMIN_GUIDE.md has the steps.
        </p>
      )}
    </div>
  );
}

function Usage({ overview: { plan, databaseBytes, fileBytes, lastCleanup } }: { overview: AdminOverview }) {
  const { act, busy, problem } = useAdmin();
  const { databaseBytes: databaseLimit, fileBytes: fileLimit } = plans[plan];
  return (
    <Card title="Storage" icon={HardDrive}>
      <Meter label="Files" used={fileBytes} limit={fileLimit} />
      <Meter label="Database" used={databaseBytes} limit={databaseLimit} />
      <SelectField<PlanId>
        id="plan"
        label="Your Supabase plan"
        value={plan}
        onChange={(next) => !busy && void act("set-plan", { plan: next })}
        options={Object.entries(plans).map(([id, { name }]) => ({ value: id as PlanId, label: name }))}
        help="Change this after you upgrade in Supabase, so the limits here are right."
      />
      {problem && <p className="field-error">{problem}</p>}
      <p className="help">{lastCleanup ? <>Last daily cleanup: <When at={lastCleanup} /></> : "The daily cleanup has not run yet."}</p>
    </Card>
  );
}

const Status = ({ off, children }: { off?: boolean; children: string }) => <span className={off ? "status is-off" : "status"}>{children}</span>;

function Company({ company, onManage, onAdd, onPerson }: { company: AdminCompany; onManage: () => void; onAdd: () => void; onPerson: (id: string) => void }) {
  const ready = useReady();
  const { name, people, disabledAt, deletedAt, fileBytes } = company;
  return (
    <section className="card company" aria-label={name}>
      <div className="company-top">
        <div>
          <h3>{name}</h3>
          <p className="help">
            {deletedAt ? (
              <Status off>{`Deleted. ${ready ? daysLeft(deletedAt) : 30} days left to restore`}</Status>
            ) : disabledAt ? (
              <Status off>Disabled</Status>
            ) : (
              <Status>Active</Status>
            )}{" "}
            {formatBytes(fileBytes)} of files
          </p>
        </div>
        <div className="button-row">
          {!deletedAt && (
            <button type="button" id={`add-${company.id}`} className="button" onClick={onAdd} aria-label={`Add a person to ${name}`}>
              <UserPlus aria-hidden size={18} />
              Add a person
            </button>
          )}
          <button type="button" id={`manage-${company.id}`} className="button" onClick={onManage} aria-label={`Manage ${name}`}>
            Manage
          </button>
        </div>
      </div>
      <ul className="members">
        {people.map((person) => (
          <li key={person.id}>
            <div>
              <span className="member-name">
                <strong>{person.name}</strong>
                {person.role === "admin" && <Status>Admin</Status>}
                {person.disabledAt && <Status off>Disabled</Status>}
              </span>
              <span className="member-email">{person.email}</span>
              <span className="help">
                {person.lastSignIn ? <>Last sign-in <When at={person.lastSignIn} /></> : "Has not signed in yet"}
                {person.mustChoosePassword && ". Still has a temporary password"}
              </span>
            </div>
            {!deletedAt && (
              <button type="button" id={`manage-${person.id}`} className="button" onClick={() => onPerson(person.id)} aria-label={`Manage ${person.name}`}>
                Manage
              </button>
            )}
          </li>
        ))}
        {people.length === 0 && <li className="help">Nobody yet</li>}
      </ul>
    </section>
  );
}

function Log({ first }: { first: LogLine[] }) {
  const [older, setOlder] = useState<LogLine[]>([]);
  const [state, setState] = useState<"more" | "loading" | "end" | "failed">(first.length < 50 ? "end" : "more");
  const newest = new Set(first.map(({ id }) => id));
  const lines = [...first, ...older.filter(({ id }) => !newest.has(id))];
  const more = async () => {
    setState("loading");
    try {
      const { log } = await ask<{ log: LogLine[] }>(`/api/admin?before=${lines.at(-1)!.id}`);
      setOlder([...older, ...log]);
      setState(log.length < 50 ? "end" : "more");
    } catch {
      setState("failed");
    }
  };
  return (
    <Card title="Log" icon={History}>
      <ul className="log">
        {lines.map(({ id, at, who, what }) => (
          <li key={id}>
            <span>{what}</span>
            <span className="help">
              {who}, <When at={at} />
            </span>
          </li>
        ))}
        {lines.length === 0 && <li className="help">Nothing yet</li>}
      </ul>
      {state === "failed" && <p className="field-error">Could not load more. Try again.</p>}
      {state !== "end" && (
        <button type="button" className="button" disabled={state === "loading"} onClick={more}>
          Show older
        </button>
      )}
    </Card>
  );
}

type Open = { kind: "add-company" } | { kind: "company" | "add-person" | "person"; id: string } | null;

export function AdminPanel({ me, overview, firstLog }: { me: string; overview: AdminOverview; firstLog: LogLine[] }) {
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<Open>(null);
  const { companies } = overview;
  const shown = searchCompanies(companies, search);
  /** Back to the list, on the button that was pressed, so nobody loses their place. */
  const close = () => {
    const button = open && "id" in open ? `${open.kind === "add-person" ? "add" : "manage"}-${open.id}` : "add-company";
    setOpen(null);
    requestAnimationFrame(() => document.getElementById(button)?.focus());
  };
  const people = companies.reduce((sum, company) => sum + company.people.length, 0);

  const company = companies.find(({ id }) => open && "id" in open && open.id === id);
  const person = companies.flatMap((each) => each.people).find(({ id }) => open?.kind === "person" && open.id === id);
  const panel =
    open?.kind === "add-company" ? (
      <AddCompany onClose={close} />
    ) : open?.kind === "company" && company ? (
      <ManageCompany key={company.id} company={company} onClose={close} />
    ) : open?.kind === "add-person" && company ? (
      <AddPerson key={company.id} company={company} onClose={close} />
    ) : open?.kind === "person" && person ? (
      <ManagePerson key={person.id} person={person} isMe={person.id === me} onClose={close} />
    ) : null;

  return (
    <div className="shell">
      <Band icon={ShieldCheck} title="Admin" lead="Companies and the people in them. You cannot see anyone's deals here.">
        <button type="button" id="add-company" className="button button-main" onClick={() => setOpen({ kind: "add-company" })}>
          <Plus aria-hidden size={18} />
          Add a company
        </button>
      </Band>
      <div className="page-body admin">
        <div className="stack">
          {panel ?? (
            <>
              <h2 className="admin-title">
                <Building2 aria-hidden size={20} /> {companies.length} {companies.length === 1 ? "company" : "companies"}, {people} {people === 1 ? "person" : "people"}
              </h2>
              <TextField label="Search companies and people" type="search" value={search} onChange={(event) => setSearch(event.target.value)} />
              {shown.map((each) => (
                <Company
                  key={each.id}
                  company={each}
                  onManage={() => setOpen({ kind: "company", id: each.id })}
                  onAdd={() => setOpen({ kind: "add-person", id: each.id })}
                  onPerson={(id) => setOpen({ kind: "person", id })}
                />
              ))}
              {shown.length === 0 && <p className="note">Nobody matches your search.</p>}
            </>
          )}
        </div>
        <div className="stack">
          <Usage overview={overview} />
          <Log first={firstLog} />
        </div>
      </div>
    </div>
  );
}
