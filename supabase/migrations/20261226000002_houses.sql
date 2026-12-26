-- The houses each company is working on, and the private place for their files.

create table public.houses (
  -- Made by the browser, so a house can be started with no signal and saved later.
  id uuid primary key,
  company_id uuid not null default private.my_company() references public.companies (id) on delete cascade,
  -- Everything typed into the calculators. The site checks every field when it reads this back.
  deal jsonb not null check (jsonb_typeof(deal) = 'object' and length(deal::text) <= 40000),
  address text not null generated always as (left(btrim(coalesce(deal ->> 'address', '')), 200)) stored,
  -- Goes up with every save.
  revision integer not null default 1,
  updated_by uuid references public.people (id) on delete set null,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  -- Set when someone deletes the house. It can be brought back for 30 days.
  deleted_at timestamptz
);
create index houses_company on public.houses (company_id, updated_at desc);
create index houses_updated_by on public.houses (updated_by);

alter table public.houses enable row level security;
create policy "People work on their own company's houses" on public.houses
  for all to authenticated
  using (company_id = (select private.my_company()))
  with check (company_id = (select private.my_company()));
-- Nobody can move a house to another company, or remove one for good. Only the daily cleanup does that.
grant select, insert (id, deal), update (deal, deleted_at) on public.houses to authenticated;
grant select, insert, update, delete on public.houses to service_role;

create function private.stamp_house() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  -- The daily cleanup and the test data say exactly what they mean. People do not get to pick these.
  if auth.uid() is null then return new; end if;
  new.updated_at := now();
  new.updated_by := auth.uid();
  if tg_op = 'UPDATE' then
    new.revision := old.revision + 1;
    -- The 30 days start on the day it is deleted, whatever date was sent.
    if new.deleted_at is not null then
      new.deleted_at := coalesce(old.deleted_at, now());
    end if;
  end if;
  return new;
end
$$;
create trigger stamp_house before insert or update of deal, deleted_at on public.houses
  for each row execute function private.stamp_house();

-- Saves the fields someone changed and leaves the rest alone, so two people can work on one house at the same
-- time. Returns the whole house as it is now, or nothing when it is not theirs. It runs with their own rights.
create function public.save_house(house uuid, changes jsonb, is_new boolean) returns setof public.houses
language plpgsql set search_path = ''
as $$
begin
  return query
    update public.houses h
    set deal = h.deal || changes || jsonb_build_object(
      'rehabItems', coalesce(h.deal -> 'rehabItems', '{}') || coalesce(changes -> 'rehabItems', '{}'))
    where h.id = house
    returning h.*;
  if not found and is_new then
    return query insert into public.houses (id, deal) values (house, changes) returning *;
  end if;
end
$$;
grant execute on function public.save_house(uuid, jsonb, boolean) to authenticated;

-- ---------------------------------------------------------------- files

-- Private, so a file only opens through a short-lived link. Each company has its own folder, named by its id.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('receipts', 'receipts', false, 10485760, array['image/jpeg', 'image/png', 'image/heic', 'image/heif', 'application/pdf']);

create policy "People open their own company's files" on storage.objects
  for select to authenticated
  using (bucket_id = 'receipts' and (storage.foldername(name))[1] = (select private.my_company())::text);
create policy "People add files for their own company" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'receipts' and (storage.foldername(name))[1] = (select private.my_company())::text);
