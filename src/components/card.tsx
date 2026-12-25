import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import type { TermId } from "@/config/terms";
import { InfoTip } from "./info-tip";

/** A white card with an icon and a heading. Everything that belongs together goes in one. */
export function Card({
  title,
  icon: Icon,
  term,
  children,
}: {
  title: string;
  icon: LucideIcon;
  /** Adds an "i" button that explains the heading. */
  term?: TermId;
  children: ReactNode;
}) {
  return (
    <section className="card">
      <div className="card-top">
        <Icon aria-hidden size={20} />
        <h2>{title}</h2>
        {term && <InfoTip term={term} />}
      </div>
      {children}
    </section>
  );
}
