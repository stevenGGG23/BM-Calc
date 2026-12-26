-- The expense tracker: bills, payments, refunds, receipts, draws, categories, and stores and subs.
-- Money is whole cents everywhere.

create domain public.cents as bigint check (value between 0 and 100000000000);

-- What the house may cost to fix. Null until someone sets it.
alter table public.houses add column budget public.cents;
grant update (budget) on public.houses to authenticated;

-- Every table below names its company next to its house or bill, and the database checks that the two belong
-- together. So a row can never point at another company's house.
alter table public.houses add unique (id, company_id);

create table public.vendors (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null default private.my_company() references public.companies (id) on delete cascade,
  name text not null check (btrim(name) <> '' and length(name) <= 120),
  -- The same for "Home Depot", "home-depot" and "HOME DEPOT", so one store is never in the list twice.
  key text not null generated always as (coalesce(nullif(regexp_replace(replace(lower(name), '&', 'and'), '[^a-z0-9]', '', 'g'), ''), lower(btrim(name)))) stored,
  -- Set when it was merged into another one. The old name is kept, so typing it finds the right one.
  merged_into uuid,
  created_at timestamptz not null default now(),
  unique (id, company_id),
  unique (company_id, key),
  foreign key (merged_into, company_id) references public.vendors (id, company_id) on delete cascade
);
create index vendors_merged on public.vendors (merged_into, company_id);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null default private.my_company() references public.companies (id) on delete cascade,
  name text not null check (btrim(name) <> '' and length(name) <= 60),
  position integer not null default 1000,
  unique (id, company_id)
);
create unique index categories_name on public.categories (company_id, lower(btrim(name)));

create table public.category_budgets (
  house_id uuid not null,
  category_id uuid not null,
  company_id uuid not null default private.my_company(),
  budget public.cents not null,
  primary key (house_id, category_id),
  foreign key (house_id, company_id) references public.houses (id, company_id) on delete cascade,
  foreign key (category_id, company_id) references public.categories (id, company_id) on delete cascade
);
create index category_budgets_category on public.category_budgets (category_id, company_id);

create table public.bills (
  -- Made by the browser, so trying again after a lost signal never adds a bill twice.
  id uuid primary key,
  company_id uuid not null default private.my_company(),
  house_id uuid not null,
  billed_on date not null check (billed_on between '2000-01-01' and '2100-01-01'),
  vendor_id uuid,
  description text not null default '' check (length(description) <= 500),
  total public.cents not null,
  category_id uuid,
  job_status text not null default 'Not started' check (job_status in ('Not started', 'In progress', 'Done')),
  note text not null default '' check (length(note) <= 2000),
  revision integer not null default 1,
  -- Which save this version came from.
  last_save uuid,
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, house_id, company_id),
  foreign key (house_id, company_id) references public.houses (id, company_id) on delete cascade,
  foreign key (vendor_id, company_id) references public.vendors (id, company_id) on delete set null (vendor_id),
  foreign key (category_id, company_id) references public.categories (id, company_id) on delete set null (category_id)
);
create index bills_house on public.bills (house_id, company_id);
create index bills_vendor on public.bills (vendor_id, company_id);
create index bills_category on public.bills (category_id, company_id);

-- Payments, and refunds for things that went back. They belong to a draw one by one, because one bill can be
-- paid across two draws.
create table public.payments (
  id uuid primary key,
  company_id uuid not null default private.my_company(),
  house_id uuid not null,
  bill_id uuid not null,
  is_refund boolean not null default false,
  -- A refund counts as money back only once it has arrived.
  received boolean not null default true,
  paid_on date not null check (paid_on between '2000-01-01' and '2100-01-01'),
  amount public.cents not null check (amount > 0),
  method text not null check (method in ('Cash', 'Zelle', 'Venmo', 'Check', 'Card', 'Other')),
  -- A check number or the nickname of a card. Anything as long as a card number is refused.
  detail text not null default '' check (length(detail) <= 40 and length(regexp_replace(detail, '[^0-9]', '', 'g')) < 12),
  draw smallint check (draw between 1 and 99),
  note text not null default '' check (length(note) <= 500),
  position integer not null default 0,
  check (is_refund or received),
  foreign key (bill_id, house_id, company_id) references public.bills (id, house_id, company_id) on delete cascade
);
create index payments_bill on public.payments (bill_id, house_id, company_id);

create table public.receipts (
  id uuid primary key,
  company_id uuid not null default private.my_company(),
  house_id uuid not null,
  bill_id uuid not null,
  -- Where the file is: the company's folder, then the house's, then this id.
  path text not null unique,
  name text not null check (btrim(name) <> '' and length(name) <= 200),
  type text not null check (type in ('image/jpeg', 'image/png', 'image/heic', 'image/heif', 'application/pdf')),
  bytes integer not null check (bytes between 1 and 10485760),
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  check (path ~ ('^' || company_id || '/' || house_id || '/' || id || '\.[a-z]{3,4}$')),
  foreign key (bill_id, house_id, company_id) references public.bills (id, house_id, company_id) on delete cascade
);
create index receipts_bill on public.receipts (bill_id, house_id, company_id);

create table public.draws (
  house_id uuid not null,
  number smallint not null check (number between 1 and 99),
  company_id uuid not null default private.my_company(),
  requested public.cents,
  received public.cents,
  received_on date check (received_on between '2000-01-01' and '2100-01-01'),
  note text not null default '' check (length(note) <= 500),
  primary key (house_id, number),
  foreign key (house_id, company_id) references public.houses (id, company_id) on delete cascade
);
create index draws_house on public.draws (house_id, company_id);

-- ---------------------------------------------------------------- who may do what

do $$
declare
  name text;
begin
  foreach name in array array['vendors', 'categories', 'category_budgets', 'bills', 'payments', 'receipts', 'draws'] loop
    execute format('alter table public.%I enable row level security', name);
    execute format(
      'create policy "People work on their own company''s %s" on public.%I for all to authenticated
         using (company_id = (select private.my_company())) with check (company_id = (select private.my_company()))', replace(name, '_', ' '), name);
    execute format('grant select on public.%I to authenticated', name);
    execute format('grant select, insert, update, delete on public.%I to service_role', name);
  end loop;
end
$$;
-- Nobody can move a row to another company or house, or remove a bill or receipt for good while its file is still there.
grant insert (name), update (name, merged_into) on public.vendors to authenticated;
grant insert (name, position), update (name, position), delete on public.categories to authenticated;
grant insert (house_id, category_id, budget), update (budget, house_id, category_id), delete on public.category_budgets to authenticated;
grant insert (id, house_id, billed_on, vendor_id, description, total, category_id, job_status, note, last_save),
  update (billed_on, vendor_id, description, total, category_id, job_status, note, last_save, revision, deleted_at) on public.bills to authenticated;
grant insert (id, house_id, bill_id, is_refund, received, paid_on, amount, method, detail, draw, note, position), delete on public.payments to authenticated;
grant insert (id, house_id, bill_id, path, name, type, bytes), update (deleted_at) on public.receipts to authenticated;
grant insert (house_id, number, requested, received, received_on, note), update (house_id, number, requested, received, received_on, note), delete on public.draws to authenticated;

-- ---------------------------------------------------------------- the list every company starts with

create function private.add_categories(company uuid) returns void
language sql security definer set search_path = ''
as $$
  insert into public.categories (company_id, name, position)
  select company, name, place from unnest(array[
    'Permits and plans', 'Demolition and dumpster', 'Foundation', 'Framing and drywall', 'Roof and gutters', 'Siding and exterior',
    'Windows and doors', 'Electrical', 'Plumbing', 'Heating and air', 'Insulation', 'Kitchen', 'Bathrooms', 'Flooring', 'Paint',
    'Appliances', 'Landscaping', 'Materials and tools', 'Cleaning', 'Other'
  ]) with ordinality as list (name, place)
$$;
create function private.start_company() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.add_categories(new.id);
  return new;
end
$$;
create trigger start_company after insert on public.companies for each row execute function private.start_company();
select private.add_categories(id) from public.companies;

-- ---------------------------------------------------------------- reading and saving. These run with the person's own rights

-- Everything the Expenses tab of one house shows, in one trip.
create function public.expense_book(house uuid) returns jsonb
language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'house', h.id,
    'address', h.address,
    'budget', h.budget,
    'bills', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', b.id, 'revision', b.revision, 'date', b.billed_on, 'vendor', b.vendor_id, 'description', b.description, 'cents', b.total,
        'category', b.category_id, 'status', b.job_status, 'note', b.note, 'createdAt', b.created_at,
        'payments', coalesce(p.payments, '[]'), 'refunds', coalesce(p.refunds, '[]'), 'receipts', coalesce(r.receipts, '[]')
      ) order by b.created_at, b.id), '[]')
      from public.bills b
      left join (
        select p.bill_id,
          jsonb_agg(jsonb_build_object('id', p.id, 'date', p.paid_on, 'cents', p.amount, 'method', p.method, 'detail', p.detail, 'draw', p.draw, 'note', p.note)
            order by p.position) filter (where not p.is_refund) as payments,
          jsonb_agg(jsonb_build_object('id', p.id, 'date', p.paid_on, 'cents', p.amount, 'method', p.method, 'detail', p.detail, 'draw', p.draw, 'note', p.note, 'received', p.received)
            order by p.position) filter (where p.is_refund) as refunds
        from public.payments p where p.house_id = h.id group by p.bill_id
      ) p on p.bill_id = b.id
      left join (
        select r.bill_id, jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name, 'type', r.type, 'bytes', r.bytes) order by r.created_at, r.id) as receipts
        from public.receipts r where r.house_id = h.id and r.deleted_at is null group by r.bill_id
      ) r on r.bill_id = b.id
      where b.house_id = h.id and b.deleted_at is null
    ),
    'vendors', (
      select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'name', v.name, 'aliases',
        (select coalesce(jsonb_agg(old.name order by old.name), '[]') from public.vendors old where old.merged_into = v.id)) order by lower(v.name)), '[]')
      from public.vendors v where v.merged_into is null
    ),
    'categories', (
      select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'budget',
        (select cb.budget from public.category_budgets cb where cb.house_id = h.id and cb.category_id = c.id)) order by c.position, lower(c.name)), '[]')
      from public.categories c
    ),
    'draws', (
      select coalesce(jsonb_agg(jsonb_build_object('number', d.number, 'requested', d.requested, 'received', d.received, 'date', coalesce(d.received_on::text, ''), 'note', d.note) order by d.number), '[]')
      from public.draws d where d.house_id = h.id
    )
  )
  from public.houses h where h.id = house and h.deleted_at is null
$$;

-- The store or sub with this name, made if it is new. A name that was merged gives the one it was merged into.
create function public.find_or_add_vendor(vendor_name text) returns uuid
language plpgsql set search_path = ''
as $$
declare
  found uuid;
begin
  if btrim(coalesce(vendor_name, '')) = '' then return null; end if;
  insert into public.vendors (name) values (btrim(vendor_name)) on conflict (company_id, key) do nothing returning id into found;
  if found is null then
    select coalesce(v.merged_into, v.id) into found from public.vendors v
    where v.key = coalesce(nullif(regexp_replace(replace(lower(vendor_name), '&', 'and'), '[^a-z0-9]', '', 'g'), ''), lower(btrim(vendor_name)));
  end if;
  return found;
end
$$;

-- Saves a bill with all of its payments and refunds at once, so it is never half saved.
create function public.save_bill(house uuid, bill jsonb, save uuid) returns void
language plpgsql set search_path = ''
as $$
declare
  this uuid := (bill ->> 'id')::uuid;
  now_saved public.bills;
begin
  if not exists (select from public.houses h where h.id = house and h.deleted_at is null) then
    raise exception 'That house is not in your list.' using errcode = 'P0001';
  end if;
  select * into now_saved from public.bills b where b.id = this for update;
  -- The same save again, after an answer that got lost on the way.
  if now_saved.last_save = save then return; end if;
  if now_saved.id is null then
    if (bill ->> 'revision')::integer > 0 then
      raise exception 'This bill was deleted for good.' using errcode = 'P0001';
    end if;
    insert into public.bills (id, house_id, billed_on, vendor_id, description, total, category_id, job_status, note, last_save)
    values (this, house, (bill ->> 'date')::date, public.find_or_add_vendor(bill ->> 'vendorName'), bill ->> 'description', (bill ->> 'cents')::bigint,
      (bill ->> 'category')::uuid, bill ->> 'status', bill ->> 'note', save);
  else
    if now_saved.house_id <> house or now_saved.revision <> (bill ->> 'revision')::integer then
      raise exception 'Someone else changed this bill while it was open here. Close it and open it again to see their version.' using errcode = 'P0001';
    end if;
    update public.bills b
    set billed_on = (bill ->> 'date')::date, vendor_id = public.find_or_add_vendor(bill ->> 'vendorName'), description = bill ->> 'description',
      total = (bill ->> 'cents')::bigint, category_id = (bill ->> 'category')::uuid, job_status = bill ->> 'status', note = bill ->> 'note',
      last_save = save, revision = b.revision + 1
    where b.id = this;
    delete from public.payments p where p.bill_id = this;
  end if;
  insert into public.payments (id, house_id, bill_id, is_refund, received, paid_on, amount, method, detail, draw, note, position)
  select (p ->> 'id')::uuid, house, this, (p ->> 'refund')::boolean, (p ->> 'received')::boolean, (p ->> 'date')::date, (p ->> 'cents')::bigint,
    p ->> 'method', p ->> 'detail', (p ->> 'draw')::smallint, p ->> 'note', place
  from jsonb_array_elements(bill -> 'payments') with ordinality as list (p, place);
end
$$;

-- Moves every bill from one name to the other. The old name is remembered.
create function public.merge_vendors(old_vendor uuid, into_vendor uuid) returns void
language plpgsql set search_path = ''
as $$
begin
  if old_vendor = into_vendor or (select count(*) from public.vendors v where v.id in (old_vendor, into_vendor) and v.merged_into is null) <> 2 then
    raise exception 'Pick two different names from the list.' using errcode = 'P0001';
  end if;
  update public.bills set vendor_id = into_vendor where vendor_id = old_vendor;
  update public.vendors set merged_into = into_vendor where id = old_vendor or merged_into = old_vendor;
end
$$;

grant execute on function public.expense_book(uuid), public.find_or_add_vendor(text), public.save_bill(uuid, jsonb, uuid), public.merge_vendors(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------- deleting for good. Only the site itself can run these

-- Takes out bills and receipts that were deleted and not brought back in time, and returns the files to remove.
-- The rows go first: if removing a file fails, the daily cleanup finds a file that belongs to nothing.
create function public.purge_expenses(older_than interval, only_house uuid default null, only_id uuid default null) returns table (path text)
language sql security definer set search_path = ''
as $$
  with old_bills as (
    select b.id from public.bills b
    where b.deleted_at < now() - older_than and (only_house is null or b.house_id = only_house) and (only_id is null or b.id = only_id)
  ), old_receipts as (
    select r.id, r.path from public.receipts r
    where r.bill_id in (select id from old_bills)
      or (r.deleted_at < now() - older_than and (only_house is null or r.house_id = only_house) and (only_id is null or r.id = only_id))
  ), gone_receipts as (
    delete from public.receipts r where r.id in (select id from old_receipts)
  ), gone_bills as (
    delete from public.bills b where b.id in (select id from old_bills)
  )
  select path from old_receipts
$$;

-- Files that belong to no receipt: an upload nobody finished, or a house that was deleted for good. A day old
-- at least, so an upload that is still going is left alone.
create function public.cleanup_list_loose_files() returns table (path text)
language sql stable security definer set search_path = ''
as $$
  select o.name from storage.objects o
  where o.bucket_id = 'receipts' and o.created_at < now() - interval '1 day' and not exists (select from public.receipts r where r.path = o.name)
  limit 1000
$$;
grant execute on function public.purge_expenses(interval, uuid, uuid), public.cleanup_list_loose_files() to service_role;
