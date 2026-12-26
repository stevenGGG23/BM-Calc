import { Suspense, type ReactNode } from "react";
import { nextStep, type Person } from "@/lib/person";
import { ImportOffer } from "./import-offer";
import { SessionWatch } from "./session-watch";
import { SiteFooter } from "./site-footer";
import { SiteHeader } from "./site-header";

/** The header and footer around every page. Someone who is not signed in gets the logo and no way further in. */
export function SiteFrame({ person, children }: { person: Person | null; children: ReactNode }) {
  const signedIn = person !== null && nextStep(person) === "ready";
  return (
    <>
      <Suspense>
        <SiteHeader signedIn={signedIn} admin={signedIn && person.role === "admin"} />
      </Suspense>
      {signedIn && (
        <>
          <SessionWatch person={person.id} />
          <ImportOffer person={person.id} company={person.company.name} />
        </>
      )}
      <main id="main" tabIndex={-1}>
        {children}
      </main>
      <SiteFooter signedIn={signedIn} />
    </>
  );
}
