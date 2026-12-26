# Setup

How to connect the site to a Supabase project and put it online. It takes about 30 minutes. Do the steps in order: the site does not work until all of them are done.

You need this project on your computer with [Node.js 24](https://nodejs.org), and a terminal open in its folder. Run `npm install` once.

## 1. Create the project

1. Sign in at [supabase.com/dashboard](https://supabase.com/dashboard) and choose **New project**.
2. Give it a name, and a region close to your students, such as East US.
3. Let it generate a database password. Save it in a password manager. Step 4 asks for it.
4. Create the project and wait until it is ready.

## 2. Turn off sign-up

1. Open [Sign In / Providers](https://supabase.com/dashboard/project/_/auth/providers) and pick your project.
2. Turn off **Allow new users to sign up**, and save.
3. Leave **Email** on, and every other way to sign in off. Press **Email** and set **Minimum password length** to 12.
4. Open [Rate Limits](https://supabase.com/dashboard/project/_/auth/rate-limits) and raise the limit for **sign-ups and sign-ins** from 30 to 300. Supabase counts everyone on the site as one visitor, so 30 is too few when a class signs in together. The site has its own limit on wrong passwords for each person.

## 3. Copy the keys to your computer

1. Copy the file `.env.example` and name the copy `.env.local`. Git ignores it, so it never reaches GitHub.
2. In Supabase, open [API Keys](https://supabase.com/dashboard/project/_/settings/api-keys) and fill in:

| Name | What to copy |
|---|---|
| `SUPABASE_URL` | The project address, like `https://abcdefgh.supabase.co`. The **Connect** button at the top of the project shows it |
| `SUPABASE_PUBLISHABLE_KEY` | The one that starts with `sb_publishable_` |
| `SUPABASE_SECRET_KEY` | The one that starts with `sb_secret_`. Treat it like the password to everything |
| `CRON_SECRET` | Not from Supabase. Make up 30 or more random letters and numbers |

Do not use the older `anon` and `service_role` keys.

## 4. Create the tables and rules

The project's id is the part of its address before `.supabase.co`.

```bash
npx supabase login
npx supabase link --project-ref YOUR-PROJECT-ID
npx supabase db push
```

This makes every table, rule, function and the private file storage. There is nothing to make by hand.

## 5. Make the first admin

```bash
npm run first-admin
```

It asks for your name, email and company, and shows a temporary password once. It refuses to run if there is already an admin.

## 6. Check it

```bash
npm run check-setup
```

Every line should say OK. If one says FIX, it also says what to do.

## 7. Add the keys to Vercel

1. In Vercel, open the project, then **Settings**, then **Environment Variables**.
2. Add the same four names and values as in `.env.local`. Choose **Production** only, and mark `SUPABASE_SECRET_KEY` and `CRON_SECRET` as **Sensitive**.
3. If you have your own domain, also add `NEXT_PUBLIC_SITE_URL` with the full address.
4. Now the site can go live: merge the pull request, or choose **Redeploy** if it is already merged. Vercel only uses new values after a new deployment.

Vercel's free plan is for personal, non-commercial sites. A tool for a paid course belongs on a paid Vercel plan.

## 8. Sign in for the first time

1. Open the site and sign in with the email and temporary password from step 5.
2. Choose your own password. It needs at least 12 characters, and it cannot be the temporary one, a common one, or have your name or email in it.
3. Add a second admin soon. If one of you forgets the password, the other can reset it.

The morning after, look at **Storage** on the admin page. It should show the time of the last daily cleanup.

---

# Move to the client's account

This connects the site to a new, empty project that belongs to the client. Accounts and houses in your own project stay there. If students already have deals in it, do not follow these steps. Supabase can hand over the whole project with everything in it: [Transfer a project](https://supabase.com/docs/guides/platform/project-transfer).

1. Keep your own keys: rename `.env.local` to `.env.mine`. Git ignores that one too.
2. Have the client make a Supabase account and invite you to it, or do this together on their computer.
3. Do steps 1 to 6 above on their project. In step 4, `link` with the id of their project. In step 5, use the client's name and email.
4. In Vercel, change the values from step 7 to the ones in the new `.env.local`, then redeploy. If the site moves to the client's own Vercel account, import the repository there and do step 7 there.

## Check that everything works

- [ ] `npm run check-setup` says "Everything is ready."
- [ ] The client can sign in, choose a password, and the next time get in with only their email and password
- [ ] Add a company called Test, with a person who uses an email of your own
- [ ] In a private browser window, sign in as that person, add a house, and refresh. It is still there
- [ ] Go to `/admin` as that person. It says the page does not exist
- [ ] On the admin page, choose **Sign out now** for that person. Their window goes to the sign-in page within half a minute
- [ ] Delete the company Test
- [ ] The next day, the admin page shows a last daily cleanup

Once the client is happy, delete your own project in Supabase, so that its keys stop working.

---

# Good to know

**Someone's keys leaked.** In Supabase, under API Keys, make a new secret key. Put it in Vercel, redeploy, then delete the old one.

**The only admin forgot their password.** In Supabase, open the SQL Editor. Put in their email and a temporary password of 12 or more characters, and run this. They choose their own when they sign in with it.

```sql
with login as (
  update auth.users set encrypted_password = extensions.crypt('TEMPORARY-PASSWORD', extensions.gen_salt('bf'))
  where email = 'name@example.com' returning id
)
update public.people set must_choose_password = true where id in (select id from login);
```

**Free plan.** Supabase pauses a free project after a week without use, and it makes no backups of it. ADMIN_GUIDE.md says when to upgrade.

**A later version changes the database.** Run `npx supabase db push` before that version goes live.

**Try things out on your own computer.** You need [Docker](https://www.docker.com). Nothing here touches the real project.

```bash
npx supabase start
npm run use-local-database
npm run fake-data
npm run dev
```

`use-local-database` refuses to replace an `.env.local` that belongs to a real project, so rename that one first. `fake-data` only works with the database on your computer, never with the live site.
