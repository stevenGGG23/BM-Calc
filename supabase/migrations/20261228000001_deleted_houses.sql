-- A deleted house cannot be changed until it is restored, and it can be restored for 30 days. The site checks this
-- too. These rules also hold for someone who goes around the site.

create function private.guard_deleted_house() returns trigger
language plpgsql set search_path = ''
as $$
begin
  -- The daily cleanup and the setup of tests are not a person.
  if auth.uid() is null or old.deleted_at is null then return new; end if;
  if new.deleted_at is null then
    if old.deleted_at <= now() - interval '30 days' then
      raise exception 'It was deleted more than 30 days ago.' using errcode = 'P0001';
    end if;
  elsif new.deal is distinct from old.deal or new.budget is distinct from old.budget then
    raise exception 'This house was deleted. Restore it to change it.' using errcode = 'P0001';
  end if;
  return new;
end
$$;
-- Triggers run in the order of their names, so this one comes before the one that stamps the date.
create trigger guard_deleted_house before update on public.houses for each row execute function private.guard_deleted_house();

-- The same for everything that belongs to a house.
create function private.guard_house_parts() returns trigger
language plpgsql set search_path = ''
as $$
declare
  house uuid := case when tg_op = 'DELETE' then old.house_id else new.house_id end;
begin
  if auth.uid() is not null and exists (select from public.houses h where h.id = house and h.deleted_at is not null) then
    raise exception 'This house was deleted. Restore it to change it.' using errcode = 'P0001';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end
$$;
create trigger guard_house before insert or update or delete on public.bills for each row execute function private.guard_house_parts();
create trigger guard_house before insert or update or delete on public.payments for each row execute function private.guard_house_parts();
create trigger guard_house before insert or update or delete on public.receipts for each row execute function private.guard_house_parts();
create trigger guard_house before insert or update or delete on public.draws for each row execute function private.guard_house_parts();
create trigger guard_house before insert or update or delete on public.category_budgets for each row execute function private.guard_house_parts();

-- A company can be restored for 30 days too. After that the cleanup may already have started on its files.
create or replace function public.admin_restore_company(company uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  admin text := private.require_admin();
  target public.companies := private.find_company(company);
begin
  if target.deleted_at <= now() - interval '30 days' then
    raise exception 'It was deleted more than 30 days ago.' using errcode = 'P0001';
  end if;
  update public.companies set deleted_at = null where id = company;
  perform private.write_log(admin, 'Restored the company ' || target.name);
end
$$;

-- Files are only ever listed for a company that is past its 30 days at that moment.
create or replace function public.cleanup_list_files(company uuid) returns table (path text)
language sql stable security definer set search_path = ''
as $$
  select o.name from storage.objects o
  where o.bucket_id = 'receipts' and split_part(o.name, '/', 1) = company::text
    and exists (select from public.companies c where c.id = company and c.deleted_at < now() - interval '30 days')
  limit 1000
$$;
