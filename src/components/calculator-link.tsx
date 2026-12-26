"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import type { ComponentProps } from "react";
import { calculators } from "@/config/calculators";

export const isCalculator = (path: string) => calculators.some((calculator) => calculator.path === path);

const withHouse = (path: string, house: string | null) => (house ? `${path}?house=${house}` : path);

/** Switches between calculators without asking the server, so it is instant even with a weak signal. */
export function openCalculator(path: string) {
  window.history.pushState(null, "", withHouse(path, new URLSearchParams(window.location.search).get("house")));
  window.scrollTo(0, 0);
}

/** A link to a calculator that stays on the same house. */
export function CalculatorLink({ path, ...props }: Omit<ComponentProps<typeof Link>, "href" | "onNavigate"> & { path: string }) {
  const from = usePathname();
  const house = useSearchParams().get("house");
  return (
    <Link
      href={withHouse(path, house)}
      prefetch={false}
      onNavigate={(event) => {
        if (!isCalculator(from)) return;
        event.preventDefault();
        openCalculator(path);
      }}
      {...props}
    />
  );
}
