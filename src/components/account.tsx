"use client";

import { LogOut, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { SHORTEST_PASSWORD } from "@/lib/person";
import { ask, saveNow } from "@/lib/storage";
import { Dialog, Form, PasswordField, useSend } from "./form";

async function signOut() {
  await ask("/api/sign-out", "POST", {});
   
  window.location.replace("/sign-in");
}

export function SignOutButton() {
  const [state, setState] = useState<"ready" | "working" | "unsaved" | "failed">("ready");
  const leave = () => {
    setState("working");
    signOut().catch(() => setState("failed"));
  };
  return (
    <>
      <button
        type="button"
        className="button"
        disabled={state === "working"}
        onClick={async () => {
          setState("working");
          if (await saveNow()) leave();
          else setState("unsaved");
        }}
      >
        <LogOut aria-hidden size={18} />
        Sign out
      </button>
      {state === "failed" && (
        <p className="field-error" role="alert">
          There is no connection, so you are still signed in. Try again in a moment.
        </p>
      )}
      {state === "unsaved" && (
        <Dialog title="Some numbers are not saved yet" onClose={() => setState("ready")}>
          <p>There is no connection. They stay on this device and are saved the next time you sign in here.</p>
          <div className="button-row">
            <button type="button" className="button button-main" onClick={() => setState("ready")}>
              Stay signed in
            </button>
            <button type="button" className="button" onClick={leave}>
              Sign out anyway
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}

export function ChangePassword() {
  const { busy, problem, send } = useSend();
  const [changed, setChanged] = useState(0);
  return (
    <>
      <Form
        key={changed}
        busy={busy}
        problem={problem}
        button="Change password"
        onSubmit={async (values) => (await send("/api/password", "POST", values)) && setChanged(changed + 1)}
      >
        <PasswordField label="Current password" name="current" autoComplete="current-password" required />
        <PasswordField label="New password" name="password" autoComplete="new-password" required help={`At least ${SHORTEST_PASSWORD} characters.`} />
      </Form>
      <p role="status">{changed > 0 && "Your password was changed. Your other devices were signed out."}</p>
    </>
  );
}

export function AdminLink() {
  return (
    <Link href="/admin" prefetch={false} className="button">
      <ShieldCheck aria-hidden size={18} />
      Admin page
    </Link>
  );
}
