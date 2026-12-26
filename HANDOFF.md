# Handoff guide

For the owner of the site. You do not need to know how to code. Everything here is done by clicking in a web browser.

There are no passwords or keys in this file, and there never should be. Keep those in a password manager.

## What you have

The site is at **https://bm-development-phi.vercel.app**. Three services keep it running:

| Service | What it does | If you lost it |
|---|---|---|
| **Supabase** | Holds the accounts, houses and uploaded files | You lose the data. This is the important one |
| **Vercel** | Puts the site online | The site is offline until it is set up again. The data is safe |
| **GitHub** | Holds the code | The site stays online, but nobody can change it |

Whoever owns these three accounts owns the site. Turn on two-step sign-in for each of them, and save the recovery codes.

## Signing in

Everyone signs in with an email and a password. Nothing else is needed.

- The first time, the site asks for a new password. It needs at least 12 characters. It cannot be the temporary one, a common one, or have the person's name or email in it.
- After 5 wrong tries, that person waits 15 minutes.
- The password is the only lock, so never share it and never use it on another site. This matters most for admins.

## Track what a house costs

Open a house and press **Expenses**. On a computer, type each bill in the empty row at the top of the table and press **Enter**. Click any cell to change it, and drop a photo or PDF of the receipt on the row. The arrow in front of a bill opens its payments, returns and receipts. On a phone, press **Add bill**. The top of the page always shows the budget, the bills, what is paid and what you still owe.

- A deleted bill or receipt can be brought back for a few seconds, with **Undo**. After that it is gone for good.
- A deleted house can be restored for 30 days, from the **Undo** right after deleting, from **Recently deleted** on the **Houses** page, or by opening it and pressing **Restore it**. A deleted house can be looked at but not changed. After 30 days its bills and receipts are gone for good.
- Once a month, download the **Excel** file and the **zip** of receipts for each open house, and keep them somewhere safe. It is the only backup of the receipts.

## Follow the job, and keep subs and lenders

- **Progress.** The bar at the top of each house says how much is done and what is next. Press **Stages** to tick a stage, change its date or add a note. **Change stages** renames, adds, removes and moves stages, and changes what each one is worth, for that house only. The house PDF has the stages and dates too.
- **Subs and lenders.** Press **Subs** at the top, or **Subs and lenders** on the **Houses** page. The list is shared by all houses of the company. Each sub shows what you paid them in the year you pick, what you still owe, and their bills. **Paid, no W-9** marks anyone you paid who has not given you a W-9.
- Keep the W-9 itself somewhere safe, not on this site. Never type a Social Security or tax ID number here.
- Deleting a sub never deletes their bills. The totals leave out bills of deleted houses.
- For taxes, pick the year and download **Excel** or **CSV** at the bottom of the page.

## Add someone

1. Sign in as an admin and open **Admin**.
2. If their company is new, press **Add a company**.
3. Next to the company, press **Add a person**. Type their name and email.
4. Press **Add person**, then **Copy**, and send them the message.

Everyone in one company sees the same houses. Someone who should not see them needs a company of their own.

Tick **Admin** only for someone who should control every account. Always have two admins, so one can help the other.

## Remove someone

On **Admin**, press **Manage** next to their name.

- **Disable** locks them out right away. **Enable** lets them back in.
- **Remove** deletes their login for good. The company keeps its houses.

**Sign out now** does not keep someone out. They can sign in again.

## Someone forgot their password

On **Admin**, press **Manage** next to their name, then **Reset password**. Send them the new temporary password.

If the only admin forgot theirs, SETUP.md has the steps under "The only admin forgot their password".

## Take over the three accounts

Do them in this order. It is easiest on a call with the person who has them now.

### 1. GitHub

1. Make an account at [github.com](https://github.com).
2. The current owner opens the repository `stevenGGG23/BM-Calc`, then **Settings**. At the bottom, under **Danger Zone**, they choose **Transfer ownership** and type your account name.
3. Accept it from the email you get.

The code is public, so anyone can read it. No keys or customer data are in it. To hide it, choose **Change visibility** in the same place.

### 2. Supabase

1. Make an account at [supabase.com](https://supabase.com), and an organization in it.
2. If you want the Pro plan, upgrade your organization first.
3. Invite the current owner to your organization. Supabase only lets someone move a project between organizations they belong to.
4. They open the project, then **Settings**, then **General**, then **Transfer project**, and pick your organization. If the button is gray, Supabase says there what is in the way.
5. Remove them from your organization when it is done.

The accounts, houses and files all move with it. Do it at a quiet time, and sign in to the site afterward to see that it works. Supabase explains it here: [Transfer a project](https://supabase.com/docs/guides/platform/project-transfer).

After the move, make a new secret key so the old owner's copy stops working: SETUP.md has the steps under "Someone's keys leaked".

### 3. Vercel

1. Make an account at [vercel.com](https://vercel.com), and a team on the Pro plan in it.
2. Invite the current owner to your team. They open the project `bm-development`, then **Settings**, then **General**, and choose **Transfer** under **Transfer Project**. They pick your team.
3. In your team, open the project, then **Settings**, then **Git**, and check that it is connected to the repository you now own.
4. Open **Settings**, then **Environment Variables**. These four should be there: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` and `CRON_SECRET`.
5. Open the site and sign in, to see that it works. Then remove the old owner from your team.

Vercel explains it here: [Transferring a project](https://vercel.com/docs/projects/transferring-projects).

## What it costs

| Service | Now | What you should plan for |
|---|---|---|
| Supabase | Free | **Pro, from $25 a month** in total, not for each person |
| Vercel | Free | **Pro, $20 a month** for each developer. Your students do not count |
| GitHub | Free | Free |

These are the prices of December 2026. Check them before you decide: [Supabase](https://supabase.com/pricing), [Vercel](https://vercel.com/pricing).

**Upgrade Supabase before real customers depend on the site.** The free plan makes no backups, and it pauses the project after a week that nobody uses it. It has room for 1 GB of files, about 3,000 receipt photos. Pro has 100 GB, makes a backup every day, keeps each for 7 days, and never pauses.

Backups hold the accounts and numbers. They do not hold the uploaded files, so download those too, as described under "Track what a house costs".

**Vercel's free plan is only for personal use.** A tool for a paid course belongs on the paid plan.

## Upgrade a plan

- **Supabase:** open [Billing](https://supabase.com/dashboard/org/_/billing), choose **Change plan**, then **Pro**. Leave the spend cap on, so the bill cannot run up. Then set the plan to Pro on the site's **Admin** page, so its storage warning is right.
- **Vercel:** open your team, then **Settings**, then **Billing**, and choose **Pro**.

Nothing has to be installed or restarted.

## If the site goes down

Go through these in order.

1. **Try it on your phone without Wi-Fi.** If it works there, the problem is your internet.
2. **"The database cannot be reached"?** Open Supabase. If the project says it is paused, press **Restore** and wait a few minutes.
3. **Look for an outage:** [Supabase status](https://status.supabase.com) and [Vercel status](https://www.vercel-status.com). If one has a problem, wait. Your data is safe.
4. **Did it break right after a change?** In Vercel, open the project, then **Deployments**. Find the last one that worked, press the three dots, and choose **Instant Rollback**. On the free plan you can only go back one step. This does not touch any data.
5. **Still down?** Send a developer the link to the GitHub repository, what the screen says, and when it started.

## Good habits

- Look at **Admin** once a month: check the storage, and the time of the last daily cleanup.
- Disable people on the day they leave.
- Never send a key or password by email or put one in GitHub. If one gets out, SETUP.md says how to replace it.

## The other guides

- **ADMIN_GUIDE.md**: everything on the Admin page, step by step.
- **SETUP.md**: for a developer. Setting it all up from nothing.
- **README.md**: for a developer. How the code is arranged.
