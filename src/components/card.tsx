import type { LucideIcon } from "lucide-react";
import { isValidElement, type ReactNode } from "react";
import type { TermId } from "@/config/terms";
import { InfoTip } from "./info-tip";

/** A white card with an icon and a heading. Everything that belongs together goes in one. */
export function Card({
  title,
  icon,
  term,
  children,
}: {
  title: string;
  /** Pages made on the server pass a finished icon, because a component cannot be sent to the browser. */
  icon: LucideIcon | ReactNode;
  /** Adds an "i" button that explains the heading. */
  term?: TermId;
  children: ReactNode;
}) {
  const Icon = icon as LucideIcon;
  return (
    <section className="card">
      <div className="card-top">
        {isValidElement(icon) ? icon : <Icon aria-hidden size={20} />}
        <h2>{title}</h2>
        {term && <InfoTip term={term} />}
      </div>
      {children}
    </section>
  );
}
