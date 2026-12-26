"use client";

import { useState, type ReactNode } from "react";
import { temporaryPassword, type AdminCompany, type AdminPerson } from "@/lib/admin";
import { DAYS_TO_RESTORE } from "@/lib/house";
import { SHORTEST_PASSWORD } from "@/lib/person";
import type { AdminAction } from "@/lib/server/admin-actions";
import { Dialog, Form, TextField, useRefresh, useSend } from "./form";

/** Runs one admin action and shows the page as it is afterwards. */
export function useAdmin() {
  const { busy, problem, send } = useSend();
  const refresh = useRefresh();
  const act = async (action: AdminAction, values: object): Promise<boolean> => {
    const done = await send("/api/admin", "POST", { action, ...values });
    if (done) refresh();
    return done !== null;
  };
  return { act, busy, problem };
}

/** What to pass on to the person. The password is only ever shown here, once. */
function SendThis({ name, email, password, onClose }: { name: string; email: string; password: string; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const text = `Sign in at ${window.location.origin}\nEmail: ${email}\nTemporary password: ${password}\nYou will choose your own password the first time.`;
  return (
    <>
      <p>Send this to {name}. The password is not shown again.</p>
      <pre className="send-this">{text}</pre>
      <div className="button-row">
        <button type="button" className="button button-main" onClick={() => void navigator.clipboard.writeText(text).then(() => setCopied(true), () => {})}>
          {copied ? "Copied" : "Copy"}
        </button>
        <button type="button" className="button" onClick={onClose}>
          Done
        </button>
      </div>
    </>
  );
}

function TemporaryPassword({ password }: { password: string }) {
  return (
    <TextField label="Temporary password" name="password" defaultValue={password} maxLength={72} autoCapitalize="none" spellCheck={false} required help={`Use this one or type your own, at least ${SHORTEST_PASSWORD} characters.`} />
  );
}

export function AddCompany({ onClose }: { onClose: () => void }) {
  const { act, busy, problem } = useAdmin();
  return (
    <Dialog title="Add a company" onClose={onClose}>
      <Form busy={busy} problem={problem} button="Add company" onSubmit={async (values) => (await act("add-company", values)) && onClose()}>
        <TextField label="Company name" name="name" maxLength={120} required help="Next, add the people in it." />
      </Form>
    </Dialog>
  );
}

export function AddPerson({ company, onClose }: { company: AdminCompany; onClose: () => void }) {
  const { act, busy, problem } = useAdmin();
  const [password] = useState(temporaryPassword);
  const [added, setAdded] = useState<Record<string, string> | null>(null);
  if (added) {
    return (
      <Dialog title={`${added.name} was added`} onClose={onClose}>
        <SendThis name={added.name} email={added.email.trim().toLowerCase()} password={added.password} onClose={onClose} />
      </Dialog>
    );
  }
  return (
    <Dialog title={`Add a person to ${company.name}`} onClose={onClose}>
      <Form busy={busy} problem={problem} button="Add person" onSubmit={async (values) => (await act("add-person", { company: company.id, ...values })) && setAdded(values)}>
        <TextField label="Name" name="name" maxLength={120} required />
        <TextField label="Email" name="email" type="email" autoCapitalize="none" maxLength={254} required />
        <TemporaryPassword password={password} />
        <label className="check">
          <input type="checkbox" name="role" value="admin" />
          <span>
            Admin <span className="help">Can use this page and manage everyone</span>
          </span>
        </label>
      </Form>
    </Dialog>
  );
}

/** A button with a line about what it does. Anything hard to take back asks once more first. */
function Action({ label, about, sure, busy, onRun }: { label: string; about: ReactNode; sure?: string; busy: boolean; onRun: () => void }) {
  const [asking, setAsking] = useState(false);
  return (
    <li>
      <p>{asking ? <strong>{sure}</strong> : about}</p>
      {asking ? (
        <div className="button-row">
          <button type="button" className="button" onClick={() => setAsking(false)}>
            Cancel
          </button>
          <button type="button" className="button button-danger" disabled={busy} onClick={() => { setAsking(false); onRun(); }}>
            {label}
          </button>
        </div>
      ) : (
        <button type="button" className="button" disabled={busy} onClick={() => (sure ? setAsking(true) : onRun())}>
          {label}
        </button>
      )}
    </li>
  );
}

export function ManagePerson({ person, isMe, onClose }: { person: AdminPerson; isMe: boolean; onClose: () => void }) {
  const { act, busy, problem } = useAdmin();
  const [done, setDone] = useState("");
  const [password] = useState(temporaryPassword);
  const [reset, setReset] = useState<"no" | "asking" | string>("no");
  const { id, name, email, role, disabledAt, hasAuthenticator } = person;
  const run = async (action: AdminAction, values: object, words: string) => {
    setDone("");
    if (await act(action, { person: id, ...values })) setDone(words);
  };

  if (reset === "asking") {
    return (
      <Dialog title={`Reset the password of ${name}`} onClose={onClose}>
        <Form busy={busy} problem={problem} button="Reset password" onSubmit={async (values) => (await act("reset-password", { person: id, ...values })) && setReset(values.password)}>
          <p>This signs them out everywhere. They choose their own password the next time they sign in.</p>
          <TemporaryPassword password={password} />
        </Form>
      </Dialog>
    );
  }
  if (reset !== "no") {
    return (
      <Dialog title="The password was reset" onClose={onClose}>
        <SendThis name={name} email={email} password={reset} onClose={onClose} />
      </Dialog>
    );
  }
  return (
    <Dialog title={name} onClose={onClose}>
      <Form busy={busy} problem={problem} button="Save name and email" onSubmit={(values) => void run("edit-person", values, "Saved.")}>
        <TextField label="Name" name="name" defaultValue={name} maxLength={120} required />
        <TextField label="Email" name="email" type="email" defaultValue={email} autoCapitalize="none" maxLength={254} required help="This is what they sign in with." />
      </Form>
      <p role="status">{done}</p>
      {isMe ? (
        <p className="note">This is you. Change your password on the Account page. Another admin has to change your access.</p>
      ) : (
        <ul className="actions">
          <Action label="Reset password" about="Give them a new temporary password." busy={busy} onRun={() => setReset("asking")} />
          <Action label="Sign out now" about="Ends their sessions on every device, right away." busy={busy} onRun={() => void run("sign-out", {}, "Signed out everywhere.")} />
          {disabledAt ? (
            <Action label="Enable" about="Let them sign in again." busy={busy} onRun={() => void run("disable-person", { disable: false }, "Enabled.")} />
          ) : (
            <Action label="Disable" about="Lock them out until you enable them again. Nothing is deleted." busy={busy} onRun={() => void run("disable-person", { disable: true }, "Disabled and signed out.")} />
          )}
          {role === "admin" ? (
            <Action label="Take admin away" about="They keep their own account." busy={busy} onRun={() => void run("set-role", { role: "student" }, "Not an admin any more.")} />
          ) : (
            <Action label="Make admin" about="They can use this page and manage everyone." sure={`Give ${name} control over every account?`} busy={busy} onRun={() => void run("set-role", { role: "admin" }, "Now an admin.")} />
          )}
          {hasAuthenticator && (
            <Action label="Reset authenticator" about="For a lost or new phone. They set up the app again at the next sign-in." busy={busy} onRun={() => void run("reset-authenticator", {}, "They set up a new app at the next sign-in.")} />
          )}
          <Action
            label="Remove"
            about="Deletes their login. The company keeps its houses."
            sure={`Remove ${name}? They lose access right away, and this cannot be undone.`}
            busy={busy}
            onRun={async () => (await act("remove-person", { person: id })) && onClose()}
          />
        </ul>
      )}
    </Dialog>
  );
}

export function ManageCompany({ company, onClose }: { company: AdminCompany; onClose: () => void }) {
  const { act, busy, problem } = useAdmin();
  const { id, name, disabledAt, deletedAt } = company;
  const [removing, setRemoving] = useState(false);
  const run = async (action: AdminAction, values = {}) => (await act(action, { company: id, ...values })) && onClose();

  if (deletedAt) {
    return (
      <Dialog title={name} onClose={onClose}>
        <Form busy={busy} problem={problem} button="Restore company" onSubmit={() => void run("restore-company")}>
          <p>Everyone in it can sign in again, and all of its houses and files come back.</p>
        </Form>
      </Dialog>
    );
  }
  if (removing) {
    return (
      <Dialog title={`Delete ${name}?`} onClose={onClose}>
        <Form busy={busy} problem={problem} button="Delete company" danger onSubmit={(values) => void run("delete-company", values)}>
          <p>
            Everyone in it is signed out right away. You can restore it for {DAYS_TO_RESTORE} days. After that its deals and files are deleted for good.
          </p>
          <TextField label={`Type "${name}" to confirm`} name="typedName" maxLength={120} required />
        </Form>
      </Dialog>
    );
  }
  return (
    <Dialog title={name} onClose={onClose}>
      <Form busy={busy} problem={problem} button="Save name" onSubmit={(values) => void run("rename-company", values)}>
        <TextField label="Company name" name="name" defaultValue={name} maxLength={120} required />
      </Form>
      <ul className="actions">
        {disabledAt ? (
          <Action label="Enable" about="Let everyone in it sign in again." busy={busy} onRun={() => void run("disable-company", { disable: false })} />
        ) : (
          <Action label="Disable" about="Lock everyone in it out until you enable it again. Nothing is deleted." busy={busy} onRun={() => void run("disable-company", { disable: true })} />
        )}
        <Action label="Delete" about={`You can restore it for ${DAYS_TO_RESTORE} days.`} busy={busy} onRun={() => setRemoving(true)} />
      </ul>
    </Dialog>
  );
}
