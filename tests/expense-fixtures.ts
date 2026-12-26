import type { Bill, Book, Payment } from "@/lib/expenses";

/** The four bills from the client's spec, on a house with a budget of 20,000. */
const pay = (id: string, date: string, cents: number, draw: number | null, more: Partial<Payment> = {}): Payment => ({ id, date, cents, method: "Zelle", detail: "", draw, note: "", ...more });
const bill = (id: string, date: string, cents: number, more: Partial<Bill>): Bill => ({
  id, revision: 1, date, vendor: null, description: "", cents, category: null, status: "Not started", note: "", payments: [], refunds: [], receipts: [], createdAt: `${date}T12:00:00Z`, ...more,
});
const receipt = (id: string) => [{ id, name: `${id}.jpg`, type: "image/jpeg", bytes: 250_000 }];

export const billA = bill("A", "2026-10-01", 600_000, {
  vendor: "ray", description: "Plumbing, 80 percent up front", category: "plumbing", status: "In progress", payments: [pay("a1", "2026-10-02", 480_000, 1)],
});
export const billB = bill("B", "2026-10-05", 150_000, {
  vendor: "hd", description: "Lumber", category: "framing", status: "Done", receipts: receipt("r1"), payments: [pay("b1", "2026-10-05", 150_000, null, { method: "Card", detail: "Blue card" })],
});
export const billC = bill("C", "2026-10-09", 43_790, {
  vendor: "hd", description: "Tile, wrong color", status: "Done", receipts: receipt("r2"), payments: [pay("c1", "2026-10-09", 43_790, null, { method: "Card", detail: "Blue card" })],
  refunds: [{ ...pay("c2", "2026-10-12", 43_790, null, { method: "Card", detail: "Blue card" }), received: true }],
});
export const billD = bill("D", "2026-11-01", 850_000, {
  vendor: "ace", description: "New roof", category: "roof", status: "In progress",
  payments: [pay("d1", "2026-11-02", 300_000, 1, { method: "Check", detail: "1042" }), pay("d2", "2026-12-15", 125_000, 2), pay("d3", "2027-01-10", 325_000, 2)],
});

export const book: Book = {
  house: "11111111-1111-4111-8111-111111111111",
  address: "12 Maple St",
  budget: 2_000_000,
  bills: [billA, billB, billC, billD],
  vendors: [{ id: "ace", name: "Ace Roofing", aliases: [] }, { id: "hd", name: "Home Depot", aliases: ["The Depot"] }, { id: "ray", name: "Ray's Plumbing", aliases: [] }],
  categories: [{ id: "framing", name: "Framing", budget: null }, { id: "plumbing", name: "Plumbing", budget: 550_000 }, { id: "roof", name: "Roof", budget: 900_000 }],
  draws: [{ number: 1, requested: 800_000, received: 780_000, date: "2026-11-20", note: "" }],
};
