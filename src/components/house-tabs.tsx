"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { saveNow } from "@/lib/storage";

/** The two sides of one house. The numbers are saved before leaving them, so Expenses never opens a house that is not there yet. */
export function HouseTabs({ house, current }: { house: string; current: "deal" | "expenses" }) {
  const router = useRouter();
  const expenses = `/houses/${house}/expenses`;
  return (
    <nav className="house-tabs" aria-label="This house">
      <Link href={`/?house=${house}`} prefetch={false} aria-current={current === "deal" ? "page" : undefined}>
        Deal
      </Link>
      <Link
        href={expenses}
        prefetch={false}
        aria-current={current === "expenses" ? "page" : undefined}
        onNavigate={(event) => {
          event.preventDefault();
          void saveNow().then((done) => done && router.push(expenses));
        }}
      >
        Expenses
      </Link>
    </nav>
  );
}
