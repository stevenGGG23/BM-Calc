import "server-only";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { nextStep, type Person } from "@/lib/person";
import { asPerson } from "./supabase";

/** Thrown when Supabase cannot be reached, so nobody is told to sign in again because of a bad connection. */
export class Unreachable extends Error {}

/**
 * Who is asking. The database looks up their session, their account and their company every time, so someone
 * who was signed out, disabled or removed is nobody here from that moment on.
 */
export const getPerson = cache(async (): Promise<Person | null> => {
  const jar = await cookies();
  if (!jar.getAll().some(({ name }) => name === "session" || name.startsWith("session."))) return null;
  const { data, error, status } = await (await asPerson()).rpc("my_session");
  if (!error) return data as Person | null;
  // The token is too old or was made by another project. Either way, nobody is signed in.
  if (status === 401 || status === 403) return null;
  throw new Unreachable(error.message);
});

/** Every page calls this first. Anyone who is not signed in all the way goes to the sign-in page and comes back after. */
export async function requirePerson(): Promise<Person> {
  const person = await getPerson();
  if (person && nextStep(person) === "ready") return person;
  const path = (await headers()).get("x-path") ?? "/";
  redirect(`/sign-in?next=${encodeURIComponent(path)}`);
}

/** Students get the same answer as for a page that does not exist. */
export async function requireAdmin(): Promise<Person> {
  const person = await requirePerson();
  if (person.role !== "admin") notFound();
  return person;
}
