"use client";

import { brand } from "@/config/brand";
import { SHORTEST_PASSWORD, type Step } from "@/lib/person";
import { Form, PasswordField, TextField, useSend } from "./form";

/** A full page load, so the server decides what comes next and nothing is left over from before. */
function go(path: string) {
  window.location.assign(path);
}

const titles: Record<Exclude<Step, "ready">, string> = {
  "sign-in": "Sign in",
  password: "Choose your own password",
};

function Start({ onDone }: { onDone: () => void }) {
  const { busy, problem, send } = useSend();
  return (
    <Form busy={busy} problem={problem} button="Sign in" onSubmit={async (values) => (await send("/api/sign-in", "POST", values)) && onDone()}>
      <TextField label="Email" name="email" type="email" inputMode="email" autoComplete="username" autoCapitalize="none" required />
      <PasswordField label="Password" name="password" autoComplete="current-password" required />
      <details className="more">
        <summary>Forgot password?</summary>
        <p>Contact your admin. They can give you a new temporary password.</p>
      </details>
    </Form>
  );
}

function NewPassword({ onDone }: { onDone: () => void }) {
  const { busy, problem, send } = useSend();
  return (
    <Form busy={busy} problem={problem} button="Save password" onSubmit={async (values) => (await send("/api/password", "POST", values)) && onDone()}>
      <p>Your admin gave you a temporary password. Pick one that only you know.</p>
      <PasswordField label="New password" name="password" autoComplete="new-password" required help={`At least ${SHORTEST_PASSWORD} characters. Three or four words together work well. No names or email addresses.`} />
    </Form>
  );
}

const forms = { "sign-in": Start, password: NewPassword };

export function SignIn({ step, next, ended, name }: { step: Exclude<Step, "ready">; next: string; ended: boolean; name?: string }) {
  const Current = forms[step];
  return (
    <div className="shell sign-in">
      <div className="sign-in-photo">
        {/* eslint-disable-next-line @next/next/no-img-element -- one small photo, already in the right size */}
        <img src="/photos/house.webp" alt="" width={771} height={543} fetchPriority="high" />
        <p>
          <strong>{brand.name}</strong>
          House flip calculators and expenses, all in one place
        </p>
      </div>
      <div className="sign-in-form">
        <h1>{titles[step]}</h1>
        {ended && step === "sign-in" && <p className="note">You were signed out. Sign in again to continue.</p>}
        {name && <p>Signed in as {name}.</p>}
        {/* The sign-in page works out what is left to do. When nothing is, it sends them on. */}
        <Current onDone={() => go(`/sign-in?next=${encodeURIComponent(next)}`)} />
        {step !== "sign-in" && (
          <button type="button" className="link-button" onClick={() => void fetch("/api/sign-out", { method: "POST" }).finally(() => go("/sign-in"))}>
            Use a different account
          </button>
        )}
      </div>
    </div>
  );
}
