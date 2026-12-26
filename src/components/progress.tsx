"use client";

import { ArrowDown, ArrowUp, ChevronDown, NotebookPen, Plus, Trash2 } from "lucide-react";
import { useEffect, useId, useRef, useState, type ComponentProps } from "react";
import { dayText } from "@/lib/format";
import { newId } from "@/lib/house";
import { progressOf, type Stage, type StageLine } from "@/lib/progress";
import type { StageAction } from "@/lib/server/progress";
import { ask } from "@/lib/storage";

/** What each house showed last, so the PDF has it too. */
const seen = new Map<string, Stage[]>();

/** The stages for the PDF: the newest ones, or the last ones seen when there is no connection. */
export async function stagesOf(house: string | null): Promise<Stage[]> {
  if (!house) return [];
  return ask<Stage[]>(`/api/progress/${house}`, "GET").catch(() => seen.get(house) ?? []);
}

export const Meter = ({ stages }: { stages: StageLine[] }) => (
  <span className="progress-meter" aria-hidden>
    <span style={{ width: `${progressOf(stages).percent}%` }} />
  </span>
);

/** Text that is saved when someone leaves the box, and not with every letter. */
function Box({ label, value, onSave, ...input }: { label: string; value: string; onSave: (typed: string) => void } & Pick<ComponentProps<"input">, "maxLength" | "inputMode" | "placeholder" | "className" | "autoFocus">) {
  const [typed, setTyped] = useState<string | null>(null);
  const leave = () => {
    if (typed !== null && typed.trim() !== value) onSave(typed.trim());
    setTyped(null);
  };
  return (
    <input
      type="text"
      autoComplete="off"
      aria-label={label}
      value={typed ?? value}
      onChange={(event) => setTyped(event.target.value)}
      onBlur={leave}
      onKeyDown={(event) => event.key === "Enter" && event.currentTarget.blur()}
      {...input}
    />
  );
}

/** One slim bar on the page of a house. It opens the list of stages under it. */
export function HouseProgress({ house, first, saved = true }: { house: string; first: Stage[] | null; saved?: boolean }) {
  const [stages, setStages] = useState(first);
  const [open, setOpen] = useState(false);
  const [changing, setChanging] = useState(false);
  /** Stages whose empty note is open to type in. */
  const [noting, setNoting] = useState<string[]>([]);
  const [problem, setProblem] = useState("");
  const [news, setNews] = useState("");
  const panel = useId();
  const address = `/api/progress/${house}`;
  const line = useRef<Promise<unknown>>(Promise.resolve());
  const waiting = useRef(0);

  // A house that was typed a moment ago gets its stages with its first save.
  const missing = stages === null;
  useEffect(() => {
    if (!missing || !saved) return;
    let gone = false;
    ask<Stage[]>(address, "GET").then((found) => !gone && setStages(found), () => {});
    return () => void (gone = true);
  }, [missing, saved, address]);
  useEffect(() => {
    if (stages) seen.set(house, stages);
  }, [stages, house]);

  if (!stages) return null;
  const { words } = progressOf(stages);

  /** Shows the change right away. The answers come in order, and only the last one is shown. */
  const act = (action: StageAction, body: object, next: Stage[]) => {
    setStages(next);
    setProblem("");
    waiting.current++;
    line.current = line.current.then(async () => {
      try {
        const found = await ask<Stage[]>(address, "POST", { action, ...body });
        if (waiting.current === 1) setStages(found);
      } catch (error) {
        setProblem(`It was not saved. ${error instanceof TypeError ? "There is no connection." : (error as Error).message}`);
        if (waiting.current === 1) await ask<Stage[]>(address, "GET").then(setStages, () => {});
      }
      waiting.current--;
    });
  };
  const save = (stage: Stage, change: Partial<Stage>) => {
    const next = { ...stage, ...change };
    act("save", next, stages.map((each) => (each.id === stage.id ? next : each)));
  };
  const move = (from: number, to: number) => {
    const next = [...stages];
    next.splice(to, 0, ...next.splice(from, 1));
    setNews(`${stages[from].name} is now number ${to + 1}`);
    act("order", { ids: next.map(({ id }) => id) }, next);
  };
  const add = () => {
    const stage: Stage = { id: newId(), name: "New stage", worth: 10, date: "", note: "" };
    act("add", stage, [...stages, stage]);
  };

  return (
    <section className="progress" aria-label="Progress">
      <button type="button" className="progress-top" aria-expanded={open} aria-controls={panel} onClick={() => setOpen(!open)}>
        <strong>{words}</strong>
        <Meter stages={stages} />
        <span className="progress-open">
          Stages
          <ChevronDown aria-hidden size={18} />
        </span>
      </button>
      {problem && (
        <p className="field-error" role="alert">
          {problem}
        </p>
      )}
      <p className="visually-hidden" role="status">
        {news}
      </p>
      <div id={panel} hidden={!open}>
        {open && (
          <>
            <ul className={changing ? "stages is-changing" : "stages"}>
              {stages.map((stage, i) =>
                changing ? (
                  <li key={stage.id}>
                    <Box label={`Name of stage ${i + 1}`} className="stage-name" maxLength={80} value={stage.name} onSave={(name) => name && save(stage, { name })} />
                    <label className="stage-worth">
                      <span>Worth</span>
                      <Box
                        label={`Worth of ${stage.name}`}
                        inputMode="numeric"
                        maxLength={4}
                        value={String(stage.worth)}
                        onSave={(typed) => (/^\d{1,4}$/.test(typed) && Number(typed) <= 1000 ? save(stage, { worth: Number(typed) }) : setProblem("The worth is a whole number from 0 to 1,000."))}
                      />
                    </label>
                    <div className="stage-buttons">
                      <button type="button" className="icon-button" aria-label={`Move ${stage.name} up`} disabled={i === 0} onClick={() => move(i, i - 1)}>
                        <ArrowUp aria-hidden size={18} />
                      </button>
                      <button type="button" className="icon-button" aria-label={`Move ${stage.name} down`} disabled={i === stages.length - 1} onClick={() => move(i, i + 1)}>
                        <ArrowDown aria-hidden size={18} />
                      </button>
                      <button type="button" className="icon-button" aria-label={`Remove ${stage.name}`} onClick={() => act("remove", { id: stage.id }, stages.filter(({ id }) => id !== stage.id))}>
                        <Trash2 aria-hidden size={18} />
                      </button>
                    </div>
                  </li>
                ) : (
                  <li key={stage.id}>
                    <label className="check">
                      <input type="checkbox" checked={stage.date !== ""} onChange={(event) => save(stage, { date: event.target.checked ? dayText(new Date()) : "" })} />
                      <span>{stage.name}</span>
                    </label>
                    {stage.date && (
                      <input className="stage-date" type="date" aria-label={`Date ${stage.name} was done`} value={stage.date} onChange={(event) => event.target.value && save(stage, { date: event.target.value })} />
                    )}
                    {stage.note || noting.includes(stage.id) ? (
                      <Box label={`Note on ${stage.name}`} className="stage-note" placeholder="Note" autoFocus={!stage.note} maxLength={500} value={stage.note} onSave={(note) => save(stage, { note })} />
                    ) : (
                      <button type="button" className="icon-button stage-add-note" aria-label={`Add a note on ${stage.name}`} onClick={() => setNoting([...noting, stage.id])}>
                        <NotebookPen aria-hidden size={18} />
                      </button>
                    )}
                  </li>
                ),
              )}
            </ul>
            <div className="button-row">
              {changing && (
                <button type="button" className="button" disabled={stages.length >= 100} onClick={add}>
                  <Plus aria-hidden size={18} />
                  Add a stage
                </button>
              )}
              <button type="button" className={changing ? "button button-main" : "button"} onClick={() => setChanging(!changing)}>
                {changing ? "Done" : "Change stages"}
              </button>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
