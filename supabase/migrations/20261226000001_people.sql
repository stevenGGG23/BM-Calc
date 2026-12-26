-- Companies, the people in them, and the one check that every other rule is built on.

-- Nothing is open by default. Every table and function says who may use it.
alter default privileges revoke execute on functions from public;
alter default privileges in schema public revoke all on tables from anon, authenticated, service_role;
alter default privileges in schema public revoke all on sequences from anon, authenticated, service_role;
alter default privileges in schema public revoke all on functions from anon, authenticated, service_role;

-- Tables and helpers the web address of the database never reaches.
create schema private;
grant usage on schema private to authenticated, service_role;

create table public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null check (name = btrim(name) and length(name) between 1 and 120),
  disabled_at timestamptz,
  -- Set when an admin deletes the company. After 30 days the daily cleanup removes it for good.
  deleted_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index companies_name on public.companies (lower(name)) where deleted_at is null;

-- The email, password and last sign-in stay with Supabase Auth, in auth.users.
create table public.people (
  id uuid primary key references auth.users (id) on delete cascade,
  company_id uuid not null references public.companies (id) on delete cascade,
  name text not null check (name = btrim(name) and length(name) between 1 and 120),
  role text not null default 'student' check (role in ('student', 'admin')),
  disabled_at timestamptz,
  -- True until they replace the temporary password an admin gave them.
  must_choose_password boolean not null default true,
  created_at timestamptz not null default now()
);
create index people_company on public.people (company_id);

alter table public.companies enable row level security;
alter table public.people enable row level security;

-- ---------------------------------------------------------------- who is asking

-- The person behind this request, or nothing at all when they were signed out, disabled or removed, or their
-- company was. A sign-in token stays valid for up to an hour by itself, so this looks at the session it belongs
-- to every time. That is what makes kicking someone out work right away.
create function private.me() returns public.people
language sql stable security definer set search_path = ''
as $$
  select person
  from public.people person
  join public.companies company on company.id = person.company_id
  join auth.sessions session on session.user_id = person.id
  where person.id = (select auth.uid())
    and session.id = (select (auth.jwt() ->> 'session_id')::uuid)
    and (session.not_after is null or session.not_after > now())
    and person.disabled_at is null
    and company.disabled_at is null
    and company.deleted_at is null
$$;

-- Admins count as signed in only after the code from their authenticator app.
create function private.signed_in_fully(person public.people) returns boolean
language sql stable set search_path = ''
as $$
  select person.id is not null
    and not person.must_choose_password
    and (person.role = 'student' or coalesce(auth.jwt() ->> 'aal' = 'aal2', false))
$$;

create function private.my_company() returns uuid
language sql stable security definer set search_path = ''
as $$
  select me.company_id from private.me() me where private.signed_in_fully(me)
$$;

grant execute on function private.me(), private.signed_in_fully(public.people), private.my_company() to authenticated;

create policy "People see their own company" on public.companies
  for select to authenticated using (id = (select private.my_company()));
create policy "People see who is in their own company" on public.people
  for select to authenticated using (company_id = (select private.my_company()));
grant select (id, name) on public.companies to authenticated;
grant select (id, company_id, name) on public.people to authenticated;
-- The site's own secret key, which only the server has.
grant select, insert, update, delete on public.companies, public.people to service_role;

-- What the site needs to know about the person before showing anything, including how far through signing in they are.
create function public.my_session() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'id', me.id,
    'name', me.name,
    'email', login.email,
    'role', me.role,
    'company', jsonb_build_object('id', company.id, 'name', company.name),
    'mustChoosePassword', me.must_choose_password,
    'hasAuthenticator', exists (select from auth.mfa_factors factor where factor.user_id = me.id and factor.status = 'verified'),
    'gaveCode', coalesce(auth.jwt() ->> 'aal' = 'aal2', false)
  )
  from private.me() me
  join auth.users login on login.id = me.id
  join public.companies company on company.id = me.company_id
$$;
grant execute on function public.my_session() to authenticated;

-- ---------------------------------------------------------------- always at least one admin

-- Runs after anything that could take away the last admin: changing a role, disabling, removing, or doing
-- either to a whole company, from the site or from the Supabase dashboard.
create function private.keep_an_admin() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  -- One at a time, so two admins cannot remove each other in the same moment.
  perform pg_advisory_xact_lock(hashtext('keep_an_admin'));
  if not exists (
    select from public.people person
    join public.companies company on company.id = person.company_id
    where person.role = 'admin' and person.disabled_at is null
      and company.disabled_at is null and company.deleted_at is null
  ) then
    raise exception 'There must always be at least one active admin.' using errcode = 'P0001';
  end if;
  return null;
end
$$;

create trigger keep_an_admin after update of role, disabled_at, company_id or delete on public.people
  for each row when (old.role = 'admin' and old.disabled_at is null) execute function private.keep_an_admin();
create trigger keep_an_admin after update of disabled_at, deleted_at or delete on public.companies
  for each row when (old.disabled_at is null and old.deleted_at is null) execute function private.keep_an_admin();

-- ---------------------------------------------------------------- wrong passwords

-- One row for each try. The keys are scrambled by the site first, so no email or address is kept here.
create table private.sign_in_tries (
  id bigint generated always as identity primary key,
  email_key text not null,
  place_key text not null,
  tried_at timestamptz not null default now()
);
create index sign_in_tries_email on private.sign_in_tries (email_key, tried_at);
create index sign_in_tries_place on private.sign_in_tries (place_key, tried_at);
alter table private.sign_in_tries enable row level security;

-- Counts a try before the password is checked, so trying many at once does not get around it. Returns false when
-- there were too many in the last 15 minutes. Emails that do not exist are counted exactly like ones that do.
create function public.start_sign_in(email_key text, place_key text) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  allowed boolean;
begin
  perform pg_advisory_xact_lock(hashtext('sign_in'), hashtext(start_sign_in.email_key));
  delete from private.sign_in_tries t where t.tried_at < now() - interval '15 minutes';
  select count(*) filter (where t.email_key = start_sign_in.email_key and t.place_key = start_sign_in.place_key) < 5
    and count(*) filter (where t.email_key = start_sign_in.email_key) < 20
    and count(*) filter (where t.place_key = start_sign_in.place_key) < 60
  into allowed
  from private.sign_in_tries t
  where t.email_key = start_sign_in.email_key or t.place_key = start_sign_in.place_key;
  if allowed then
    insert into private.sign_in_tries (email_key, place_key) values (start_sign_in.email_key, start_sign_in.place_key);
  end if;
  return allowed;
end
$$;

-- The password was right, so the wrong tries before it no longer count.
create function public.finish_sign_in(email_key text) returns void
language sql security definer set search_path = ''
as $$
  delete from private.sign_in_tries t where t.email_key = finish_sign_in.email_key
$$;
grant execute on function public.start_sign_in(text, text), public.finish_sign_in(text) to service_role;

-- The site calls this with its secret key, right after Supabase Auth has accepted the new password.
create function public.password_was_chosen(person uuid) returns void
language sql security definer set search_path = ''
as $$
  update public.people set must_choose_password = false where id = person
$$;
grant execute on function public.password_was_chosen(uuid) to service_role;

-- ---------------------------------------------------------------- the first admin

-- Used once, by `npm run first-admin`. After that admins make other admins on the admin page.
create function public.make_first_admin(person uuid, person_name text, company_name text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  company uuid;
begin
  perform pg_advisory_xact_lock(hashtext('keep_an_admin'));
  if exists (select from public.people where role = 'admin') then
    raise exception 'An admin already exists.' using errcode = 'P0001';
  end if;
  insert into public.companies (name) values (btrim(company_name)) returning id into company;
  insert into public.people (id, company_id, name, role) values (person, company, btrim(person_name), 'admin');
end
$$;

create function public.admin_exists() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select from public.people where role = 'admin')
$$;
grant execute on function public.make_first_admin(uuid, text, text), public.admin_exists() to service_role;
