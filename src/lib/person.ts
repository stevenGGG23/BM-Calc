export type Role = "student" | "admin";

/** Someone with a session, though maybe not all the way signed in yet. */
export interface Person {
  id: string;
  name: string;
  email: string;
  role: Role;
  company: { id: string; name: string };
  mustChoosePassword: boolean;
  hasAuthenticator: boolean;
  gaveCode: boolean;
}

export type Step = "sign-in" | "code" | "password" | "authenticator" | "ready";

/** What is left to do before they are signed in. An admin with a new password still gives a code first. */
export function nextStep(person: Person | null): Step {
  if (!person) return "sign-in";
  const admin = person.role === "admin";
  if (admin && person.hasAuthenticator && !person.gaveCode) return "code";
  if (person.mustChoosePassword) return "password";
  if (admin && !person.hasAuthenticator) return "authenticator";
  return "ready";
}

export const SHORTEST_PASSWORD = 10;
/** Supabase Auth reads no further than this, so anything longer would only look stronger. */
const LONGEST_PASSWORD = 72;

/** What is wrong with a new password, or null when it is fine. */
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
