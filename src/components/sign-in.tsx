"use client";

import { useEffect, useRef, useState } from "react";
import { SHORTEST_PASSWORD, type Step } from "@/lib/person";
import { Form, PasswordField, TextField, useSend } from "./form";

/** A full page load, so the server decides what comes next and nothing is left over from before. */
function go(path: string) {
  window.location.assign(path);
}

const titles: Record<Exclude<Step, "ready">, string> = {
  "sign-in": "Sign in",
  code: "Enter your code",
  password: "Choose your own password",
  authenticator: "Set up your authenticator app",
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

function CodeField() {
  return <TextField label="6-digit code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} required />;
}

function Code({ onDone }: { onDone: () => void }) {
  const { busy, problem, send } = useSend();
  return (
    <Form busy={busy} problem={problem} button="Continue" onSubmit={async (values) => (await send("/api/sign-in/code", "POST", values)) && onDone()}>
      <p>Open the authenticator app on your phone and type the code it shows for this site.</p>
      <CodeField />
    </Form>
  );
}

function NewPassword({ onDone }: { onDone: () => void }) {
  const { busy, problem, send } = useSend();
  return (
    <Form busy={busy} problem={problem} button="Save password" onSubmit={async (values) => (await send("/api/password", "POST", values)) && onDone()}>
      <p>Your admin gave you a temporary password. Pick one that only you know.</p>
      <PasswordField label="New password" name="password" autoComplete="new-password" required help={`At least ${SHORTEST_PASSWORD} characters. Three or four words together work well.`} />
    </Form>
  );
}

function Authenticator({ onDone }: { onDone: () => void }) {
  const { busy, problem, send } = useSend();
  const [setup, setSetup] = useState<{ picture: string; key: string } | null>(null);
  const asked = useRef(false);
  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    void send<{ picture: string; key: string }>("/api/sign-in/authenticator", "POST", {}).then(setSetup);
  }, [send]);
  return (
    <Form busy={busy} problem={problem} button="Finish" onSubmit={async (values) => (await send("/api/sign-in/code", "POST", values)) && onDone()}>
      <p>Admins sign in with a code from their phone as well as a password.</p>
      <ol className="steps">
        <li>Install an authenticator app, such as Google Authenticator or Microsoft Authenticator.</li>
        <li>
          In the app, add an account and scan this picture.
          {/* eslint-disable-next-line @next/next/no-img-element -- made for this one person, a moment ago */}
          {setup && <img className="qr" src={setup.picture} alt="Code to scan with your authenticator app" width={200} height={200} />}
          {setup && (
            <details className="more">
              <summary>On your phone, or cannot scan it?</summary>
              <p>
                Type this key into the app instead: <code className="key">{setup.key.replace(/(.{4})/g, "$1 ").trim()}</code>
              </p>
            </details>
          )}
        </li>
        <li>Type the code the app shows.</li>
      </ol>
      <CodeField />
    </Form>
  );
}

const forms = { "sign-in": Start, code: Code, password: NewPassword, authenticator: Authenticator };

export function SignIn({ step, next, ended, name }: { step: Exclude<Step, "ready">; next: string; ended: boolean; name?: string }) {
  const Current = forms[step];
  return (
    <div className="shell sign-in">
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
  );
}
