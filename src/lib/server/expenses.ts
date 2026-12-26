import "server-only";
import { MOST_CENTS } from "@/lib/cents";
import { jobStatuses, methods, type Book } from "@/lib/expenses";
import { parseDay } from "@/lib/format";
import { id, Problem, run, text } from "./api";
import { addToSubs } from "./contacts";
import { asPerson, asSite } from "./supabase";

export const BUCKET = "receipts";
/** Undo is on screen for a few seconds. After that the page asks for the files to go. */
const UNDO_IS_OVER = "5 seconds";

type Fields = Record<string, unknown>;
type Db = Awaited<ReturnType<typeof asPerson>>;

const fields = (value: unknown): Fields => (typeof value === "object" && value !== null ? (value as Fields) : {});

function cents(value: unknown): number {
  if (Number.isSafeInteger(value) && (value as number) >= 0 && (value as number) <= MOST_CENTS) return value as number;
  throw new Problem("Check the amounts. One of them is missing or too large.");
}
const centsOrNone = (value: unknown) => (value === null || value === undefined ? null : cents(value));

function day(value: unknown): string {
  const found = text(value, 10);
  const date = parseDay(found);
  if (date && date.getFullYear() >= 2000 && date.getFullYear() < 2100) return found;
  throw new Problem("Check the dates. One of them is not a real day.");
}

function drawNumber(value: unknown): number {
  if (Number.isInteger(value) && (value as number) >= 1 && (value as number) <= 99) return value as number;
  throw new Problem("Draw numbers go from 1 to 99.");
}

const oneOf = <T extends string>(value: unknown, list: readonly T[], otherwise: T): T => list.find((each) => each === value) ?? otherwise;

function readPayment(value: unknown, refund: boolean) {
  const payment = fields(value);
  const amount = cents(payment.cents);
  if (amount === 0) throw new Problem("Every payment needs an amount.");
  const method = oneOf(payment.method, methods, "Other");
  const detail = method === "Check" || method === "Card" || method === "Other" ? text(payment.detail, 40) : "";
  if (detail.replace(/\D/g, "").length >= 12) throw new Problem("Never type a full card number. A nickname, such as Blue card, is enough.");
  return {
    id: id(payment.id), refund, received: !refund || payment.received === true, date: day(payment.date), cents: amount, method, detail,
    draw: payment.draw === null || payment.draw === undefined ? null : drawNumber(payment.draw), note: text(payment.note, 500),
  };
}

function readBill(value: unknown) {
  const bill = fields(value);
  const list = (rows: unknown) => (Array.isArray(rows) ? rows : []);
  const payments = [...list(bill.payments).map((each) => readPayment(each, false)), ...list(bill.refunds).map((each) => readPayment(each, true))];
  if (payments.length > 200) throw new Problem("That is too many payments for one bill.");
  const total = cents(bill.cents);
  if (payments.filter(({ refund }) => refund).reduce((sum, each) => sum + each.cents, 0) > total) throw new Problem("The returns add up to more than the bill.");
  return {
    id: id(bill.id), revision: Number.isInteger(bill.revision) ? (bill.revision as number) : 0, date: day(bill.date), vendorName: text(bill.vendorName, 120),
    description: text(bill.description, 500), cents: total, category: bill.category ? id(bill.category) : null,
    status: oneOf(bill.status, jobStatuses, "Not started"), note: text(bill.note, 2000), payments,
  };
}

/** Null when there is no such house, it was deleted, or it belongs to another company. */
export async function getBook(house: string): Promise<Book | null> {
  return (await run((await asPerson()).rpc("expense_book", { house }))) as Book | null;
}

function name(value: unknown, longest: number): string {
  const found = text(value, longest);
  if (!found) throw new Problem("Type a name.");
  return found;
}

/** Everything the Expenses tab can change. Each runs with the person's own rights, so it only ever reaches their company. */
export const expenseActions = {
  "save-bill": async (db: Db, house: string, body: Fields) => {
    const bill = readBill(body.bill);
    await run(db.rpc("save_bill", { house, bill, save: id(body.save) }));
    if (body.asSub === true && bill.vendorName) await addToSubs(db, bill.vendorName);
  },

  /** Takes a bill or receipt off the page. Its file stays until undo is over. */
  delete: async (db: Db, house: string, body: Fields) => setDeleted(db, house, body, new Date().toISOString()),
  undelete: async (db: Db, house: string, body: Fields) => setDeleted(db, house, body, null),
  purge: async (db: Db, house: string, body: Fields) => {
    const only_id = id(body.id);
    // Their own rights decide whether this is theirs. Only then does the site remove it for good.
    if (!(await getBook(house))) throw new Problem("That house is not in your list.", 404);
    await removeFiles((await run(asSite().rpc("purge_expenses", { older_than: UNDO_IS_OVER, only_house: house, only_id }))).map(({ path }) => path));
  },

  "set-budget": async (db: Db, house: string, body: Fields) => run(db.from("houses").update({ budget: centsOrNone(body.cents) }).eq("id", house)),

  "set-category-budget": async (db: Db, house: string, body: Fields) => {
    const [category_id, budget] = [id(body.category), centsOrNone(body.cents)];
    if (budget === null) return run(db.from("category_budgets").delete().eq("house_id", house).eq("category_id", category_id));
    return run(db.from("category_budgets").upsert({ house_id: house, category_id, budget }));
  },
  "add-category": async (db: Db, _: string, body: Fields) => run(db.from("categories").insert({ name: name(body.name, 60) })),
  "rename-category": async (db: Db, _: string, body: Fields) => run(db.from("categories").update({ name: name(body.name, 60) }).eq("id", id(body.id))),
  "remove-category": async (db: Db, _: string, body: Fields) => run(db.from("categories").delete().eq("id", id(body.id))),

  "rename-vendor": async (db: Db, _: string, body: Fields) => run(db.from("vendors").update({ name: name(body.name, 120) }).eq("id", id(body.id))),
  "merge-vendors": async (db: Db, _: string, body: Fields) => run(db.rpc("merge_vendors", { old_vendor: id(body.from), into_vendor: id(body.into) })),

  "save-draw": async (db: Db, house: string, body: Fields) =>
    run(
      db.from("draws").upsert({
        house_id: house, number: drawNumber(body.number), requested: centsOrNone(body.requested), received: centsOrNone(body.received),
        received_on: body.date ? day(body.date) : null, note: text(body.note, 500),
      }),
    ),
  "remove-draw": async (db: Db, house: string, body: Fields) => run(db.from("draws").delete().eq("house_id", house).eq("number", drawNumber(body.number))),
} satisfies Record<string, (db: Db, house: string, body: Fields) => Promise<unknown>>;

export type ExpenseAction = keyof typeof expenseActions;

async function setDeleted(db: Db, house: string, body: Fields, deleted_at: string | null) {
  const done = await run(db.from(body.kind === "receipt" ? "receipts" : "bills").update({ deleted_at }).eq("house_id", house).eq("id", id(body.id)).select("id"));
  if (done?.length !== 1) throw new Problem(deleted_at ? "It is not in the list any more." : "It is too late to bring this back. It was deleted for good.", 404);
}

/** Stops every change to a house that is deleted or not theirs. */
export async function openHouse(db: Db, house: string): Promise<void> {
  const found = await run(db.from("houses").select("deleted_at").eq("id", house).maybeSingle());
  if (!found) throw new Problem("That house is not in your list.", 404);
  if (found.deleted_at) throw new Problem("This house was deleted. Restore it to work on its expenses.", 423);
}

// ---------------------------------------------------------------- receipts

const extensions: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/heic": "heic", "image/heif": "heif", "application/pdf": "pdf" };

function readReceipt(body: Fields) {
  const type = text(body.type, 40);
  if (!Object.hasOwn(extensions, type)) throw new Problem("Receipts can be JPG, PNG, HEIC or PDF files.");
  return { id: id(body.id), house_id: id(body.house), bill_id: id(body.bill), type, name: text(body.name, 200) || `receipt.${extensions[type]}` };
}

async function pathOf(db: Db, { id: receipt, house_id, bill_id, type }: ReturnType<typeof readReceipt>): Promise<string> {
  await openHouse(db, house_id);
  const bill = await run(db.from("bills").select("company_id").eq("id", bill_id).eq("house_id", house_id).is("deleted_at", null).maybeSingle());
  if (!bill) throw new Problem("That bill is not in your list any more.", 404);
  return `${bill.company_id}/${house_id}/${receipt}.${extensions[type]}`;
}

/** Where the browser may send one file, for a short time. The file goes straight to storage and not through the site. */
export async function startReceipt(body: Fields): Promise<{ url: string | null }> {
  const db = await asPerson();
  const path = await pathOf(db, readReceipt(body));
  const { data, error } = await db.storage.from(BUCKET).createSignedUploadUrl(path);
  if (data) return { url: data.signedUrl };
  // It arrived the last time, and only the answer was lost.
  if (/exists/i.test(error.message)) return { url: null };
  throw new Problem("The file storage did not answer. Try again in a minute.", 503);
}

/** Puts a receipt on its bill once the file has really arrived. */
export async function finishReceipt(body: Fields): Promise<void> {
  const receipt = readReceipt(body);
  const db = await asPerson();
  const path = await pathOf(db, receipt);
  const { data } = await db.storage.from(BUCKET).info(path);
  if (!data?.size) throw new Problem("The file did not arrive. Try again.", 503);
  const { error } = await db.from("receipts").insert({ ...receipt, path, bytes: data.size });
  // Already there: this is a second try after a lost answer.
  if (error && error.code !== "23505") throw new Problem("The receipt could not be saved. Try again.", 503);
}

const LINK_SECONDS = 60;

/** A link to one file that stops working after a minute. Null when it is not theirs. */
export async function receiptLink(receipt: string, download: boolean): Promise<string | null> {
  const db = await asPerson();
  const row = await run(db.from("receipts").select("path, name").eq("id", receipt).is("deleted_at", null).maybeSingle());
  if (!row) return null;
  const { data } = await db.storage.from(BUCKET).createSignedUrl(row.path, LINK_SECONDS, { download: download && row.name });
  return data?.signedUrl ?? null;
}

/** Removes files for good, a few hundred at a time. */
export async function removeFiles(paths: string[]): Promise<number> {
  for (let i = 0; i < paths.length; i += 500) {
    const { error } = await asSite().storage.from(BUCKET).remove(paths.slice(i, i + 500));
    if (error) throw new Error(error.message);
  }
  return paths.length;
}
