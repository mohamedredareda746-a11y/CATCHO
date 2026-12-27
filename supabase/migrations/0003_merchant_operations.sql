-- ============================================================================
-- Catch — 0003 Merchant operations
-- Team permissions on profiles, order-scoped customer<->merchant messaging,
-- denormalised merchant_id + indexes on the inventory ledger, and an atomic
-- SECURITY DEFINER stock-adjustment function. The local JSON adapter mirrors
-- this behaviour (applyStockDelta in src/lib/actions.ts + serialized
-- dispatcher in src/lib/handlers.ts); in Supabase mode the RPC is the
-- concurrency-safe path: SELECT ... FOR UPDATE + CHECK (stock >= 0) make
-- negative stock impossible even under parallel checkouts.
-- ============================================================================

-- ---------- Merchant-team roles & permissions on profiles ----------
alter table public.profiles
  add column if not exists merchant_role text
    check (merchant_role is null or merchant_role in ('owner', 'manager', 'staff')),
  add column if not exists merchant_permissions text[] not null default '{}';

comment on column public.profiles.merchant_permissions is
  'Fine-grained merchant-team grants (products.manage, inventory.manage, orders.manage, store.edit, communications.manage, analytics.view, team.manage). Owner implicitly has all.';

-- ---------- Inventory ledger: merchant denormalisation + indexes ----------
alter table public.inventory_movements
  add column if not exists merchant_id uuid references public.merchants(id) on delete cascade;

update public.inventory_movements im
set merchant_id = p.merchant_id
from public.product_variants pv
join public.products p on p.id = pv.product_id
where pv.id = im.variant_id and im.merchant_id is null;

create index if not exists inventory_movements_merchant_idx
  on public.inventory_movements (merchant_id, created_at desc);
create index if not exists inventory_movements_variant_idx
  on public.inventory_movements (variant_id, created_at desc);

-- Merchants read their own ledger; nobody inserts directly (RPC / service role only).
drop policy if exists inventory_movements_merchant_read on public.inventory_movements;
create policy inventory_movements_merchant_read on public.inventory_movements
  for select using (
    public.auth_is_merchant_member(merchant_id)
    or public.auth_has_permission('orders.read_all')
  );

-- ---------- Order messages (customer <-> merchant, scoped to one order) ----------
create table if not exists public.order_messages (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  merchant_id uuid not null references public.merchants(id) on delete cascade,
  sender_user_id uuid references public.profiles(id) on delete set null,
  sender_role text not null check (sender_role in ('merchant', 'customer')),
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index if not exists order_messages_order_idx
  on public.order_messages (order_id, created_at);

alter table public.order_messages enable row level security;

drop policy if exists order_messages_select on public.order_messages;
create policy order_messages_select on public.order_messages
  for select using (
    exists (
      select 1 from public.orders o
      where o.id = order_id
        and (o.customer_user_id = auth.uid() or public.auth_is_merchant_member(merchant_id))
    )
    or public.auth_has_permission('orders.read_all')
  );

drop policy if exists order_messages_insert on public.order_messages;
create policy order_messages_insert on public.order_messages
  for insert with check (
    sender_user_id = auth.uid()
    and (
      (sender_role = 'customer' and exists (
        select 1 from public.orders o
        where o.id = order_id and o.customer_user_id = auth.uid()
      ))
      or
      (sender_role = 'merchant' and public.auth_is_merchant_member(merchant_id))
    )
  );
-- No update/delete policies: messages are append-only.

-- ---------- Atomic stock adjustment (the concurrency-safe path) ----------
create or replace function public.adjust_variant_stock(p_variant_id uuid, p_delta int, p_reason text)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_merchant uuid;
  v_before int;
  v_after int;
begin
  if auth.uid() is null then raise exception 'authentication required'; end if;
  if p_delta is null or p_delta = 0 then raise exception 'invalid delta'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'reason required'; end if;

  select p.merchant_id into v_merchant
  from public.product_variants pv
  join public.products p on p.id = pv.product_id
  where pv.id = p_variant_id;
  if v_merchant is null then raise exception 'variant not found'; end if;
  if not public.auth_is_merchant_member(v_merchant) then
    raise exception 'not a member of this merchant';
  end if;

  insert into public.inventory (variant_id, stock) values (p_variant_id, 0)
  on conflict (variant_id) do nothing;

  select stock into v_before from public.inventory where variant_id = p_variant_id for update;
  v_after := v_before + p_delta;
  if v_after < 0 then
    raise exception 'insufficient stock: have %, requested delta %', v_before, p_delta;
  end if;

  update public.inventory set stock = v_after where variant_id = p_variant_id;

  insert into public.inventory_movements (variant_id, merchant_id, delta, before_stock, after_stock, reason, by_user_id)
  values (p_variant_id, v_merchant, p_delta, v_before, v_after, trim(p_reason), auth.uid());

  return v_after;
end;
$$;

revoke all on function public.adjust_variant_stock(uuid, int, text) from public;
grant execute on function public.adjust_variant_stock(uuid, int, text) to authenticated;
