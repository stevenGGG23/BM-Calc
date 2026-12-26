import type { PlanId } from "@/config/plans";
import type { Role } from "./person";

/** What the admin page gets. There are no deals in it, on purpose. */
export interface AdminPerson {
  id: string;
  name: string;
  email: string;
  role: Role;
  disabledAt: string | null;
  mustChoosePassword: boolean;
  lastSignIn: string | null;
  hasAuthenticator: boolean;
}

export interface AdminCompany {
  id: string;
  name: string;
  disabledAt: string | null;
  deletedAt: string | null;
  fileBytes: number;
  people: AdminPerson[];
}

export interface AdminOverview {
  plan: PlanId;
  lastCleanup: string | null;
  databaseBytes: number;
  fileBytes: number;
  companies: AdminCompany[];
}

export interface LogLine {
  id: number;
  at: string;
  who: string;
  what: string;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1_000) return `${bytes} bytes`;
  const [size, unit] = bytes < 1_000_000 ? [bytes / 1_000, "KB"] : bytes < 1_000_000_000 ? [bytes / 1_000_000, "MB"] : [bytes / 1_000_000_000, "GB"];
  return `${size.toLocaleString("en-US", { maximumFractionDigits: size < 10 ? 1 : 0 })} ${unit}`;
}

/** Companies whose name fits the search, or the people in them whose name or email does. */
export function searchCompanies(companies: AdminCompany[], search: string): AdminCompany[] {
  const wanted = search.trim().toLowerCase();
  const fits = (...texts: string[]) => texts.some((text) => text.toLowerCase().includes(wanted));
  return companies.flatMap((company) => {
    if (fits(company.name)) return [company];
    const people = company.people.filter(({ name, email }) => fits(name, email));
    return people.length > 0 ? [{ ...company, people }] : [];
  });
}

/** Easy to read out loud and to type. It leaves out letters and numbers that look alike. */
export function temporaryPassword(): string {
  const letters = "abcdefghjkmnpqrstuvwxyz23456789";
  const picks: string[] = [];
  while (picks.length < 12) {
    // Values past the last full set would make some letters more likely, so they are thrown away.
    const [value] = crypto.getRandomValues(new Uint8Array(1));
    if (value < letters.length * 8) picks.push(letters[value % letters.length]);
  }
  return [0, 4, 8].map((start) => picks.slice(start, start + 4).join("")).join("-");
}
