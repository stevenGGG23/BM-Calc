# M&B Development house flip calculators

A private tool for students of a paid course. Four calculators for working out a house flip, made to be used on a phone at the house or on a laptop at a desk:

| Page | What it answers |
|---|---|
| Flip calculator (`/`) | What is the profit, how much cash does it take, and what is the most to pay? Includes a before-you-offer checklist. |
| Rehab estimator (`/rehab`) | What will the repairs cost, item by item? |
| Cash to close (`/cash-to-close`) | How much money is needed on closing day, and how much after it? |
| Out of pocket (`/out-of-pocket`) | How much of our own cash goes in before the loan covers it? Same house and same math as the others. |

All four share one house, so nothing has to be typed twice. **Try an example** fills in a made-up house to show how it works.

The main box on each page has a thin colored ring that compares the flip with the target:

| Ring | Meaning |
|---|---|
| Green | Reaches the target, which starts at a 15% return |
| Orange | Gets at least two thirds of the way there |
| Red | Falls short of that, or loses money |

On the flip calculator, a colored bar shows where the sale price goes. Point at a color, or tap it on a phone, to see its share.

**Download** gives a PDF, Excel or CSV file. The PDF puts the results of all three in one report, with six suggested offers and a map of where the money goes.

## Expenses

Every house also has an **Expenses** tab (`/houses/[id]/expenses`): its bills, payments, returns, draws, categories and receipts, against a budget. Money is kept in whole cents. `src/lib/expenses.ts` has all of its math, and `src/lib/expense-report.ts` turns it into the rows of the PDF, Excel and CSV files, so they match the screen.

Receipts go from the browser straight to private storage. Photos are made smaller first, to about 300 KB. `/api/receipts/[id]` checks who is asking and then gives a link that works for one minute.

A test that opens a real iPhone photo needs one: `HEIC_SAMPLE=photo.heic npm run test:browser`. Without it that test is skipped.

## Progress, subs and lenders

Every house has a progress bar: the worth of the stages that are ticked, out of the worth of all stages (`src/lib/progress.ts`). A new house starts with ten stages, which can be changed for each house.

**Subs and lenders** (`/contacts`) is one list for the whole company. Subs are the same names the bills use, with a mark that says they are a sub, so there is never a second list. Their totals use the same math as the Expenses tab (`src/lib/contacts.ts`). The site only keeps whether a W-9 was received and when. It refuses anything shaped like a Social Security or tax ID number.

## Who can see what

Every page needs a login except the sign-in page, and only admins can make logins. An account is a company with one or more people, who share its houses. No company can see another's.

The rules are in the database itself (`supabase/migrations`), so they hold even for someone who goes around the site. They check the person, their company and their sign-in on every request, so kicking someone out works right away.

What someone types is kept in their browser until the database has confirmed it, so losing signal loses nothing.

## Run it

You need [Node.js 24](https://nodejs.org).

```bash
npm install
npx supabase start
npm run use-local-database
npm run fake-data
npm run dev
```

Then open http://localhost:3000. `fake-data` prints who you can sign in as. The database runs on your own computer, and needs [Docker](https://www.docker.com).

## Test it

| Command | What it checks |
|---|---|
| `npm run lint` | Code problems, and that there are no emoji anywhere in the project |
| `npm run typecheck` | Types |
| `npm test` | The math, saved numbers and the downloads |
| `npm run test:database` | Talks to the database directly, to prove that companies cannot reach each other and that kicked out means out |
| `npm run build && npm run test:browser` | The real site in Safari's and Chrome's engines, at phone and laptop sizes |

The last two need `npx supabase start` and `npm run use-local-database`. They refuse to run on a real project. The browser tests need their browsers once: `npx playwright install chromium webkit`.

GitHub runs all of these on every push. See `.github/workflows/ci.yml`.

## Put it online

[SETUP.md](SETUP.md) has every step, for a new Supabase project and for moving to another one. [ADMIN_GUIDE.md](ADMIN_GUIDE.md) is for whoever looks after the accounts.

## Change things

| To change | Edit |
|---|---|
| Business name, phone numbers, social links | `src/config/brand.ts` |
| The rates a blank calculator starts with, and the example house | `src/config/defaults.ts` |
| The repair items on the Rehab estimator | `src/config/rehab-items.ts` |
| The words behind the "i" buttons | `src/config/terms.ts` |
| What counts as green, orange or red | `src/lib/rating.ts`, and `ringMeaning` in `src/config/terms.ts` |
| Storage limits and the 70 percent warning | `src/config/plans.ts` |
| The links in the Tools panel | `src/config/links.ts` |
| The "Before you offer" checklist | `src/config/checklist.ts` |
| The sq ft rehab rates | `src/config/rehab-rates.ts` |
| Logo | Replace the files in `public/logo`, keep their names, then run `npm run images` to remake the browser icons and link preview. If the new logo is wider or narrower, change its width in `src/config/brand.ts` too |

## How it is built

[Next.js](https://nextjs.org), React and TypeScript, with [Supabase](https://supabase.com) for logins and data. All the math runs in the browser.

```
src/
  app/          The pages, the requests they send (app/api), icons and styles
  components/   What is on screen
  config/       Text and settings, listed above
  lib/calc/     The math, with no page code in it
  lib/          Shared numbers, ratings, result tables, saving, and the downloads
  lib/server/   What runs on the server: sign-in checks, admin actions, the daily cleanup
  proxy.ts      Turns away anyone who is not signed in, before a page starts
supabase/migrations/  Every table, rule and function
scripts/      First admin, setup check, fake data
tests/          Math, downloads and saved data
tests/database/ The rules in the database
tests/browser/  The real site in real browsers
```

Results are built once, in `src/lib/tables.ts`. The screen and the PDF both show those same tables, so they cannot disagree.

## How it compares with the old calculators

`tests/old-calculators.test.ts` checks every line against the two calculators this replaces. They match, apart from mistakes that are fixed here on purpose:

- **The spreadsheet** divided loan points by 100 twice. Its sample house shows a profit of $51,387. The right figure is $44,170. Its "committed capital" also left out loan interest.
- **The black calculator** charged points, title and interest on the most the lender would lend instead of on the loan itself. The sample house shows $127,152. The right figure is $128,965.
