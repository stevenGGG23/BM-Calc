-- Everyone signs in with an email and a password, admins too. This takes out the authenticator app: the rule that
-- asked for its code, the admin action that reset it, and any app that was already set up.

-- Fully signed in: an account that works, with a password they chose themselves.
create or replace function private.signed_in_fully(person public.people) returns boolean
language sql stable set search_path = ''
as $$
  select person.id is not null
    and not person.must_choose_password
$$;

create or replace function public.my_session() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'id', me.id,
    'name', me.name,
    'email', login.email,
    'role', me.role,
    'company', jsonb_build_object('id', company.id, 'name', company.name),
    'mustChoosePassword', me.must_choose_password
  )
  from private.me() me
  join auth.users login on login.id = me.id
  join public.companies company on company.id = me.company_id
$$;

create or replace function public.admin_overview() returns jsonb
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
        'mustChoosePassword', p.must_choose_password, 'lastSignIn', u.last_sign_in_at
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

create or replace function public.admin_set_role(person uuid, new_role text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  admin text := private.require_admin();
  target public.people := private.find_person(person);
begin
  if target.role = new_role then return; end if;
  update public.people set role = new_role where id = target.id;
  perform private.write_log(admin, case new_role when 'admin' then 'Made ' || private.label(target.id) || ' an admin'
    else 'Took admin away from ' || private.label(target.id) end);
end
$$;

drop function public.admin_reset_authenticator(uuid);

delete from auth.mfa_factors;
