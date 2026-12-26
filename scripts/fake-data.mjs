import { randomUUID } from "node:crypto";
import { connect, must, setting, stop } from "./project.mjs";

/**
 * Fills the database on this computer with made-up companies to try things out with. It only works on a
 * database that runs on this computer, so it can never touch the live site.
 */
const { hostname } = new URL(setting("SUPABASE_URL"));
if (!["127.0.0.1", "localhost", "[::1]"].includes(hostname) || process.env.VERCEL || process.env.NODE_ENV === "production") {
  stop("This only works with the test database on this computer. Nothing was changed.");
}

const password = "practice-house-22";
const db = connect("SUPABASE_SECRET_KEY");
const example = {
  arv: 389_000, purchasePrice: 205_000, rehabCost: 62_000, months: 5, cushionPct: 0.1, loanBasis: "purchaseAndRehab", purchaseLoanPct: 0.9, rehabLoanPct: 1,
  maxPctOfArv: 0.7, pointsPct: 0.02, annualRate: 0.115, draws: 3, feePerDraw: 200, agentPct: 0.05, concessionPct: 0.02, targetReturn: 0.15,
  taxesPerYear: 2_100, insurancePerYear: 1_800, electricPerMonth: 115,
};
const companies = [
  { name: "Practice Admins", people: [["Alex Admin", "admin@example.com", "admin"]], houses: [] },
  { name: "Maple Street LLC", people: [["Sam Maple", "sam@example.com"], ["Pat Maple", "pat@example.com"]], houses: ["12 Maple St", "48 Oak Ave", "7 Birch Ln"] },
  { name: "River Homes LLC", people: [["Robin River", "robin@example.com"]], houses: ["300 River Rd"] },
];

const { users } = await must(db.auth.admin.listUsers({ perPage: 1000 }));
for (const { name, people, houses } of companies) {
  if (users.some(({ email }) => email === people[0][1])) {
    console.log(`${name} is already there`);
    continue;
  }
  const { id: company_id } = await must(db.from("companies").insert({ name }).select().single());
  for (const [person, email, role = "student"] of people) {
    const { user } = await must(db.auth.admin.createUser({ email, password, email_confirm: true }));
    await must(db.from("people").insert({ id: user.id, company_id, name: person, role, must_choose_password: false }));
  }
  if (houses.length > 0) await must(db.from("houses").insert(houses.map((address, i) => ({ id: randomUUID(), company_id, deal: { ...example, address, purchasePrice: example.purchasePrice + i * 15_000 } }))));
  console.log(`Added ${name}`);
}
console.log(`\nSign in as admin@example.com, sam@example.com, pat@example.com or robin@example.com.\nThe password of all of them is ${password}`);
