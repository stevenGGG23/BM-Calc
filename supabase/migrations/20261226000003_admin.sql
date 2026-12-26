-- Everything on the admin page. Each action checks that the person is a signed-in admin, does one thing, and
-- writes it in the log, all in one step. If any part fails, none of it happens.

create table private.admin_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  -- Kept as text, so the log still reads right after someone is renamed or removed.
  who text not null,
  what text not null
);
alter table private.admin_log enable row level security;

-- One row of settings. The plan decides which limits the storage warning is measured against.
create table private.settings (
  only_row boolean primary key default true check (only_row),
  plan text not null default 'free' check (plan in ('free', 'pro')),
  last_cleanup timestamptz
);
insert into private.settings default values;
alter table private.settings enable row level security;

-- ---------------------------------------------------------------- helpers

create function private.write_log(who text, what text) returns void
language sql set search_path = ''
as $$
  insert into private.admin_log (who, what) values (who, what)
$$;

-- "Maria Lopez (maria@example.com)"
create function private.label(person uuid) returns text
language sql stable set search_path = ''
as $$
  select p.name || ' (' || u.email || ')' from public.people p join auth.users u on u.id = p.id where p.id = person
$$;

-- Stops everyone except an admin who has given their code. Returns that admin's name for the log.
create function private.require_admin() returns text
language plpgsql stable set search_path = ''
as $$
declare
  me public.people := private.me();
begin
  if me.role is distinct from 'admin' or not private.signed_in_fully(me) then
    raise exception 'Only admins can do this.' using errcode = '42501';
  end if;
  return private.label(me.id);
end
$$;

create function private.find_person(person uuid) returns public.people
language plpgsql stable set search_path = ''
as $$
declare
  found_person public.people;
begin
  select * into found_person from public.people where id = person;
  if found_person.id is null then
    raise exception 'That person is not in the list any more.' using errcode = 'P0001';
  end if;
  return found_person;
end
$$;

create function private.find_company(company uuid) returns public.companies
language plpgsql stable set search_path = ''
as $$
declare
  found_company public.companies;
begin
  select * into found_company from public.companies where id = company;
  if found_company.id is null then
    raise exception 'That company is not in the list any more.' using errcode = 'P0001';
  end if;
  return found_company;
end
$$;

-- Ends sessions on every device. Refresh tokens go with them, so nobody can quietly get back in.
create function private.end_sessions(people uuid[]) returns void
language sql set search_path = ''
as $$
  delete from auth.sessions where user_id = any (people)
$$;

create function private.people_of(company uuid) returns uuid[]
language sql stable set search_path = ''
as $$
  select coalesce(array_agg(id), '{}') from public.people where company_id = company
$$;

-- ---------------------------------------------------------------- what the page shows

create function public.admin_overview() returns jsonb
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_admin();
  return (
    with files as materialized (
      select split_part(o.name, '/', 1) as folder, sum((o.metadata ->> 'size')::bigint) as bytes from storage.objects o group by 1
    ), members as (
      select p.company_id, jsonb_agg(jsonb_build_object(
        'id', p.id, 'name', p.name, 'email', u.email, 'role', p.role, 'disabledAt', p.disabled_at,
        'mustChoosePassword', p.must_choose_password, 'lastSignIn', u.last_sign_in_at,
        'hasAuthenticator', exists (select from auth.mfa_factors f where f.user_id = p.id and f.status = 'verified')
      ) order by lower(p.name)) as people
      from public.people p join auth.users u on u.id = p.id
      group by p.company_id
    )
    select jsonb_build_object(
      'plan', settings.plan,
      'lastCleanup', settings.last_cleanup,
      'databaseBytes', pg_database_size(current_database()),
      'fileBytes', (select coalesce(sum(bytes), 0) from files),
      'companies', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'id', c.id, 'name', c.name, 'disabledAt', c.disabled_at, 'deletedAt', c.deleted_at,
          'fileBytes', coalesce(files.bytes, 0), 'people', coalesce(members.people, '[]')
        ) order by lower(c.name)), '[]')
        from public.companies c
        left join files on files.folder = c.id::text
        left join members on members.company_id = c.id
      )
    )
    from private.settings settings
  );
end
$$;

create function public.admin_read_log(before bigint default null) returns table (id bigint, at timestamptz, who text, what text)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_admin();
  return query
    select l.id, l.at, l.who, l.what from private.admin_log l
    where before is null or l.id < before
    order by l.id desc limit 50;
end
$$;

-- ---------------------------------------------------------------- companies

create function public.admin_add_company(company_name text) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  admin text := private.require_admin();
  added public.companies;
begin
  insert into public.companies (name) values (btrim(company_name)) returning * into added;
  perform private.write_log(admin, 'Added the company ' || added.name);
  return added.id;
end
$$;

create function public.admin_rename_company(company uuid, new_name text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  admin text := private.require_admin();
  old public.companies := private.find_company(company);
begin
  if old.name = btrim(new_name) then return; end if;
  update public.companies set name = btrim(new_name) where id = company;
  perform private.write_log(admin, 'Renamed the company ' || old.name || ' to ' || btrim(new_name));
end
$$;

create function public.admin_disable_company(company uuid, disable boolean) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  admin text := private.require_admin();
  target public.companies := private.find_company(company);
begin
  update public.companies set disabled_at = case when disable then coalesce(disabled_at, now()) end where id = company;
  if disable then perform private.end_sessions(private.people_of(company)); end if;
  perform private.write_log(admin, case when disable then 'Disabled' else 'Enabled' end || ' the company ' || target.name);
end
$$;

create function public.admin_delete_company(company uuid, typed_name text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  admin text := private.require_admin();
  target public.companies := private.find_company(company);
begin
  if lower(btrim(typed_name)) <> lower(target.name) then
    raise exception 'The name does not match. Type it exactly to delete the company.' using errcode = 'P0001';
  end if;
  update public.companies set deleted_at = coalesce(deleted_at, now()) where id = company;
  perform private.end_sessions(private.people_of(company));
  perform private.write_log(admin, 'Deleted the company ' || target.name || '. It can be restored for 30 days');
end
$$;

create function public.admin_restore_company(company uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  admin text := private.require_admin();
  target public.companies := private.find_company(company);
begin
  update public.companies set deleted_at = null where id = company;
  perform private.write_log(admin, 'Restored the company ' || target.name);
end
$$;

-- ---------------------------------------------------------------- people

-- Run before Supabase Auth is given a new email, to say clearly whose it is. A login that belongs to nobody, left
-- by an add that was cut off half way, is cleared out here.
create function public.admin_check_email(new_email text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  owner text;
begin
  perform private.require_admin();
  select private.label(p.id) into owner from auth.users u join public.people p on p.id = u.id where lower(u.email) = lower(btrim(new_email));
  if owner is not null then
    raise exception 'That email already belongs to %.', owner using errcode = 'P0001';
  end if;
  delete from auth.users u where lower(u.email) = lower(btrim(new_email));
end
$$;

-- Run right after Supabase Auth has made the login.
create function public.admin_add_person(person uuid, company uuid, person_name text, person_role text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  admin text := private.require_admin();
  target public.companies := private.find_company(company);
begin
  insert into public.people (id, company_id, name, role) values (person, company, btrim(person_name), person_role);
  perform private.write_log(admin, 'Added ' || private.label(person) || ' to ' || target.name || case person_role when 'admin' then ' as an admin' else '' end);
end
$$;

create function public.admin_rename_person(person uuid, new_name text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  admin text := private.require_admin();
  target public.people := private.find_person(person);
  old_label text := private.label(person);
begin
  if target.name = btrim(new_name) then return; end if;
  update public.people set name = btrim(new_name) where id = person;
  perform private.write_log(admin, 'Renamed ' || old_label || ' to ' || btrim(new_name));
end
$$;

-- These two are written down first, and Supabase Auth makes the change right after. If that fails, the site calls
-- admin_step_failed, so the log always tells the truth.
create function public.admin_change_email(person uuid, new_email text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  admin text := private.require_admin();
  target public.people := private.find_person(person);
begin
  perform public.admin_check_email(new_email);
  perform private.write_log(admin, 'Changed the email of ' || private.label(target.id) || ' to ' || lower(btrim(new_email)));
end
$$;

create function public.admin_reset_password(person uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  admin text := private.require_admin();
  target public.people := private.find_person(person);
begin
  update public.people set must_choose_password = true where id = target.id;
  perform private.end_sessions(array[target.id]);
  perform private.write_log(admin, 'Reset the password of ' || private.label(target.id));
end
$$;

create function public.admin_step_failed(person uuid, step text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  admin text := private.require_admin();
begin
  perform private.write_log(admin, case step when 'email' then 'The new email' else 'The new password' end
    || ' for ' || coalesce(private.label(person), 'someone') || ' did not go through');
end
$$;

create function public.admin_sign_out(person uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  admin text := private.require_admin();
  target public.people := private.find_person(person);
begin
  perform private.end_sessions(array[target.id]);
  perform private.write_log(admin, 'Signed out ' || private.label(target.id) || ' on every device');
end
$$;

create function public.admin_disable_person(person uuid, disable boolean) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  admin text := private.require_admin();
  target public.people := private.find_person(person);
begin
  update public.people set disabled_at = case when disable then coalesce(disabled_at, now()) end where id = target.id;
  if disable then perform private.end_sessions(array[target.id]); end if;
  perform private.write_log(admin, case when disable then 'Disabled ' else 'Enabled ' end || private.label(target.id));
end
$$;

create function public.admin_set_role(person uuid, new_role text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  admin text := private.require_admin();
  target public.people := private.find_person(person);
begin
  if target.role = new_role then return; end if;
  update public.people set role = new_role where id = target.id;
  -- Students sign in without a code, so the authenticator goes too.
  if new_role = 'student' then delete from auth.mfa_factors where user_id = target.id; end if;
  perform private.write_log(admin, case new_role when 'admin' then 'Made ' || private.label(target.id) || ' an admin'
    else 'Took admin away from ' || private.label(target.id) end);
end
$$;

-- For an admin who lost the phone with their authenticator app. They set up a new one at the next sign-in.
create function public.admin_reset_authenticator(person uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  admin text := private.require_admin();
  target public.people := private.find_person(person);
begin
  delete from auth.mfa_factors where user_id = target.id;
  perform private.end_sessions(array[target.id]);
  perform private.write_log(admin, 'Reset the authenticator app of ' || private.label(target.id));
end
$$;

-- Deletes the login, which ends every session. The company's houses stay.
create function public.admin_remove_person(person uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  admin text := private.require_admin();
  target public.people := private.find_person(person);
  company public.companies := private.find_company(target.company_id);
begin
  perform private.write_log(admin, 'Removed ' || private.label(target.id) || ' from ' || company.name);
  delete from auth.users where id = target.id;
end
$$;

create function public.admin_set_plan(new_plan text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  admin text := private.require_admin();
begin
  update private.settings set plan = new_plan where plan <> new_plan;
  if found then perform private.write_log(admin, 'Set the Supabase plan to ' || initcap(new_plan)); end if;
end
$$;

do $$
declare
  action text;
begin
  -- Everyone signed in may call these. Each one starts by turning away anybody who is not an admin.
  for action in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'admin\_%' and p.proname <> 'admin_exists' loop
    execute 'grant execute on function ' || action || ' to authenticated';
  end loop;
end
$$;

-- ---------------------------------------------------------------- the daily cleanup

-- Companies deleted more than 30 days ago. The site removes their files first, then calls cleanup_company.
create function public.cleanup_list_companies() returns table (id uuid, name text)
language sql stable security definer set search_path = ''
as $$
  select c.id, c.name from public.companies c where c.deleted_at < now() - interval '30 days'
$$;

create function public.cleanup_company(company uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  target public.companies;
begin
  -- Checked again here, in case it was restored a moment ago.
  select * into target from public.companies c where c.id = company and c.deleted_at < now() - interval '30 days' for update;
  if target.id is null then return; end if;
  if exists (select from storage.objects o where split_part(o.name, '/', 1) = company::text) then
    raise exception 'The files of this company are still there.' using errcode = 'P0001';
  end if;
  delete from auth.users where id = any (private.people_of(company));
  delete from public.companies where id = company;
  perform private.write_log('Daily cleanup', 'Permanently deleted the company ' || target.name || ', 30 days after it was deleted');
end
$$;

-- Houses past their 30 days, and logins that belong to nobody. Returns how many of each.
create function public.cleanup_rest() returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  houses integer;
  logins integer;
begin
  delete from public.houses where deleted_at < now() - interval '30 days';
  get diagnostics houses = row_count;
  delete from auth.users u where u.created_at < now() - interval '1 day' and not exists (select from public.people p where p.id = u.id);
  get diagnostics logins = row_count;
  delete from private.sign_in_tries where tried_at < now() - interval '15 minutes';
  update private.settings set last_cleanup = now() where only_row;
  return jsonb_build_object('houses', houses, 'logins', logins);
end
$$;

-- Every file of one company, for the site to remove.
create function public.cleanup_list_files(company uuid) returns table (path text)
language sql stable security definer set search_path = ''
as $$
  select o.name from storage.objects o where o.bucket_id = 'receipts' and split_part(o.name, '/', 1) = company::text limit 1000
$$;

grant execute on function public.cleanup_list_companies(), public.cleanup_company(uuid), public.cleanup_rest(), public.cleanup_list_files(uuid) to service_role;

-- ---------------------------------------------------------------- the setup check

-- What `npm run check-setup` reads to prove a project was set up right.
create function public.setup_report() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'adminExists', public.admin_exists(),
    'tablesWithoutRules', (
      select coalesce(jsonb_agg(c.oid::regclass::text), '[]') from pg_class c
      where c.relnamespace in ('public'::regnamespace, 'private'::regnamespace) and c.relkind in ('r', 'p') and not c.relrowsecurity
    ),
    'openToEveryone', (
      select coalesce(jsonb_agg(distinct x.name), '[]') from (
        select c.oid::regclass::text as name from pg_class c, aclexplode(c.relacl) a
        where c.relnamespace in ('public'::regnamespace, 'private'::regnamespace) and a.grantee in (0, 'anon'::regrole)
        union all
        select p.oid::regprocedure::text from pg_proc p, aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
        where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace) and a.grantee in (0, 'anon'::regrole)
      ) x
    ),
    'publicBuckets', (select coalesce(jsonb_agg(b.id), '[]') from storage.buckets b where b.public),
    'filesAreSetUp', exists (select from storage.buckets b where b.id = 'receipts')
  )
$$;
grant execute on function public.setup_report() to service_role;
