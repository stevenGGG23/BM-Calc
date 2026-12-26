-- The progress of each house in stages, and one page with a company's subs and lenders.

-- ---------------------------------------------------------------- stages

create table public.stages (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null default private.my_company(),
  house_id uuid not null,
  name text not null check (btrim(name) <> '' and length(name) <= 80),
  -- How much of the job this is. The percent is the worth of what is done out of the worth of everything.
  worth smallint not null default 10 check (worth between 0 and 1000),
  position integer not null default 0,
  -- The day it was ticked, or the day someone typed instead. Null while it is not done.
  done_on date check (done_on between '2000-01-01' and '2100-01-01'),
  note text not null default '' check (length(note) <= 500),
  foreign key (house_id, company_id) references public.houses (id, company_id) on delete cascade
);
create index stages_house on public.stages (house_id, company_id, position);

create function private.add_stages(house uuid, company uuid) returns void
language sql security definer set search_path = ''
as $$
  insert into public.stages (house_id, company_id, name, worth, position)
  select house, company, name, worth, place from (values
    (1, 'Demo', 10), (2, 'Framing', 10), (3, 'Rough plumbing, electrical and HVAC', 15), (4, 'Insulation', 5), (5, 'Drywall', 10),
    (6, 'Cabinets and tile', 15), (7, 'Paint', 10), (8, 'Flooring', 10), (9, 'Fixtures and finish work', 10), (10, 'Final clean and inspection', 5)
  ) as list (place, name, worth)
$$;
create function private.start_house() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.add_stages(new.id, new.company_id);
  return new;
end
$$;
create trigger start_house after insert on public.houses for each row execute function private.start_house();
select private.add_stages(id, company_id) from public.houses;

-- ---------------------------------------------------------------- lenders. Subs are in the list of stores and subs that bills already use

create domain public.no_tax_id as text not null check (value !~ '(^|[^0-9])([0-9]{3}-[0-9]{2}-[0-9]{4}|[0-9]{2}-[0-9]{7})([^0-9]|$)');

create table public.lenders (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null default private.my_company() references public.companies (id) on delete cascade,
  name text not null check (btrim(name) <> '' and length(name) <= 120),
  business public.no_tax_id default '' check (length(business) <= 120),
  loan_type public.no_tax_id default '' check (length(loan_type) <= 60),
  phone text not null default '' check (length(phone) <= 40),
  email text not null default '' check (length(email) <= 200),
  note public.no_tax_id default '' check (length(note) <= 2000),
  w9_received boolean not null default false,
  w9_on date check (w9_on between '2000-01-01' and '2100-01-01'),
  deleted_at timestamptz
);
create index lenders_company on public.lenders (company_id);

-- A store is only in the list of subs when someone puts it there. Taking it out again keeps its bills and what was typed about it.
alter table public.vendors
  add column is_sub boolean not null default false,
  add column business public.no_tax_id default '' check (length(business) <= 120),
  add column trade public.no_tax_id default '' check (length(trade) <= 60),
  add column phone text not null default '' check (length(phone) <= 40),
  add column email text not null default '' check (length(email) <= 200),
  add column note public.no_tax_id default '' check (length(note) <= 2000),
  add column w9_received boolean not null default false,
  add column w9_on date check (w9_on between '2000-01-01' and '2100-01-01');

-- ---------------------------------------------------------------- who may do what

do $$
declare
  name text;
begin
  foreach name in array array['stages', 'lenders'] loop
    execute format('alter table public.%I enable row level security', name);
    execute format(
      'create policy "People work on their own company''s %s" on public.%I for all to authenticated
         using (company_id = (select private.my_company())) with check (company_id = (select private.my_company()))', name, name);
    execute format('grant select on public.%I to authenticated', name);
    execute format('grant select, insert, update, delete on public.%I to service_role', name);
  end loop;
end
$$;
grant insert (id, house_id, name, worth, position, done_on, note), update (name, worth, position, done_on, note), delete on public.stages to authenticated;
grant insert (id, name, business, loan_type, phone, email, note, w9_received, w9_on),
  update (name, business, loan_type, phone, email, note, w9_received, w9_on, deleted_at) on public.lenders to authenticated;
grant update (is_sub, business, trade, phone, email, note, w9_received, w9_on) on public.vendors to authenticated;

-- A deleted house is read-only, and that goes for its stages too.
create trigger guard_house before insert or update or delete on public.stages for each row execute function private.guard_house_parts();

-- ---------------------------------------------------------------- reading and saving. These run with the person's own rights

-- Puts the stages of a house in the order of this list.
create function public.order_stages(house uuid, stage_ids uuid[]) returns void
language sql set search_path = ''
as $$
  update public.stages s set position = list.place
  from unnest(stage_ids) with ordinality as list (id, place) where s.id = list.id and s.house_id = house
$$;

-- For the list of houses: how far each one is.
create function public.house_progress() returns jsonb
language sql stable set search_path = ''
as $$
  select coalesce(jsonb_object_agg(house_id, stages), '{}') from (
    select s.house_id, jsonb_agg(jsonb_build_object('name', s.name, 'worth', s.worth, 'date', coalesce(s.done_on::text, '')) order by s.position, s.name) as stages
    from public.stages s group by s.house_id
  ) as each
$$;

-- The whole page of subs and lenders, with every bill of each sub from every house that is not deleted.
create function public.contact_book() returns jsonb
language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'subs', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', v.id, 'name', v.name, 'business', v.business, 'trade', v.trade, 'phone', v.phone, 'email', v.email, 'note', v.note,
        'w9', v.w9_received, 'w9On', coalesce(v.w9_on::text, ''), 'bills', coalesce(b.bills, '[]')) order by lower(v.name)), '[]')
      from public.vendors v
      left join (
        select b.vendor_id, jsonb_agg(jsonb_build_object(
          'id', b.id, 'house', h.id, 'address', h.address, 'date', b.billed_on, 'description', b.description, 'cents', b.total,
          'payments', (select coalesce(jsonb_agg(jsonb_build_object('date', p.paid_on, 'cents', p.amount) order by p.paid_on), '[]')
            from public.payments p where p.bill_id = b.id and not p.is_refund),
          'refunds', (select coalesce(jsonb_agg(jsonb_build_object('date', p.paid_on, 'cents', p.amount, 'received', p.received) order by p.paid_on), '[]')
            from public.payments p where p.bill_id = b.id and p.is_refund)
        ) order by b.billed_on desc, b.created_at desc) as bills
        from public.bills b join public.houses h on h.id = b.house_id
        where b.deleted_at is null and h.deleted_at is null
        group by b.vendor_id
      ) b on b.vendor_id = v.id
      where v.is_sub and v.merged_into is null
    ),
    'lenders', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', l.id, 'name', l.name, 'business', l.business, 'trade', l.loan_type, 'phone', l.phone, 'email', l.email, 'note', l.note,
        'w9', l.w9_received, 'w9On', coalesce(l.w9_on::text, '')) order by lower(l.name)), '[]')
      from public.lenders l where l.deleted_at is null
    ),
    -- Names from the bills that nobody put in the list of subs.
    'others', (select coalesce(jsonb_agg(v.name order by lower(v.name)), '[]') from public.vendors v where not v.is_sub and v.merged_into is null)
  )
$$;

-- Everything the Expenses tab of one house shows, in one trip.
create or replace function public.expense_book(house uuid) returns jsonb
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
      select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'name', v.name, 'sub', v.is_sub, 'trade', v.trade, 'aliases',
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

-- Moves every bill from one name to the other. The old name is remembered, and nothing that was typed about a sub gets lost.
create or replace function public.merge_vendors(old_vendor uuid, into_vendor uuid) returns void
language plpgsql set search_path = ''
as $$
begin
  if old_vendor = into_vendor or (select count(*) from public.vendors v where v.id in (old_vendor, into_vendor) and v.merged_into is null) <> 2 then
    raise exception 'Pick two different names from the list.' using errcode = 'P0001';
  end if;
  update public.bills set vendor_id = into_vendor where vendor_id = old_vendor;
  update public.vendors v
  set is_sub = v.is_sub or old.is_sub, business = coalesce(nullif(v.business, ''), old.business), trade = coalesce(nullif(v.trade, ''), old.trade),
    phone = coalesce(nullif(v.phone, ''), old.phone), email = coalesce(nullif(v.email, ''), old.email), note = coalesce(nullif(v.note, ''), old.note),
    w9_received = v.w9_received or old.w9_received, w9_on = coalesce(v.w9_on, old.w9_on)
  from public.vendors old where v.id = into_vendor and old.id = old_vendor;
  update public.vendors set merged_into = into_vendor where id = old_vendor or merged_into = old_vendor;
end
$$;

revoke execute on function public.order_stages(uuid, uuid[]), public.house_progress(), public.contact_book() from public, anon;
grant execute on function public.order_stages(uuid, uuid[]), public.house_progress(), public.contact_book() to authenticated;

-- A deleted lender can be brought back for 30 days, like a house.
create or replace function public.cleanup_rest() returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  houses integer;
  logins integer;
begin
  delete from public.houses where deleted_at < now() - interval '30 days';
  get diagnostics houses = row_count;
  delete from public.lenders where deleted_at < now() - interval '30 days';
  delete from auth.users u where u.created_at < now() - interval '1 day' and not exists (select from public.people p where p.id = u.id);
  get diagnostics logins = row_count;
  delete from private.sign_in_tries where tried_at < now() - interval '15 minutes';
  update private.settings set last_cleanup = now() where only_row;
  return jsonb_build_object('houses', houses, 'logins', logins);
end
$$;
