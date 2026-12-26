"use client";

import { House as HouseIcon, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { formatMoney, plural } from "@/lib/format";
import { DAYS_TO_RESTORE, daysLeft, houseName, newId, type House } from "@/lib/house";
import { progressOf, type StageLine } from "@/lib/progress";
import type { Rating } from "@/lib/rating";
import { newDeal } from "@/lib/saved-deal";
import { Dialog, Form, TextField, useRefresh, useSend, When } from "./form";
import { Band, useReady } from "./frame";
import { Meter } from "./progress";
import { BACK, useNews, useRestore } from "./restore-house";

export interface HouseRow extends Omit<House, "deal"> {
  address: string;
  /** Null until there is a price to buy at and a price to sell at. */
  profit: number | null;
  cash: number | null;
  rating: Pick<Rating, "level" | "words"> | null;
  stages: StageLine[];
}

function AddHouse({ onClose }: { onClose: () => void }) {
  const { busy, problem, send } = useSend();
  const router = useRouter();
  const [id] = useState(newId);
  const add = async ({ address }: Record<string, string>) => {
    const saved = await send(`/api/houses/${id}`, "PUT", { isNew: true, changes: { ...newDeal(), address: address.trim() } });
    if (saved) router.push(`/?house=${id}`);
  };
  return (
    <Dialog title="Add a house" onClose={onClose}>
      <Form busy={busy} problem={problem} button="Add house" onSubmit={add}>
        <TextField label="Address or name" name="address" maxLength={200} required help="You can fill in the numbers later." />
      </Form>
    </Dialog>
  );
}

function DeleteHouse({ house, onClose, onDone }: { house: HouseRow; onClose: () => void; onDone: () => void }) {
  const { busy, problem, send } = useSend();
  const refresh = useRefresh();
  const name = houseName(house.address);
  const remove = async ({ typedName }: Record<string, string>) => {
    if (!(await send(`/api/houses/${house.id}`, "PATCH", { deleted: true, typedName }))) return;
    refresh();
    onDone();
  };
  return (
    <Dialog title="Delete this house?" onClose={onClose}>
      <Form busy={busy} problem={problem} button="Delete house" danger onSubmit={remove}>
        <p>
          It goes away for everyone in your company. You can bring it back for {DAYS_TO_RESTORE} days. After that it is deleted for good.
        </p>
        <TextField label={`Type "${name}" to confirm`} name="typedName" maxLength={200} required />
      </Form>
    </Dialog>
  );
}

function Restore({ house, onDone }: { house: HouseRow; onDone: () => void }) {
  const { busy, problem, restore } = useRestore(house.id, onDone);
  const ready = useReady();
  return (
    <li className="row-card">
      <div className="row-main">
        <strong>{houseName(house.address)}</strong>
        <span className="help">{ready && `Deleted for good in ${plural(daysLeft(house.deletedAt!), "day")}`}</span>
        {problem && (
          <span className="field-error" role="alert">
            {problem}
          </span>
        )}
      </div>
      <button type="button" className="button" aria-label={busy ? undefined : `Restore ${houseName(house.address)}`} disabled={busy || !ready} onClick={() => void restore()}>
        {busy ? "Restoring\u2026" : "Restore"}
      </button>
    </li>
  );
}

/** Right after a house was deleted, for whoever did not mean to. */
function UndoDelete({ house, onDone }: { house: HouseRow; onDone: () => void }) {
  const { busy, problem, restore } = useRestore(house.id, onDone);
  return (
    <div className={problem ? "note save-note is-problem" : "note save-note"} role="status">
      <p>{problem || `${houseName(house.address)} was deleted.`}</p>
      <button type="button" className="button" disabled={busy} onClick={() => void restore()}>
        {busy ? "Restoring\u2026" : "Undo"}
      </button>
    </div>
  );
}

export function HouseList({ company, houses }: { company: string; houses: HouseRow[] }) {
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<HouseRow | null>(null);
  const [search, setSearch] = useState("");
  const [undo, setUndo] = useState<HouseRow | null>(null);
  const [news, tell] = useNews();
  const refresh = useRefresh();
  const back = (house: HouseRow) => {
    setUndo(null);
    refresh();
    tell(`${houseName(house.address)} ${BACK}`);
  };
  useEffect(() => {
    if (!undo) return;
    const timer = setTimeout(() => setUndo(null), 15_000);
    return () => clearTimeout(timer);
  }, [undo]);
  const wanted = search.trim().toLowerCase();
  const active = houses.filter(({ deletedAt }) => !deletedAt);
  const shown = active.filter(({ address }) => address.toLowerCase().includes(wanted));
  // Past the 30 days it only waits for the daily cleanup.
  const deleted = houses.filter(({ deletedAt }) => deletedAt && daysLeft(deletedAt) > 0);

  return (
    <div className="shell">
      <Band icon={HouseIcon} title="Houses" lead={`Everyone at ${company} sees and works on the same list`}>
        <Link href="/contacts" prefetch={false} className="button only-tiny">
          Subs and lenders
        </Link>
        <button type="button" className="button button-main" onClick={() => setAdding(true)}>
          <Plus aria-hidden size={18} />
          Add a house
        </button>
      </Band>
      <div className="page-body">
        <p className={news ? "note" : "visually-hidden"} role="status">
          {news}
        </p>
        {undo && <UndoDelete key={undo.id} house={undo} onDone={() => back(undo)} />}
        {active.length > 5 && <TextField label="Search" type="search" value={search} onChange={(event) => setSearch(event.target.value)} />}
        {active.length === 0 ? (
          <p className="note">
            No houses yet. Add one here, or start typing in the <Link href="/?house=new">Flip calculator</Link> and it saves by itself.
          </p>
        ) : shown.length === 0 ? (
          <p className="note">No address matches your search.</p>
        ) : (
          <ul className="rows">
            {shown.map((house) => (
              <li key={house.id} className="row-card">
                <Link href={`/?house=${house.id}`} prefetch={false} className="row-main">
                  <strong>{houseName(house.address)}</strong>
                  <span className="row-numbers">
                    {house.profit === null || house.cash === null ? (
                      "Add the price and the after repair value"
                    ) : (
                      <>
                        <span className={house.rating ? `rating is-${house.rating.level}` : undefined}>
                          {house.profit < 0 ? "Loss" : "Profit"} {formatMoney(house.profit)}
                        </span>
                        <span>Cash needed {formatMoney(house.cash)}</span>
                      </>
                    )}
                  </span>
                  {house.stages.length > 0 && (
                    <span className="row-progress">
                      <span>{progressOf(house.stages).words}</span>
                      <Meter stages={house.stages} />
                    </span>
                  )}
                  <span className="help">
                    Changed <When at={house.updatedAt} />
                    {house.updatedBy && ` by ${house.updatedBy}`}
                  </span>
                </Link>
                <div className="button-row">
                  <Link href={`/houses/${house.id}/expenses`} prefetch={false} className="button" aria-label={`Expenses of ${houseName(house.address)}`}>
                    Expenses
                  </Link>
                  <button type="button" className="button" aria-label={`Delete ${houseName(house.address)}`} onClick={() => setRemoving(house)}>
                    Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
        {deleted.length > 0 && (
          <details className="more">
            <summary>Recently deleted ({deleted.length})</summary>
            <ul className="rows">
              {deleted.map((house) => (
                <Restore key={house.id} house={house} onDone={() => back(house)} />
              ))}
            </ul>
          </details>
        )}
      </div>
      {adding && <AddHouse onClose={() => setAdding(false)} />}
      {removing && <DeleteHouse house={removing} onClose={() => setRemoving(null)} onDone={() => { setUndo(removing); setRemoving(null); }} />}
    </div>
  );
}
