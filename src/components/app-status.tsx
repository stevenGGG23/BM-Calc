"use client";

import { useEffect, useState } from "react";
import { siteVersion } from "@/config/version";
import { retrySave, useApp } from "@/lib/store";

const HOUR = 60 * 60 * 1000;

function versionOf(worker: ServiceWorker): Promise<string> {
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = ({ data }) => resolve(data);
    worker.postMessage("which-version", [port2]);
  });
}

/**
 * Turns on offline use, and returns a function that switches to a newer version of the site when one has
 * finished downloading. Typed work is saved as it is typed, so the reload loses nothing.
 */
function useSiteUpdate(): (() => void) | null {
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    const { serviceWorker } = navigator;
    let inCharge = serviceWorker.controller;
    let registration: ServiceWorkerRegistration | undefined;
    let lastCheck = Date.now();
    let upToDate = false;

    const onDownloaded = async (worker: ServiceWorker) => {
      // A page opened since the new version went live already is the new version. Only its offline copy has to switch.
      upToDate = (await versionOf(worker)) === siteVersion;
      if (upToDate) worker.postMessage("use-new-version");
      else setWaiting(worker);
    };
    const onSwitch = () => {
      // The first version to take charge replaces nothing, so there is nothing to reload for.
      const replaced = inCharge !== null;
      inCharge = serviceWorker.controller;
      if (replaced && !upToDate) window.location.reload();
    };
    const checkForUpdate = () => {
      if (document.visibilityState !== "visible" || Date.now() - lastCheck < HOUR) return;
      lastCheck = Date.now();
      registration?.update().catch(() => {});
    };

    serviceWorker
      .register("/sw.js", { updateViaCache: "none" })
      .then((found) => {
        registration = found;
        if (found.waiting && serviceWorker.controller) onDownloaded(found.waiting);
        found.addEventListener("updatefound", () => {
          const next = found.installing;
          next?.addEventListener("statechange", () => {
            if (next.state === "installed" && serviceWorker.controller) onDownloaded(next);
          });
        });
      })
      .catch(() => {
        // Offline use is a bonus. Everything else works without it.
      });

    serviceWorker.addEventListener("controllerchange", onSwitch);
    document.addEventListener("visibilitychange", checkForUpdate);
    return () => {
      serviceWorker.removeEventListener("controllerchange", onSwitch);
      document.removeEventListener("visibilitychange", checkForUpdate);
    };
  }, []);

  return waiting && (() => waiting.postMessage("use-new-version"));
}

/** Messages that matter on every page: saving failed, or a new version is ready. */
export function AppStatus() {
  const problem = useApp((app) => app.problem);
  const update = useSiteUpdate();
  return (
    <>
      {problem && (
        <div className="banner is-error" role="alert">
          <div className="wrap">
            <p>
              <strong>Your numbers are not being saved.</strong>{" "}
              {problem === "full"
                ? "This browser is out of storage space."
                : "This browser is blocking saved data, often because of private browsing."}{" "}
              They stay until you close this page. Download the PDF to keep them.
            </p>
            <button type="button" className="button" onClick={retrySave}>
              Try again
            </button>
          </div>
        </div>
      )}
      {update && (
        <div className="banner" role="status">
          <div className="wrap">
            <p>A newer version of this site is ready. Your numbers stay as they are.</p>
            <button type="button" className="button" onClick={update}>
              Update now
            </button>
          </div>
        </div>
      )}
    </>
  );
}
