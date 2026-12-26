-- ============================================================================
-- Catch — 0004 Parent orders, idempotent checkout, return requests
--
-- Architecture: ONE customer-facing parent order (checkout) groups several
-- per-merchant fulfilment orders (public.orders.parent_order_id). Prices and
-- totals are snapshotted server-side on every child at creation; the browser
-- never supplies prices.
--
-- Transactions: parent + children + stock reservations MUST be created in a
-- single database transaction. In the local adapter this is transact()
-- (src/lib/db.ts). In Supabase deployments, wrap checkout in an RPC (or call
-- adjust_variant_stock() per line) inside one transaction, starting with the
-- idempotency claim below: the unique indexes make concurrent duplicate
-- submissions collapse onto the already-created parent order.
-- ============================================================================

-- ---------- Parent orders (customer-facing checkout groups) ----------
create table if not exists public.parent_orders (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  customer_user_id uuid references public.profiles(id) on delete set null,
  guest_id text,
  customer_name text not null,
  phone text not null,
  city text not null,
  district text not null,
  address text not null,
  notes text,
  payment_method text not null default 'cod' check (payment_method in ('cod', 'online')),
  subtotal_cents int not null default 0 check (subtotal_cents >= 0),
  delivery_fee_cents int not null default 0 check (delivery_fee_cents >= 0),
  total_cents int not null default 0 check (total_cents >= 0),
  idempotency_key text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists parent_orders_customer_idx
  on public.parent_orders (customer_user_id, created_at desc);
create unique index if not exists parent_orders_idem_user_idx
  on public.parent_orders (customer_user_id, idempotency_key)
  where customer_user_id is not null and idempotency_key <> '';
create unique index if not exists parent_orders_idem_guest_idx
  on public.parent_orders (guest_id, idempotency_key)
  where guest_id is not null and idempotency_key <> '';

alter table public.orders
  add column if not exists parent_order_id uuid references public.parent_orders(id) on delete restrict;
create index if not exists orders_parent_idx on public.orders (parent_order_id);

alter table public.parent_orders enable row level security;

drop policy if exists parent_orders_select on public.parent_orders;
create policy parent_orders_select on public.parent_orders
  for select using (
    customer_user_id = auth.uid()
    or exists (
      select 1 from public.orders o
      where o.parent_order_id = parent_orders.id
        and public.auth_is_merchant_member(o.merchant_id)
    )
    or public.auth_has_permission('orders.read_all')
  );

drop policy if exists parent_orders_insert on public.parent_orders;
create policy parent_orders_insert on public.parent_orders
  for insert with check (customer_user_id = auth.uid());
-- Guest checkouts are created by the server (service role). No update/delete
-- policies for customer-facing roles: parent totals are written once, inside
-- the checkout transaction.

-- ---------- Idempotency ledger (service-role only) ----------
create table if not exists public.idempotency_keys (
  id uuid primary key default gen_random_uuid(),
  key text not null,
  user_id uuid references public.profiles(id) on delete cascade,
  guest_id text,
  parent_order_id uuid not null references public.parent_orders(id) on delete cascade,
  created_at timestamptz not null default now()
);
create unique index if not exists idempotency_user_uidx
  on public.idempotency_keys (user_id, key) where user_id is not null;
create unique index if not exists idempotency_guest_uidx
  on public.idempotency_keys (guest_id, key) where guest_id is not null;
alter table public.idempotency_keys enable row level security;
-- Intentionally no policies: only the server (service role) reads/writes keys.
comment on table public.idempotency_keys is
  'One row per processed checkout attempt. Claim the (actor,key) pair inside the checkout transaction; on conflict, replay the stored parent_order_id instead of creating duplicates.';

-- ---------- Return requests ----------
create table if not exists public.return_requests (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  order_id uuid not null references public.orders(id) on delete cascade,
  parent_order_id uuid references public.parent_orders(id) on delete set null,
  merchant_id uuid not null references public.merchants(id) on delete cascade,
  customer_user_id uuid references public.profiles(id) on delete set null,
  reason text not null check (reason in ('damaged', 'defective', 'wrong_item', 'quality', 'changed_mind', 'other')),
  details text check (details is null or char_length(details) <= 500),
  status text not null default 'requested'
    check (status in ('requested', 'approved', 'rejected', 'received', 'refunded', 'cancelled')),
  refund_cents int check (refund_cents is null or refund_cents >= 0),
  merchant_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists return_requests_order_idx on public.return_requests (order_id, created_at desc);
create index if not exists return_requests_merchant_idx on public.return_requests (merchant_id, status, created_at desc);

create table if not exists public.return_items (
  id uuid primary key default gen_random_uuid(),
  return_id uuid not null references public.return_requests(id) on delete cascade,
  product_id uuid not null,
  variant_id uuid,
  name text not null,
  variant_name text,
  sku text not null,
  qty int not null check (qty > 0),
  unit_price_cents int not null check (unit_price_cents >= 0)
);
create index if not exists return_items_return_idx on public.return_items (return_id);

alter table public.return_requests enable row level security;
alter table public.return_items enable row level security;

drop policy if exists return_requests_select on public.return_requests;
create policy return_requests_select on public.return_requests
  for select using (
    customer_user_id = auth.uid()
    or public.auth_is_merchant_member(merchant_id)
    or public.auth_has_permission('orders.read_all')
  );

drop policy if exists return_requests_insert on public.return_requests;
create policy return_requests_insert on public.return_requests
  for insert with check (
    customer_user_id = auth.uid()
    and exists (
      select 1 from public.orders o
      where o.id = order_id
        and o.customer_user_id = auth.uid()
        and o.merchant_id = merchant_id
        and o.status = 'delivered'
    )
  );

drop policy if exists return_requests_update on public.return_requests;
create policy return_requests_update on public.return_requests
  for update using (public.auth_is_merchant_member(merchant_id))
  with check (public.auth_is_merchant_member(merchant_id));

drop policy if exists return_items_select on public.return_items;
create policy return_items_select on public.return_items
  for select using (
    exists (
      select 1 from public.return_requests r
      where r.id = return_id
        and (r.customer_user_id = auth.uid() or public.auth_is_merchant_member(r.merchant_id))
    )
  );

drop policy if exists return_items_insert on public.return_items;
create policy return_items_insert on public.return_items
  for insert with check (
    exists (
      select 1 from public.return_requests r
      where r.id = return_id and r.customer_user_id = auth.uid()
    )
  );
