create extension if not exists pgcrypto;

create type public.business_type as enum ('livestock', 'freelancer');
create type public.tax_type as enum ('taxable', 'exempt', 'withholding');
create type public.transaction_type as enum ('sale', 'purchase');
create type public.partner_type as enum ('customer', 'supplier', 'both');
create type public.livestock_change_type as enum ('stocking', 'breeding', 'shipment', 'mortality');

create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  business_name text not null default '',
  business_type public.business_type not null default 'freelancer',
  tax_type public.tax_type not null default 'taxable',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (user_id, business_name, business_type)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'business_name', ''),
    case
      when new.raw_user_meta_data ->> 'business_type' = 'livestock'
        then 'livestock'::public.business_type
      else 'freelancer'::public.business_type
    end
  )
  on conflict (user_id) do update
    set business_name = excluded.business_name,
        business_type = excluded.business_type,
        updated_at = now();
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create table public.partners (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  business_number text,
  contact text,
  partner_type public.partner_type not null default 'both',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  transaction_date date not null default current_date,
  transaction_type public.transaction_type not null,
  tax_type public.tax_type not null,
  amount numeric(14, 2) not null check (amount >= 0),
  vat_amount numeric(14, 2) not null default 0 check (vat_amount >= 0),
  item_name text not null,
  partner_id uuid,
  receipt_image_url text,
  receipt_url text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint transactions_partner_owner_fk
    foreign key (partner_id, user_id)
    references public.partners (id, user_id)
    on delete set null (partner_id)
);

create table public.livestock_inventory (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  change_date date not null default current_date,
  species text not null,
  change_type public.livestock_change_type not null,
  head_count integer not null check (head_count > 0),
  unit_price numeric(14, 2) check (unit_price is null or unit_price >= 0),
  notes text,
  created_at timestamptz not null default now()
);

create table public.supply_inventory (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  movement_date date not null default current_date,
  item_name text not null,
  unit text not null,
  current_quantity numeric(14, 3) not null check (current_quantity >= 0),
  quantity_change numeric(14, 3) not null,
  low_stock_threshold numeric(14, 3) not null default 0 check (low_stock_threshold >= 0),
  reason text not null,
  created_at timestamptz not null default now()
);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'receipts',
  'receipts',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Users read own receipt files" on storage.objects;
create policy "Users read own receipt files"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "Users upload own receipt files" on storage.objects;
create policy "Users upload own receipt files"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "Users update own receipt files" on storage.objects;
create policy "Users update own receipt files"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "Users delete own receipt files" on storage.objects;
create policy "Users delete own receipt files"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'receipts'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create or replace function public.record_livestock_movement(
  p_change_date date,
  p_species text,
  p_change_type public.livestock_change_type,
  p_head_count integer,
  p_unit_price numeric,
  p_notes text
)
returns public.livestock_inventory
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_current_heads bigint;
  v_movement public.livestock_inventory;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;
  if length(btrim(p_species)) = 0 or p_head_count <= 0 then
    raise exception 'Species and a positive head count are required';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_user_id::text || ':' || lower(btrim(p_species)), 0)
  );

  select coalesce(sum(
    case when change_type in ('stocking', 'breeding') then head_count else -head_count end
  ), 0)
    into v_current_heads
    from public.livestock_inventory
    where user_id = v_user_id
      and lower(species) = lower(btrim(p_species));

  if p_change_type in ('shipment', 'mortality') and v_current_heads < p_head_count then
    raise exception 'Livestock count cannot become negative';
  end if;

  insert into public.livestock_inventory (
    user_id, change_date, species, change_type, head_count, unit_price, notes
  ) values (
    v_user_id, p_change_date, btrim(p_species), p_change_type, p_head_count, p_unit_price, p_notes
  )
  returning * into v_movement;

  return v_movement;
end;
$$;

revoke all on function public.record_livestock_movement(date, text, public.livestock_change_type, integer, numeric, text) from public;
grant execute on function public.record_livestock_movement(date, text, public.livestock_change_type, integer, numeric, text) to authenticated;

create or replace function public.record_supply_movement(
  p_item_name text,
  p_unit text,
  p_quantity_change numeric,
  p_low_stock_threshold numeric,
  p_reason text,
  p_movement_date date default current_date
)
returns public.supply_inventory
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_current_quantity numeric(14, 3);
  v_existing_unit text;
  v_movement public.supply_inventory;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;
  if length(btrim(p_item_name)) = 0 or length(btrim(p_unit)) = 0 or length(btrim(p_reason)) = 0 then
    raise exception 'Item name, unit, and reason are required';
  end if;
  if p_quantity_change = 0 then
    raise exception 'Quantity change cannot be zero';
  end if;
  if p_low_stock_threshold < 0 then
    raise exception 'Low stock threshold cannot be negative';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_user_id::text || ':' || lower(btrim(p_item_name)), 0)
  );

  select coalesce(sum(quantity_change), 0)
    into v_current_quantity
    from public.supply_inventory
    where user_id = v_user_id
      and lower(item_name) = lower(btrim(p_item_name));

  select unit
    into v_existing_unit
    from public.supply_inventory
    where user_id = v_user_id
      and lower(item_name) = lower(btrim(p_item_name))
    limit 1;
  if v_existing_unit is not null and lower(v_existing_unit) <> lower(btrim(p_unit)) then
    raise exception 'Unit does not match existing item unit';
  end if;

  v_current_quantity := v_current_quantity + p_quantity_change;
  if v_current_quantity < 0 then
    raise exception 'Insufficient stock for this movement';
  end if;

  insert into public.supply_inventory (
    user_id, movement_date, item_name, unit, current_quantity, quantity_change,
    low_stock_threshold, reason
  ) values (
    v_user_id, p_movement_date, btrim(p_item_name), btrim(p_unit),
    v_current_quantity, p_quantity_change, p_low_stock_threshold, btrim(p_reason)
  )
  returning * into v_movement;

  return v_movement;
end;
$$;

revoke all on function public.record_supply_movement(text, text, numeric, numeric, text, date) from public;
grant execute on function public.record_supply_movement(text, text, numeric, numeric, text, date) to authenticated;

create index partners_user_id_idx on public.partners (user_id);
create index transactions_user_date_idx on public.transactions (user_id, transaction_date desc);
create index transactions_partner_owner_idx on public.transactions (partner_id, user_id);
create index livestock_inventory_user_date_idx on public.livestock_inventory (user_id, change_date desc);
create index supply_inventory_user_date_idx on public.supply_inventory (user_id, movement_date desc);

alter table public.profiles enable row level security;
alter table public.partners enable row level security;
alter table public.transactions enable row level security;
alter table public.livestock_inventory enable row level security;
alter table public.supply_inventory enable row level security;

create policy "Users manage their own profile"
  on public.profiles for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users manage their own partners"
  on public.partners for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users manage their own transactions"
  on public.transactions for all
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and (
      partner_id is null
      or exists (
        select 1
        from public.partners
        where partners.id = transactions.partner_id
          and partners.user_id = auth.uid()
      )
    )
  );

create policy "Users manage their own livestock inventory"
  on public.livestock_inventory for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users manage their own supply inventory"
  on public.supply_inventory for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
