import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../../src/lib/server/database.types";

/** Test people who talk to the database directly, the way someone would who goes around the site. */
export type Db = SupabaseClient<Database>;

const env = (name: string) => process.env[name] ?? "";

// Tests make and delete people, so they must never reach a real project.
export function onlyLocal() {
  if (!["127.0.0.1", "localhost"].includes(new URL(env("SUPABASE_URL")).hostname)) throw new Error("Tests only run on the database on this computer. Run: npm run use-local-database");
}
function connect(key: string): Db {
  onlyLocal();
  return createClient<Database>(env("SUPABASE_URL"), key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
}

/** The site's secret key. Tests use it only to set things up and to look at what is really there. */
export const site = () => connect(env("SUPABASE_SECRET_KEY"));
/** Someone with the public key and no login. */
export const stranger = () => connect(env("SUPABASE_PUBLISHABLE_KEY"));

/** Runs SQL as the owner of the database, for the few things no key can do, such as moving a date into the past. */
export function sql(query: string): string {
  return execFileSync("docker", ["exec", "-i", "supabase_db_BM-Calc", "psql", "-U", "postgres", "-d", "postgres", "-XAtq", "-v", "ON_ERROR_STOP=1"], { input: query, encoding: "utf8" }).trim();
}

export const password = "quiet-harbor-52";
export const unique = (what: string) => `${what}-${randomUUID().slice(0, 8)}`;

type Answer = { data: unknown; error: { message: string } | null };

export async function must<R extends Answer>(call: PromiseLike<R>): Promise<NonNullable<Extract<R, { error: null }>["data"]>> {
  const { data, error } = await call;
  if (error) throw new Error(error.message);
  return data as NonNullable<Extract<R, { error: null }>["data"]>;
}

export async function addCompany(name = unique("Company")) {
  return must(site().from("companies").insert({ name }).select().single());
}

export interface TestPerson {
  id: string;
  email: string;
  db: Db;
}

export async function signIn(email: string): Promise<Db> {
  const db = stranger();
  await must(db.auth.signInWithPassword({ email, password }));
  return db;
}

/** Someone who has already chosen a password, signed in. */
export async function addPerson(company: string, role: "student" | "admin" = "student", more: { must_choose_password?: boolean; name?: string } = {}): Promise<TestPerson> {
  const email = `${unique("person")}@example.com`;
  const { user } = await must(site().auth.admin.createUser({ email, password, email_confirm: true }));
  const id = user!.id;
  await must(site().from("people").insert({ id, company_id: company, name: more.name ?? "Test Person", role, must_choose_password: more.must_choose_password ?? false }).select());
  return { id, email, db: await signIn(email) };
}

export const newHouse = async (db: Db, address: string) => {
  const [house] = await must(db.rpc("save_house", { house: randomUUID(), changes: { arv: 389_000, address }, is_new: true }));
  return house;
};
