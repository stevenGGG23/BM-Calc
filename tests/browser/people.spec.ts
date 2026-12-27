import type { Page } from "@playwright/test";
import { adminActions } from "../actions";
import { addCompany, addPerson, must, newHouse, password, site, sql, unique } from "../database/people";
import { addStudent, answer, expect, field, open, savedDeals, signInAs, switchTo, test, tryExample } from "./helpers";
import { expectAccessible, expectGoodLayout } from "./look";

/** Each browser counts as its own place, so tests that run together do not use up each other's tries. */
test.beforeEach(({ context }) => context.setExtraHTTPHeaders({ "X-Forwarded-For": unique("place") }));

const heading = (page: Page) => page.getByRole("heading", { level: 1 });
const saved = (page: Page) => expect(page.locator(".house-bar-state")).toHaveText("Saved");

async function fillSignIn(page: Page, email: string, secret: string) {
  await expect(page.locator("form")).not.toHaveAttribute("inert");
  await field(page, "Email").fill(email);
  await field(page, "Password").fill(secret);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

test.describe("signing in", () => {
  test.beforeEach(({ context }) => context.clearCookies());

  test("a new person chooses their own password and lands where they were going", async ({ page }) => {
    const { id } = await addCompany();
    const person = await addPerson(id, "student", { must_choose_password: true, name: "New Person" });
    await page.goto("/rehab");
    await expect(page).toHaveURL(/\/sign-in\?next=%2Frehab$/);
    await expect(page.getByRole("navigation", { name: "Calculators" })).toHaveCount(0);
    await fillSignIn(page, `  ${person.email.toUpperCase()} `, password);
    await expect(heading(page)).toHaveText("Choose your own password");

    // Nothing else opens until that is done.
    await page.goto("/houses");
    await expect(heading(page)).toHaveText("Choose your own password");
    await expect(page.locator("form")).not.toHaveAttribute("inert");
    await field(page, "New password").fill("short");
    await page.getByRole("button", { name: "Save password" }).click();
    await expect(page.getByText("Use at least 12 characters.")).toBeVisible();
    await field(page, "New password").fill(password);
    await page.getByRole("button", { name: "Save password" }).click();
    await expect(page.getByRole("alert").filter({ hasText: /not the temporary one/ })).toBeVisible();
    await field(page, "New password").fill("green-ladder-81");
    await page.getByRole("button", { name: "Save password" }).click();
    await expect(heading(page)).toHaveText("Houses");
  });

  test("a link to a house still opens that house after signing in", async ({ page, student }) => {
    const { id } = await newHouse(student.db, "7 Shared Link Ln");
    await page.goto(`/?house=${id}`);
    await fillSignIn(page, student.email, password);
    await expect(field(page, "Property address")).toHaveValue("7 Shared Link Ln");
  });

  test("a wrong password and an unknown email get the same answer", async ({ page, student }) => {
    await page.goto("/sign-in");
    // The photo is there before anyone signs in.
    await expect.poll(() => page.locator(".sign-in-photo img").evaluate((photo: HTMLImageElement) => photo.complete && photo.naturalWidth)).toBe(771);
    await page.getByText("Forgot password?").click();
    await expect(page.getByText("Contact your admin. They can give you a new temporary password.")).toBeVisible();
    const words: string[] = [];
    for (const email of [student.email, `${unique("nobody")}@example.com`]) {
      await fillSignIn(page, email, "not-the-password");
      const alert = page.locator("form [role=alert]");
      await expect(alert).toBeVisible();
      words.push(await alert.innerText());
    }
    expect(words[0]).toBe(words[1]);
  });

  test("too many wrong passwords means waiting, even with the right one", async ({ page, student }) => {
    await page.goto("/sign-in");
    const headers = { Origin: "http://localhost:3100" };
    for (let i = 0; i < 5; i++) expect((await page.request.post("/api/sign-in", { headers, data: { email: student.email, password: "wrong" } })).status()).toBe(400);
    await fillSignIn(page, student.email, password);
    await expect(page.getByText("Too many wrong tries. Wait 15 minutes")).toBeVisible();
  });

  test("a link cannot send anyone to another site after they sign in", async ({ page, student }) => {
    await page.goto("/sign-in?next=//example.com/steal");
    await fillSignIn(page, student.email, password);
    await expect(heading(page)).toHaveText("Flip calculator");
    expect(new URL(page.url()).host).toBe("localhost:3100");
  });

  test("looks right on every screen", async ({ page }) => {
    await page.goto("/sign-in");
    await expect(page.locator("form")).not.toHaveAttribute("inert");
    await expectAccessible(page);
    await expectGoodLayout(page);
  });
});

test.describe("the account page", () => {
  test("changes a password, and signs out", async ({ page, student }) => {
    await open(page);
    await field(page, "Property address").fill("5 Kept St");
    await page.getByRole("link", { name: "Account" }).click();
    await expect(page.getByRole("main")).toContainText(student.email);
    await expect(page.getByRole("link", { name: "Admin" })).toHaveCount(0);
    await field(page, "Current password").fill("wrong-password-1");
    await field(page, "New password").fill("green-ladder-81");
    await page.getByRole("button", { name: "Change password" }).click();
    await expect(page.locator("form [role=alert]")).toBeVisible();
    await field(page, "Current password").fill(password);
    await page.getByRole("button", { name: "Change password" }).click();
    await expect(page.getByText("Your password was changed.")).toBeVisible();
    await expectAccessible(page);

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(heading(page)).toHaveText("Sign in");
    expect(await savedDeals(student.company.id)).toMatchObject([{ address: "5 Kept St" }]);
    await page.goto("/houses");
    await expect(heading(page)).toHaveText("Sign in");
    await fillSignIn(page, student.email, "green-ladder-81");
    await expect(page.getByText("5 Kept St")).toBeVisible();
  });
});

test.describe("houses", () => {
  test("add, find, delete with the name typed, and bring back", async ({ page, student }) => {
    await page.goto("/houses");
    await expect(page.getByText("No houses yet.")).toBeVisible();
    await page.getByRole("button", { name: "Add a house" }).click();
    await field(page, "Address or name").fill("9 Elm St");
    await page.getByRole("button", { name: "Add house" }).click();
    await expect(field(page, "Property address")).toHaveValue("9 Elm St");
    await field(page, "After repair value (ARV)").fill("300000");
    await field(page, "Purchase price").fill("150000");
    await saved(page);
    await switchTo(page, /Rehab/);
    await expect(page.locator(".house-bar")).toContainText("9 Elm St");
    await page.getByRole("link", { name: "Houses", exact: true }).click();
    await expect(page.locator(".row-card")).toContainText("Profit");
    await expect(page.locator(".row-card")).toContainText("Changed today");
    await expectAccessible(page);

    await page.getByRole("button", { name: "Delete 9 Elm St" }).click();
    await page.getByLabel(/^Type "9 Elm St"/).fill("Elm");
    await page.getByRole("button", { name: "Delete house" }).click();
    await expect(page.getByText("The name does not match.")).toBeVisible();
    await page.getByLabel(/^Type "9 Elm St"/).fill("9 elm st");
    await page.getByRole("button", { name: "Delete house" }).click();
    await page.getByText("Recently deleted (1)").click();
    await expect(page.getByText("Deleted for good in 30 days")).toBeVisible();
    await expectGoodLayout(page);
    await page.getByRole("button", { name: "Restore" }).click();
    await expect(page.getByRole("button", { name: "Delete 9 Elm St" })).toBeVisible();
    expect(await savedDeals(student.company.id)).toHaveLength(1);
  });

  test("another company's house does not open, even with its address", async ({ page }) => {
    const other = await addStudent();
    const { id } = await newHouse(other.db, "1 Private Way");
    await page.goto(`/?house=${id}`);
    await expect(page.getByText("That house is not in your list.")).toBeVisible();
    await expect(page.locator("body")).not.toContainText("1 Private Way");
    const headers = { Origin: "http://localhost:3100" };
    expect((await page.request.get(`/api/houses/${id}`)).status()).toBe(404);
    expect((await page.request.put(`/api/houses/${id}`, { headers, data: { changes: { arv: 1 }, isNew: false } })).status()).toBe(404);
    expect((await page.request.put(`/api/houses/${id}`, { headers, data: { changes: { arv: 1 }, isNew: true } })).ok()).toBe(false);
    expect((await page.request.patch(`/api/houses/${id}`, { headers, data: { deleted: true, typedName: "1 Private Way" } })).status()).toBe(404);
    expect(await savedDeals(other.company.id)).toMatchObject([{ address: "1 Private Way", arv: 389_000 }]);
  });

  test("two people on the same house see each other's changes", async ({ page, browser, student }) => {
    const partner = await addPerson(student.company.id);
    const theirs = await browser.newContext();
    await signInAs(theirs, partner);
    await open(page);
    await field(page, "Property address").fill("2 Shared Ct");
    await saved(page);
    const other = await theirs.newPage();
    await open(other, page.url());
    await field(other, "Purchase price").fill("123,000");
    await saved(other);
    // Typing here at the same time in another field loses nothing on either side.
    await field(page, "Rehab cost").fill("45,000");
    await expect(field(page, "Purchase price")).toHaveValue("123,000");
    await saved(page);
    expect(await savedDeals(student.company.id)).toMatchObject([{ purchasePrice: 123_000, rehabCost: 45_000 }]);
    await theirs.close();
  });
});

test("a page that loaded just before a save arrived catches up by itself", async ({ page, student }) => {
  const { id } = await newHouse(student.db, "3 Just In Time Ct");
  await page.route(`**/?house=${id}`, async (route) => {
    // The page is made first, and only then does the save reach the database.
    const response = await route.fetch();
    await must(student.db.rpc("save_house", { house: id, changes: { purchasePrice: 210_000 }, is_new: false }));
    await route.fulfill({ response });
  });
  await open(page, `/?house=${id}`);
  await expect(field(page, "Purchase price")).toHaveValue("210,000");
});

test.describe("losing signal", () => {
  test("what was typed comes back after the page is closed", async ({ page, context, student }) => {
    await open(page);
    await field(page, "Property address").fill("4 Far Away Rd");
    await saved(page);
    await context.route("**/api/**", (route) => route.abort());
    await field(page, "Purchase price").fill("88,000");
    await expect(page.getByText("They are safe on this device")).toBeVisible();
    await page.close();
    expect(await savedDeals(student.company.id)).toMatchObject([{ purchasePrice: null }]);

    await context.unroute("**/api/**");
    const again = await context.newPage();
    await open(again);
    await expect(field(again, "Purchase price")).toHaveValue("88,000");
    await saved(again);
    expect(await savedDeals(student.company.id)).toMatchObject([{ purchasePrice: 88_000 }]);
  });
});

test("a new house typed without signal is on screen again next time", async ({ page, context, student }) => {
  await open(page);
  await context.route("**/api/**", (route) => route.abort());
  await field(page, "Property address").fill("6 No Bars Ln");
  await expect(page.getByText("They are safe on this device")).toBeVisible();
  await page.close();
  await context.unroute("**/api/**");
  const again = await context.newPage();
  await open(again, "/rehab");
  await expect(again.locator(".house-bar")).toContainText("6 No Bars Ln");
  await saved(again);
  expect(await savedDeals(student.company.id)).toMatchObject([{ address: "6 No Bars Ln" }]);
});

test.describe("deals from before there were logins", () => {
  const old = { version: 1, data: { address: "8 Old St", arv: 250_000, purchasePrice: 120_000, rehabItems: { hvac: 6_500, roof: 9_000 }, rehabFrom: "list" } };
  const leaveOldDeal = (page: Page) => page.evaluate((deal) => localStorage.setItem("house-flip", JSON.stringify(deal)), old);
  const onDevice = (page: Page) => page.evaluate(() => localStorage.getItem("house-flip"));

  test("are added when asked, and only then cleared from the device", async ({ page, student }) => {
    await open(page);
    await leaveOldDeal(page);
    await page.reload();
    const offer = page.getByRole("region", { name: "Deals on this device" });
    await expect(offer).toContainText("8 Old St");
    await expectAccessible(page);
    await page.route("**/api/houses/*", (route) => route.abort());
    await offer.getByRole("button", { name: "Add to our houses" }).click();
    await expect(offer).toContainText("still on this device");
    expect(await onDevice(page)).not.toBeNull();
    await page.unroute("**/api/houses/*");
    await offer.getByRole("button", { name: "Add to our houses" }).click();
    await expect(page.getByText("Added 8 Old St to your houses.")).toBeVisible();
    expect(await onDevice(page)).toBeNull();
    expect(await savedDeals(student.company.id)).toMatchObject([{ address: "8 Old St", rehabItems: { roof: 9_000, hvac: 6_500 } }]);
  });

  test("stay on the device when the offer is refused", async ({ page, student }) => {
    await open(page);
    await leaveOldDeal(page);
    await page.reload();
    await page.getByRole("button", { name: "No thanks" }).click();
    await page.reload();
    await open(page);
    await expect(page.getByRole("region", { name: "Deals on this device" })).toHaveCount(0);
    expect(await onDevice(page)).not.toBeNull();
    expect(await savedDeals(student.company.id)).toEqual([]);
  });
});

test.describe("who may do what", () => {
  test("a student cannot open the admin page or run any admin action", async ({ page, student }) => {
    const answerTo = await page.goto("/admin");
    expect(answerTo!.status()).toBe(404);
    await expect(heading(page)).toHaveText("This page does not exist");
    const headers = { Origin: "http://localhost:3100" };
    for (const action of adminActions) {
      const reply = await page.request.post("/api/admin", { headers, data: { action, company: student.company.id, person: student.id, role: "admin", name: "x", email: "x@example.com", password: "long-enough-1" } });
      expect(reply.status(), action).toBe(403);
    }
    expect((await page.request.get("/api/admin")).status()).toBe(403);
  });

  test("nothing works without signing in, or from another site", async ({ page, context, student }) => {
    const headers = { Origin: "https://elsewhere.example" };
    expect((await page.request.put(`/api/houses/${student.id}`, { headers, data: { changes: {}, isNew: true } })).status()).toBe(403);
    await context.clearCookies();
    for (const path of ["/", "/rehab", "/cash-to-close", "/out-of-pocket", "/houses", "/account", "/admin", "/no-such-page"]) {
      await page.goto(path);
      await expect(page, path).toHaveURL(/\/sign-in/);
    }
    for (const path of ["/api/session", "/api/admin", `/api/houses/${student.id}`]) expect((await page.request.get(path)).status(), path).toBe(401);
    for (const path of ["/api/password", "/api/admin"])
      expect((await page.request.post(path, { headers: { Origin: "http://localhost:3100" }, data: {} })).status(), path).toBe(401);
  });

  test("someone kicked out leaves right away, with the site open", async ({ page, browser, student }) => {
    test.slow();
    const admin = await addPerson((await addCompany()).id, "admin");
    const phone = await browser.newContext();
    await signInAs(phone, student);
    const idle = await phone.newPage();
    await open(idle);
    const firstCheck = page.waitForResponse("**/api/session*");
    await open(page);
    await tryExample(page);
    await firstCheck;
    await must(admin.db.rpc("admin_disable_person", { person: student.id, disable: true }));
    // Doing anything ends it at once. A page left alone notices by itself.
    await field(page, "Purchase price").fill("1");
    await expect(page.getByText("You were signed out.")).toBeVisible();
    await expect(idle.getByText("You were signed out.")).toBeVisible({ timeout: 30_000 });
    await fillSignIn(page, student.email, password);
    await expect(page.getByText("This account is turned off. Contact your admin.")).toBeVisible();
    await phone.close();
  });
});

test("the daily cleanup needs its password, and really removes files", async ({ request, student }, { project }) => {
  test.skip(project.name !== "laptop", "The same in every browser.");
  const { id } = student.company;
  await must(student.db.storage.from("receipts").upload(`${id}/old.pdf`, new Blob(["%PDF-"], { type: "application/pdf" })));
  await must(site().from("companies").update({ deleted_at: new Date(Date.now() - 31 * 86_400_000).toISOString() }).eq("id", id).select());
  expect((await request.get("/api/cleanup")).status()).toBe(401);
  expect((await request.get("/api/cleanup", { headers: { Authorization: "Bearer wrong" } })).status()).toBe(401);
  expect((await request.get("/api/cleanup", { headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` } })).status()).toBe(200);
  expect(await must(site().from("companies").select().eq("id", id))).toEqual([]);
  expect((await must(site().storage.from("receipts").list(id))).length).toBe(0);
  expect((await site().auth.admin.getUserById(student.id)).error).not.toBeNull();
});

test.describe("an admin", () => {
  test("signs in with only an email and password, then adds a company and a person who can sign in", async ({ page, context, browser }) => {
    test.slow();
    await context.clearCookies();
    const admin = await addPerson((await addCompany()).id, "admin", { name: "Ada Admin", must_choose_password: true });
    await page.goto("/admin");
    await fillSignIn(page, admin.email, password);
    await expect(heading(page)).toHaveText("Choose your own password");
    await expectAccessible(page);
    await expectGoodLayout(page, [[320, 568], [390, 844], [1280, 800]]);
    for (const [bad, words] of [["short-one-1", /at least 12/], [password, /not the temporary one/], ["Password12345", /too common/], ["ada-admin-tulips", /name or email/]] as const) {
      await field(page, "New password").fill(bad);
      await page.getByRole("button", { name: "Save password" }).click();
      await expect(page.locator("form [role=alert]")).toHaveText(words);
    }
    await field(page, "New password").fill("copper-window-39");
    await page.getByRole("button", { name: "Save password" }).click();
    await expect(heading(page)).toHaveText("Admin");
    await expect(page.getByText("You cannot see anyone's deals here.")).toBeVisible();

    // The next time there is nothing after the password.
    await context.clearCookies();
    await page.goto("/admin");
    await fillSignIn(page, admin.email, "copper-window-39");
    await expect(heading(page)).toHaveText("Admin");

    const company = unique("Steven and Swagdy LLC");
    await page.getByRole("button", { name: "Add a company" }).click();
    await field(page, "Company name").fill(company);
    await page.getByRole("button", { name: "Add company" }).click();
    await field(page, "Search companies and people").fill(company);
    await page.getByRole("button", { name: `Add a person to ${company}` }).click();
    const email = `${unique("swagdy")}@example.com`;
    await field(page, "Name").fill("Swagdy Test");
    await field(page, "Email").fill(email);
    await page.getByRole("button", { name: "Add person", exact: true }).last().click();
    const message = await page.locator(".send-this").innerText();
    expect(message).toContain(email);
    const temporary = /Temporary password: (\S+)/.exec(message)![1];
    await page.getByRole("button", { name: "Done" }).click();
    await expect(page.getByRole("region", { name: company })).toContainText("Has not signed in yet");

    const theirs = await browser.newContext();
    const their = await theirs.newPage();
    await their.goto("/");
    await fillSignIn(their, email, temporary);
    await field(their, "New password").fill("green-ladder-81");
    await their.getByRole("button", { name: "Save password" }).click();
    await expect(heading(their)).toHaveText("Flip calculator");

    // Kicking them out shows on their screen by itself.
    await page.reload();
    await field(page, "Search companies and people").fill("swagdy test");
    await expect(page.getByText(/Last sign-in today/).first()).toBeVisible();
    await field(page, "Search companies and people").fill(email);
    await page.getByRole("button", { name: "Manage Swagdy Test" }).click();
    await page.getByRole("button", { name: "Sign out now" }).click();
    await expect(page.getByText("Signed out everywhere.")).toBeVisible();
    await expectAccessible(page);
    // They do not have to touch anything.
    await expect(their.getByText("You were signed out.")).toBeVisible({ timeout: 30_000 });

    await page.getByRole("button", { name: "Reset password" }).click();
    await page.getByRole("button", { name: "Reset password" }).click();
    await expect(page.locator(".send-this")).toContainText("Temporary password");
    await page.getByRole("button", { name: "Done" }).click();
    await expect(page.getByRole("region", { name: company })).toContainText("Still has a temporary password");
    await expect(page.locator(".log")).toContainText("Swagdy Test");
    await expect(page.locator(".log")).not.toContainText(temporary);

    await page.getByRole("button", { name: `Manage ${company}` }).click();
    await page.getByRole("button", { name: "Delete" }).click();
    await page.getByLabel(/to confirm$/).fill(company);
    await page.getByRole("button", { name: "Delete company" }).click();
    await expect(page.getByRole("region", { name: company })).toContainText("30 days left to restore");
    await page.getByRole("button", { name: `Manage ${company}` }).click();
    await page.getByRole("button", { name: "Restore company" }).click();
    await expect(page.getByRole("region", { name: company })).toContainText("Active");
    await theirs.close();
  });

  test("the page looks right with long names, and warns when storage is nearly full", async ({ page, context }) => {
    test.slow();
    await context.clearCookies();
    const long = await addCompany(unique("The Very Long Name of a House Buying and Selling Company of Middle Tennessee, Limited Liability Company"));
    const admin = await addPerson(long.id, "admin", { name: "Bartholomew Alexander Montgomery-Featherstonehaugh the Third" });
    await signInAs(context, admin);
    await page.goto("/admin");
    await field(page, "Search companies and people").fill(long.name);
    await expect(page.getByRole("region", { name: long.name })).toContainText("Bartholomew");
    await expectAccessible(page);
    await expectGoodLayout(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: /^Manage Bartholomew/ }).click();
    await expect(page.getByText("This is you.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Remove" })).toHaveCount(0);
    await expectGoodLayout(page, [[320, 568], [390, 844], [1280, 800]]);
    await page.keyboard.press("Escape");

    sql(`insert into storage.objects (bucket_id, name, metadata) values ('receipts', '${long.id}/big.pdf', '{"size": 750000000}')`);
    try {
      await page.reload();
      await expect(page.getByText(/Over 70 percent is used/).first()).toBeVisible();
      await expectGoodLayout(page, [[390, 844], [1280, 800]]);
    } finally {
      sql(`set storage.allow_delete_query = 'true'; delete from storage.objects where name = '${long.id}/big.pdf'`);
    }
  });
});

test("the calculators still share one house", async ({ page }) => {
  await open(page);
  await tryExample(page);
  await field(page, "Purchase price").fill("200,000");
  await saved(page);
  const profit = await answer(page).innerText();
  await switchTo(page, /Cash/);
  await switchTo(page, /Flip/);
  await expect(answer(page)).toHaveText(profit);
});
