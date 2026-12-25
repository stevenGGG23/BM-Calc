"use client";

import { Calculator, Hammer, KeyRound, Wallet } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { brand } from "@/config/brand";
import { calculators } from "@/config/calculators";

const icons = { flip: Calculator, rehab: Hammer, cash: KeyRound, oop: Wallet };

export function SiteHeader() {
  const pathname = usePathname();
  return (
    <header className="site-header">
      <div className="wrap">
        <Link href="/" className="site-logo" aria-label={`${brand.name}, home`}>
          {/* eslint-disable-next-line @next/next/no-img-element -- small SVG files gain nothing from next/image */}
          <img src={brand.logo.horizontal} alt="" width={brand.logo.width} height={brand.logo.height} />
        </Link>
        <nav className="switcher" aria-label="Calculators">
          {calculators.map(({ id, path, label, more }) => {
            const Icon = icons[id];
            return (
              <Link key={id} href={path} aria-current={path === pathname ? "page" : undefined}>
                <Icon aria-hidden size={18} />
                <span>
                  {label}
                  {more && <span className="switcher-more">{more}</span>}
                </span>
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
