import "server-only";
import { looksLikeTaxId, NO_TAX_ID, type ContactBook } from "@/lib/contacts";
import { parseDay } from "@/lib/format";
import { id, Problem, run, text } from "./api";
import { asPerson } from "./supabase";

type Db = Awaited<ReturnType<typeof asPerson>>;
type Fields = Record<string, unknown>;

/** The subs and lenders of the person's own company, with the bills of each sub from every house. */
export async function getContacts(): Promise<ContactBook> {
  return (await run((await asPerson()).rpc("contact_book"))) as unknown as ContactBook;
}

function readContact(body: Fields) {
  const contact = {
    name: text(body.name, 120), business: text(body.business, 120), trade: text(body.trade, 60), phone: text(body.phone, 40), email: text(body.email, 200), note: text(body.note, 2000),
  };
  if (!contact.name) throw new Problem("Type a name.");
  if (contact.phone && contact.phone.replace(/\D/g, "").length < 7) throw new Problem("Check the phone number. It is too short.");
  if (contact.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact.email)) throw new Problem("Check the email address.");
  if (Object.values(contact).some(looksLikeTaxId)) throw new Problem(NO_TAX_ID);
  const w9_on = text(body.w9On, 10);
  if (w9_on && !parseDay(w9_on)) throw new Problem("Pick a real date for the W-9.");
  return { ...contact, w9_received: body.w9 === true, w9_on: body.w9 === true && w9_on ? w9_on : null };
}

/** A sub is a name from the bills that someone put in this list, so a sub and a store or sub on a bill are always the same one. */
async function vendorNamed(db: Db, name: string): Promise<string> {
  return id(await run(db.rpc("find_or_add_vendor", { vendor_name: name })));
}

export async function addToSubs(db: Db, name: string): Promise<void> {
  await run(db.from("vendors").update({ is_sub: true }).eq("id", await vendorNamed(db, name)));
}

const changed = (rows: { id: string }[] | null) => {
  if (rows?.length !== 1) throw new Problem("That name is not in your list any more.", 404);
};

export const contactActions = {
  save: async (db: Db, body: Fields) => {
    const { trade, ...contact } = readContact(body);
    if (body.kind === "lender") {
      const lender = { ...contact, loan_type: trade };
      if (body.id) return changed(await run(db.from("lenders").update(lender).eq("id", id(body.id)).select("id")));
      return run(db.from("lenders").insert(lender));
    }
    const { name, ...rest } = contact;
    const sub = { ...rest, trade, is_sub: true };
    if (body.id) return changed(await run(db.from("vendors").update({ ...sub, name }).eq("id", id(body.id)).select("id")));
    const vendor = await vendorNamed(db, name);
    const known = await run(db.from("vendors").select("name, is_sub").eq("id", vendor).maybeSingle());
    if (known?.is_sub) throw new Problem(`${known.name} is already in your list.`);
    // The name stays as the bills have it. Someone who was in the list before keeps what was typed then, unless it is typed again.
    const filled = Object.fromEntries(Object.entries(sub).filter(([, value]) => value)) as Partial<typeof sub>;
    return changed(await run(db.from("vendors").update(filled).eq("id", vendor).select("id")));
  },
  /** Their bills stay. A sub only leaves this list, and a lender can be brought back. */
  remove: async (db: Db, body: Fields) => setListed(db, body, false),
  restore: async (db: Db, body: Fields) => setListed(db, body, true),
} satisfies Record<string, (db: Db, body: Fields) => Promise<unknown>>;
export type ContactAction = keyof typeof contactActions;

async function setListed(db: Db, body: Fields, listed: boolean) {
  if (body.kind === "lender") return changed(await run(db.from("lenders").update({ deleted_at: listed ? null : new Date().toISOString() }).eq("id", id(body.id)).select("id")));
  return changed(await run(db.from("vendors").update({ is_sub: listed }).eq("id", id(body.id)).select("id")));
}
