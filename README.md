# M&B Development house flip calculators

Three calculators for working out a house flip, made to be used on a phone at the house or on a laptop at a desk:

| Page | What it answers |
|---|---|
| Flip calculator (`/`) | What is the profit, how much cash does it take, and what is the most to pay? |
| Rehab estimator (`/rehab`) | What will the repairs cost, item by item? |
| Cash to close (`/cash-to-close`) | How much money is needed on closing day, and how much after it? |

They share one set of numbers, so nothing has to be typed twice. **Try an example** fills in a made-up house to show how it works.

The main box on each page has a thin colored ring that compares the flip with the target:

| Ring | Meaning |
|---|---|
| Green | Reaches the target, which starts at a 15% return |
| Orange | Gets at least two thirds of the way there |
| Red | Falls short of that, or loses money |

On the flip calculator, a colored bar shows where the sale price goes. Point at a color, or tap it on a phone, to see its share.

**Download PDF** puts the results of all three in one report, with six suggested offers and a map of where the money goes.

There are no accounts and no database. The numbers stay in the visitor's own browser and are never sent anywhere.

## Run it

You need [Node.js 24](https://nodejs.org).

```bash
npm install
npm run dev
```

Then open http://localhost:3000.

## Test it

| Command | What it checks |
|---|---|
| `npm run lint` | Code problems, and that there are no emoji anywhere in the project |
| `npm run typecheck` | Types |
| `npm test` | The math, saved numbers and the PDF |
| `npm run build && npm run test:browser` | The real site in Safari's and Chrome's engines, at phone and laptop sizes |

The browser tests need their browsers once: `npx playwright install chromium webkit`.

GitHub runs all of these on every push. See `.github/workflows/ci.yml`.

## Put it online with Vercel

1. In Vercel, choose **Add New**, then **Project**, and import this repository. Leave every setting as it is.
2. Press **Deploy**.
3. If you add your own domain, go to **Settings**, then **Environment Variables**, and add `NEXT_PUBLIC_SITE_URL` with the full address, such as `https://example.com`. Then redeploy. Link previews use it. Without it they use the project's `vercel.app` address.

There are no secrets or keys to set.

## Change things

| To change | Edit |
|---|---|
| Business name, phone numbers, social links | `src/config/brand.ts` |
| The rates a blank calculator starts with, and the example house | `src/config/defaults.ts` |
| The repair items on the Rehab estimator | `src/config/rehab-items.ts` |
| The words behind the "i" buttons | `src/config/terms.ts` |
| What counts as green, orange or red | `src/lib/rating.ts`, and `ringMeaning` in `src/config/terms.ts` |
| Logo | Replace the files in `public/logo`, keep their names, then run `npm run images` to remake the browser icons and link preview. If the new logo is wider or narrower, change its width in `src/config/brand.ts` too |

## How it is built

[Next.js](https://nextjs.org), React and TypeScript. Every page is static, and all the math runs in the browser.

```
src/
  app/          The three pages, error pages, icons and styles
  components/   What is on screen
  config/       Text and settings, listed above
  lib/calc/     The math, with no page code in it
  lib/          Shared numbers, ratings, result tables, saving, and the PDF
  service-worker.js   Keeps the site working with no signal
tests/          Math, PDF and saved data
tests/browser/  The real site in real browsers
```

Results are built once, in `src/lib/tables.ts`. The screen and the PDF both show those same tables, so they cannot disagree.

## How it compares with the old calculators

`tests/old-calculators.test.ts` checks every line against the two calculators this replaces. They match, apart from mistakes that are fixed here on purpose:

- **The spreadsheet** divided loan points by 100 twice. Its sample house shows a profit of $51,387. The right figure is $44,170. Its "committed capital" also left out loan interest.
- **The black calculator** charged points, title and interest on the most the lender would lend instead of on the loan itself. The sample house shows $127,152. The right figure is $128,965.
