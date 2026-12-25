"use client";

import { startOver } from "@/lib/store";

/** Shown in place of a calculator that breaks. The header, footer and saved numbers are not affected. */
export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  return (
    <div className="shell message-page" role="alert">
      <h1>Something went wrong</h1>
      <p>Your numbers are still saved in this browser. Try again first. If that does not help, start over with a blank calculator.</p>
      <div className="button-row">
        <button type="button" className="button button-main" onClick={() => retry()}>
          Try again
        </button>
        <button
          type="button"
          className="button"
          onClick={() => {
            startOver();
            retry();
          }}
        >
          Start over
        </button>
      </div>
    </div>
  );
}
