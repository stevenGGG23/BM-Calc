"use client";

import { Calculator, CircleUser, Hammer, House, KeyRound, ShieldCheck, Users, Wallet } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { brand } from "@/config/brand";
import { calculators } from "@/config/calculators";
import { CalculatorLink } from "./calculator-link";

const icons = { flip: Calculator, rehab: Hammer, cash: KeyRound, oop: Wallet };
const places = [
  { path: "/houses", label: "Houses", icon: House },
  { path: "/contacts", label: "Subs", icon: Users },
  { path: "/admin", label: "Admin", icon: ShieldCheck },
  { path: "/account", label: "Account", icon: CircleUser },
];

export function SiteHeader({ signedIn, admin }: { signedIn: boolean; admin: boolean }) {
  const pathname = usePathname();
  const current = (path: string) => (path === pathname ? "page" : undefined);
  // A phone only shows the calculators where they are used.
  const calculating = calculators.some(({ path }) => path === pathname);
  return (
    <header className={calculating ? "site-header" : "site-header is-quiet"}>
      <div className="wrap">
        <Link href={signedIn ? "/" : "/sign-in"} prefetch={false} className="site-logo" aria-label={`${brand.name}, home`}>
          {/* eslint-disable-next-line @next/next/no-img-element -- small SVG files gain nothing from next/image */}
          <img src={brand.logo.horizontal} alt="" width={brand.logo.width} height={brand.logo.height} />
        </Link>
        {signedIn && (
          <>
            <nav className="switcher" aria-label="Calculators">
              {calculators.map(({ id, path, label, more }) => {
                const Icon = icons[id];
                return (
                  <CalculatorLink key={id} path={path} aria-current={current(path)}>
                    <Icon aria-hidden size={18} />
                    <span>
                      {label}
                      {more && <span className="switcher-more">{more}</span>}
                    </span>
                  </CalculatorLink>
                );
              })}
            </nav>
            <nav className="places" aria-label="Your account">
              {places
                .filter(({ path }) => admin || path !== "/admin")
                .map(({ path, label, icon: Icon }) => (
                  <Link key={path} href={path} prefetch={false} aria-current={current(path)} className={path === "/admin" ? "places-admin" : path === "/contacts" ? "places-contacts" : undefined}>
                    <Icon aria-hidden size={18} />
                    {label}
                  </Link>
                ))}
            </nav>
          </>
        )}
      </div>
    </header>
  );
}
