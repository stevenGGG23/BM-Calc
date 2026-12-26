export type Role = "student" | "admin";

/** Someone with a session, though maybe not all the way signed in yet. */
export interface Person {
  id: string;
  name: string;
  email: string;
  role: Role;
  company: { id: string; name: string };
  mustChoosePassword: boolean;
}

export type Step = "sign-in" | "password" | "ready";

/** What is left to do before they are signed in. */
export function nextStep(person: Person | null): Step {
  if (!person) return "sign-in";
  return person.mustChoosePassword ? "password" : "ready";
}

export const SHORTEST_PASSWORD = 12;
/** Supabase Auth reads no further than this, so anything longer would only look stronger. */
const LONGEST_PASSWORD = 72;

/** What is wrong with the length or letters of a password. The server also looks for common ones and names. */
export function passwordProblem(password: string): string | null {
  if (password.length < SHORTEST_PASSWORD) return `Use at least ${SHORTEST_PASSWORD} characters.`;
  if (new TextEncoder().encode(password).length > LONGEST_PASSWORD) return "Use a shorter password.";
  if (new Set(password).size < 4) return "Mix in more different letters or numbers.";
  return null;
}

/** Only addresses on this site, so a link cannot send someone elsewhere after they sign in. */
export function safePath(path: unknown): string {
  return typeof path === "string" && /^\/(?![/\\])[^\s\\]*$/.test(path) && !path.startsWith("/sign-in") && !path.startsWith("/api") ? path : "/";
}
