import "server-only";
import type { PostgrestError } from "@supabase/supabase-js";
import { nextStep, type Person, type Step } from "@/lib/person";
import { getPerson, Unreachable } from "./session";

/** Something the person can be told about, in these words. */
export class Problem extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

const LONGEST_BODY = 100_000;
type Body = Record<string, unknown>;

async function readBody(request: Request): Promise<Body> {
  const text = await request.text();
  if (text.length > LONGEST_BODY) throw new Problem("That is too much to save at once.", 413);
  try {
    const body: unknown = JSON.parse(text || "{}");
    if (typeof body === "object" && body !== null && !Array.isArray(body)) return body as Body;
  } catch {
    // Falls through to the same answer.
  }
  throw new Problem("The site did not understand that. Refresh the page and try again.");
}

/** Browsers always say which site a change came from, so another site cannot act for someone who is signed in here. */
function cameFromHere(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin || !URL.canParse(origin)) return false;
  const { host } = new URL(origin);
  return host === request.headers.get("host") || host === request.headers.get("x-forwarded-host");
}

/** An address without an id in it comes with no params at all. */
interface Context {
  params?: Promise<{ id?: string }>;
}

interface Input {
  request: Request;
  body: Body;
  /** The last part of the address, for addresses that end in an id. */
  id: string;
}
type Answer<Extra> = (input: Input & Extra) => Promise<unknown>;

const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

async function answer(request: Request, context: Context, handle: Answer<object>): Promise<Response> {
  try {
    const changes = request.method !== "GET";
    if (changes && !cameFromHere(request)) throw new Problem("This request did not come from the site.", 403);
    const id = (await context.params)?.id ?? "";
    const result = await handle({ request, id, body: changes ? await readBody(request) : {} });
    return result instanceof Response ? result : reply(result ?? { ok: true });
  } catch (error) {
    if (error instanceof Problem) return reply({ problem: error.message }, error.status);
    if (error instanceof Unreachable) return reply({ problem: "The database cannot be reached right now. Try again in a minute." }, 503);
    console.error(`${request.method} ${new URL(request.url).pathname} failed:`, error instanceof Error ? error.message : "unknown error");
    return reply({ problem: "Something went wrong. Try again." }, 500);
  }
}

type Handler = (request: Request, context: Context) => Promise<Response>;

/** For the sign-in form, the one thing that works without a session. */
export const forAnyone =
  (handle: Answer<object>): Handler =>
  (request, context) =>
    answer(request, context, handle);

/** For someone at one of these steps of signing in. Everything the site does for people says "ready". */
export const forPerson =
  (steps: Step[], handle: Answer<{ person: Person }>): Handler =>
  (request, context) =>
    answer(request, context, async (input) => {
      const person = await getPerson();
      if (!person || !steps.includes(nextStep(person))) throw new Problem("Sign in to continue.", 401);
      return handle({ ...input, person });
    });

export const forAdmin = (handle: Answer<{ person: Person }>): Handler =>
  forPerson(["ready"], async (input) => {
    if (input.person.role !== "admin") throw new Problem("Only admins can do this.", 403);
    return handle(input);
  });

interface Result {
  data: unknown;
  error: PostgrestError | null;
  status: number;
}
type Found<R extends Result> = Extract<R, { error: null }>["data"];

/** The answer from the database, with its refusals turned into words for the person. */
export async function run<R extends Result>(call: PromiseLike<R>): Promise<Found<R>> {
  const { data, error, status } = await call;
  if (!error) return data as Found<R>;
  if (error.code === "P0001") throw new Problem(error.message);
  if (error.code === "23505") throw new Problem("That name is already in the list.");
  if (error.code === "23514" || error.code === "22P02") throw new Problem("Something is missing or too long. Check it and try again.");
  if (error.code === "42501" || status === 401) throw new Problem(error.message.startsWith("Only") ? error.message : "You cannot do that.", 403);
  if (status === 0 || status >= 500) throw new Unreachable(error.message);
  throw new Error(`${error.code} ${error.message}`);
}

export const text = (value: unknown, longest = 120): string => (typeof value === "string" ? value.trim().slice(0, longest) : "");

export function id(value: unknown): string {
  if (typeof value === "string" && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value)) return value;
  throw new Problem("That was not found.", 404);
}
