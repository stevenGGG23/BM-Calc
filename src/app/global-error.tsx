"use client";

import { brand } from "@/config/brand";

/** The last resort, for when the page frame itself breaks. It cannot use the site's styles, so it has its own. */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  const button = {
    minHeight: 48, padding: "0 24px", borderRadius: 24, border: "2px solid #101012", font: "inherit", fontWeight: 600, cursor: "pointer",
  } as const;
  return (
    <html lang="en">
      <body style={{ margin: 0, minHeight: "100vh", display: "grid", placeItems: "center", background: "#f5f4f0", color: "#101012", font: "16px/1.5 Arial, sans-serif" }}>
        <title>{`Something went wrong | ${brand.name}`}</title>
        <main role="alert" style={{ maxWidth: 480, padding: 24, textAlign: "center" }}>
          <p style={{ fontWeight: 700 }}>{brand.name}</p>
          <h1 style={{ fontSize: 28 }}>Something went wrong</h1>
          <p>Your numbers are still saved in this browser.</p>
          <p style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 12 }}>
            <button type="button" onClick={() => retry()} style={{ ...button, background: "#f2aa3b", borderColor: "#f2aa3b", color: "#101012" }}>
              Try again
            </button>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- a full page load, because the app itself broke */}
            <a href="/" style={{ ...button, display: "grid", placeItems: "center", textDecoration: "none", color: "#101012" }}>
              Go to the home page
            </a>
          </p>
        </main>
      </body>
    </html>
  );
}
