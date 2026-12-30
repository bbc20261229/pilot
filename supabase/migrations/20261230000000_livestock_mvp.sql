alter table public.transactions add column if not exists notes text;
alter table public.supply_inventory
  add column if not exists low_stock_threshold numeric(14, 3) not null default 0
  check (low_stock_threshold >= 0);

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
