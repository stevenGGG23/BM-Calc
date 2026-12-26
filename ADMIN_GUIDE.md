# Admin guide

How to look after the people who use the site. Everything here is on the **Admin** page. On a small phone, open **Account** first and then **Admin page**.

You cannot see anyone's deals on the Admin page. That is on purpose.

## Add someone

People in the same company share their houses. Nobody can see another company's.

1. If their company is new, press **Add a company** and type its name.
2. Next to the company, press **Add a person**.
3. Type their name and email. A temporary password is already filled in.
4. Press **Add person**, then **Copy**, and send them the message by text or email.

They choose their own password the first time they sign in. You never see it. It needs at least 12 characters, and it cannot be the temporary one, a common one, or have their name or email in it.

Only tick **Admin** for someone who should control everyone's account. Everyone signs in with only an email and a password, so an admin needs a really good one.

## Reset a password

1. Search for the person and press **Manage** next to their name.
2. Press **Reset password**, then **Reset password** again.
3. Copy the message and send it to them.

This also signs them out everywhere.

**They typed the wrong password too many times?** They can wait 15 minutes, or you can reset it.

**An admin forgot their password?** Another admin resets it the same way. This is why there should always be two admins.

## Kick someone out

Search for the person and press **Manage**. All of these work right away, even if they have the site open.

| Button | What happens | Can it be undone? |
|---|---|---|
| **Sign out now** | Signed out on every device. They can sign in again | Nothing to undo |
| **Disable** | Locked out until you press **Enable** | Yes |
| **Remove** | Their login is deleted. The company keeps its houses | No. You can add them again as a new person |

If someone left on bad terms, use **Disable** or **Remove**. **Sign out now** alone does not stop them from signing in again.

To do it to a whole company, press **Manage** next to the company's name:

- **Disable** locks everyone in it out, and keeps everything.
- **Delete** asks you to type the company's name. You can restore it for 30 days. After that its houses and files are gone for good, and nobody can get them back.

## When to upgrade the plan

The site keeps its data at a service called Supabase. **Storage** on the Admin page shows how full it is, and warns you at 70 percent.

Upgrade from Free to Pro when any of these is true:

- The Admin page shows the storage warning.
- Students rely on the site. The Free plan makes **no backups**, and it switches the site off after a week when nobody uses it. Pro makes a backup every day and never switches off.

In December 2026, Pro started at $25 a month.

1. Sign in to Supabase and open [Billing](https://supabase.com/dashboard/org/_/billing).
2. Choose **Upgrade to the Pro Plan** and add a card.
3. Leave the **spend cap** on, so the bill cannot run up by surprise.
4. On the site's Admin page, under **Storage**, change **Your Supabase plan** to **Pro**. This only tells the site which limits to use.

## See who did what

The **Log** on the Admin page lists every change an admin made, with the name, date and time. Nobody can edit it there.
