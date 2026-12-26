"use client";

/** Shown in place of a page that breaks, or when the database cannot be reached. */
export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  return (
    <main id="main" className="shell message-page" role="alert">
      <h1>This page could not load</h1>
      <p>The site could not reach its database. What you typed is safe. Check your connection and try again in a minute.</p>
      <div className="button-row">
        <button type="button" className="button button-main" onClick={() => retry()}>
          Try again
        </button>
      </div>
    </main>
  );
}
