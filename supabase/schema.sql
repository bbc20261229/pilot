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
  reason text not null,
  created_at timestamptz not null default now()
);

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
