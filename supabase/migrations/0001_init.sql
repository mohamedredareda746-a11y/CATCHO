-- Catch Marketplace — Stage 1 schema (PostgreSQL / Supabase)
-- Money is ALWAYS integer cents of MAD (price_cents). Never floats.
-- Africa/Casablanca, MAD. Counterfeit products are prohibited by moderation workflow.

create extension if not exists "pgcrypto";

-- ============ Identity & RBAC ============
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  phone text, city text,
  created_at timestamptz not null default now()
);
create table public.roles (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,  -- Super Admin, Boss Admin, Operations Admin, Merchant Verification Admin, Finance Admin, Customer Support Admin, Product Moderator, Analyst
  created_at timestamptz not null default now()
);
create table public.permissions (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,   -- merchants.review, orders.refund, cod.reconcile, audits.read...
  created_at timestamptz not null default now()
);
create table public.user_roles (
  user_id uuid not null references public.profiles(id) on delete cascade,
  role_id uuid not null references public.roles(id) on delete cascade,
  primary key (user_id, role_id)
);
create table public.users ( -- app-level mirror of auth.users subset used by the API
  id uuid primary key, email text not null unique, phone text, city text,
  status text not null default 'active' check (status in ('active','suspended')),
  created_at timestamptz not null default now()
);

-- ============ Merchants ============
create table public.merchants (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references public.profiles(id) on delete restrict,
  business_name text not null,
  seller_type text not null check (seller_type in ('physical_store','online_brand','manufacturer','authorized_distributor','producer_creator')),
  category text, description text,
  verification_status text not null default 'pending' check (verification_status in ('pending','verified','rejected','suspended')),
  labels text[] not null default '{}', -- store_verified, brand_verified, authorized_distributor, top_seller (admin-reviewed evidence only)
  status text not null default 'pending_application' check (status in ('pending_application','active','suspended','rejected')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.merchant_members (
  merchant_id uuid not null references public.merchants(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member',
  primary key (merchant_id, user_id)
);
create table public.merchant_verifications (
  id uuid primary key default gen_random_uuid(),
  merchant_id uuid not null references public.merchants(id) on delete cascade,
  status text not null default 'pending',
  reviewed_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);
create table public.verification_documents (
  id uuid primary key default gen_random_uuid(),
  verification_id uuid not null references public.merchant_verifications(id) on delete cascade,
  storage_path text not null, -- Supabase Storage, private bucket
  created_at timestamptz not null default now()
);
create table public.stores (
  id uuid primary key default gen_random_uuid(),
  merchant_id uuid not null unique references public.merchants(id) on delete cascade,
  slug text not null unique, name text not null,
  logo_url text, cover_url text, description text,
  phone text, email text, opening_hours text, return_policy text,
  delivery_methods text[] not null default '{}', -- pickup, merchant_delivery, courier, third_party
  qr_code text not null unique,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.store_locations (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  city text not null, district text, address text not null
);

-- ============ Catalogue ============
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name_fr text not null, name_en text, name_ar text, icon text
);
create table public.brands (id uuid primary key default gen_random_uuid(), name text not null unique);
create table public.products (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  merchant_id uuid not null references public.merchants(id) on delete cascade,
  category_id uuid references public.categories(id) on delete set null,
  brand_id uuid references public.brands(id) on delete set null,
  name text not null, description text,
  status text not null default 'active' check (status in ('active','archived','pending','rejected')),
  is_sponsored boolean not null default false, -- sponsored must always be labelled in UI
  views int not null default 0, sales_count int not null default 0,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index products_store_idx on public.products(store_id);
create index products_status_idx on public.products(status);
create table public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  name text not null, sku text not null,
  price_cents int not null check (price_cents >= 0),
  compare_at_cents int check (compare_at_cents is null or compare_at_cents >= price_cents),
  unique(product_id, sku)
);
create table public.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  url text not null, sort_order int not null default 0
);
create table public.inventory (
  variant_id uuid primary key references public.product_variants(id) on delete cascade,
  stock int not null default 0 check (stock >= 0)
);
create table public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  variant_id uuid not null references public.product_variants(id) on delete cascade,
  delta int not null, before_stock int not null, after_stock int not null,
  reason text not null, by_user_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

-- ============ Cart & orders (price/merchant snapshots preserved) ============
create table public.carts (id uuid primary key default gen_random_uuid(), user_id uuid references public.profiles(id) on delete cascade, guest_id text, updated_at timestamptz not null default now());
create table public.cart_items (
  cart_id uuid not null references public.carts(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  variant_id uuid references public.product_variants(id) on delete cascade,
  qty int not null check (qty > 0), primary key (cart_id, product_id, variant_id)
);
create table public.orders (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  customer_user_id uuid references public.profiles(id) on delete set null,
  merchant_id uuid not null references public.merchants(id) on delete restrict,
  store_id uuid not null references public.stores(id) on delete restrict,
  status text not null default 'placed' check (status in ('placed','confirmed','rejected','preparing','ready_for_pickup','dispatched','in_transit','delivered','cancelled','returned')),
  fulfilment text not null default 'courier' check (fulfilment in ('pickup','merchant_delivery','courier','third_party')),
  subtotal_cents int not null check (subtotal_cents >= 0),
  delivery_fee_cents int not null default 0 check (delivery_fee_cents >= 0),
  discount_cents int not null default 0,
  total_cents int not null check (total_cents = subtotal_cents + delivery_fee_cents - discount_cents),
  commission_cents int not null default 0,
  merchant_payout_cents int not null default 0,
  payment_method text not null check (payment_method in ('cod','online')),
  payment_status text not null default 'cod_due',
  delivery_otp_hash text, -- never store the OTP in plain text in production (hash it)
  qr_attributed boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index orders_merchant_status_idx on public.orders(merchant_id, status);
create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  variant_id uuid references public.product_variants(id) on delete set null,
  product_name text not null, variant_name text, sku text not null,
  unit_price_cents int not null, qty int not null check (qty > 0)
);
create table public.order_addresses (
  order_id uuid primary key references public.orders(id) on delete cascade,
  customer_name text not null, phone text not null, city text not null, district text, address text not null, notes text
);

-- ============ Payments / COD / settlements ============
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders(id) on delete cascade,
  method text not null check (method in ('cod','online')),
  product_cents int not null, delivery_cents int not null,
  commission_cents int not null default 0, courier_fee_cents int not null default 0,
  merchant_payout_cents int not null default 0, cod_collected_cents int,
  settlement_model text not null default 'B' check (settlement_model in ('A','B')),
  status text not null default 'cod_due', reference text,
  created_at timestamptz not null default now()
);
create table public.payment_transactions ( -- provider callbacks; NEVER card numbers
  id uuid primary key default gen_random_uuid(),
  payment_id uuid references public.payments(id) on delete cascade,
  provider text not null, reference text not null unique, status text not null,
  amount_cents int not null, created_at timestamptz not null default now()
);
create table public.cod_collections (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references public.payments(id) on delete cascade,
  collected_by text not null, amount_cents int not null, created_at timestamptz not null default now()
);
create table public.merchant_settlements (
  id uuid primary key default gen_random_uuid(),
  merchant_id uuid not null references public.merchants(id) on delete cascade,
  order_id uuid not null references public.orders(id) on delete cascade,
  amount_cents int not null, model text not null check (model in ('A','B')),
  status text not null default 'pending' check (status in ('pending','settled')),
  created_at timestamptz not null default now()
);
create table public.refunds (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid references public.payments(id) on delete cascade,
  amount_cents int not null, reason text, status text not null default 'pending',
  created_at timestamptz not null default now()
);
create table public.commissions (
  id uuid primary key default gen_random_uuid(),
  merchant_id uuid references public.merchants(id) on delete set null,
  percent numeric(5,2) not null, -- configurable, never hardcoded in app code
  effective_from timestamptz not null default now()
);
create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  merchant_id uuid not null references public.merchants(id) on delete cascade,
  plan text not null, status text not null default 'active',
  created_at timestamptz not null default now()
);

-- ============ Delivery orchestration (manual assignment first) ============
create table public.couriers (
  id uuid primary key default gen_random_uuid(),
  name text not null, phone text not null, city text,
  service_area text, vehicle_type text, active boolean not null default true,
  created_at timestamptz not null default now()
);
create table public.deliveries (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders(id) on delete cascade,
  merchant_id uuid not null references public.merchants(id) on delete cascade,
  provider text not null default 'courier_manuel', -- manual courier now; integrations later
  fee_cents int not null default 0,
  status text not null default 'requested' check (status in ('requested','awaiting_merchant','awaiting_courier','courier_assigned','picked_up','in_transit','delivered','failed','returned','cancelled')),
  pickup_address text not null, destination text not null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.courier_assignments (
  id uuid primary key default gen_random_uuid(),
  delivery_id uuid not null references public.deliveries(id) on delete cascade,
  courier_id uuid not null references public.couriers(id) on delete cascade,
  accepted_at timestamptz, created_at timestamptz not null default now()
);

-- ============ Trust, content, notifications, analytics ============
create table public.promotions (id uuid primary key default gen_random_uuid(), title text not null, description text, percent int not null default 0, active boolean not null default true, created_at timestamptz not null default now());
create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  order_id uuid not null unique references public.orders(id) on delete cascade, -- only delivered orders
  user_id uuid not null references public.profiles(id) on delete cascade,
  rating int not null check (rating between 1 and 5), comment text,
  created_at timestamptz not null default now()
);
create table public.reports (
  id uuid primary key default gen_random_uuid(),
  target_type text not null check (target_type in ('product','merchant')),
  target_id uuid not null, reason text not null, details text,
  reporter_id uuid references public.profiles(id) on delete set null,
  status text not null default 'open', created_at timestamptz not null default now()
);
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,
  merchant_id uuid references public.merchants(id) on delete cascade,
  title text not null, body text not null, type text not null,
  read boolean not null default false, created_at timestamptz not null default now()
);
create table public.qr_codes (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  code text not null unique, created_at timestamptz not null default now()
);
create table public.analytics_events (
  id uuid primary key default gen_random_uuid(),
  type text not null, -- qr_scan, product_view, store_view
  merchant_id uuid references public.merchants(id) on delete cascade,
  product_id uuid references public.products(id) on delete cascade,
  qr_code text, created_at timestamptz not null default now()
);
create index analytics_merchant_idx on public.analytics_events(merchant_id, created_at);
create table public.admin_audit_logs ( -- append-only: revoke UPDATE/DELETE from app role
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  actor_name text not null, action text not null, target text not null,
  previous_value text, new_value text, metadata jsonb,
  created_at timestamptz not null default now()
);
create table public.platform_settings (key text primary key, value text not null, updated_at timestamptz not null default now());

-- ============ Row Level Security ============
alter table public.profiles enable row level security;
alter table public.merchants enable row level security;
alter table public.stores enable row level security;
alter table public.products enable row level security;
alter table public.product_variants enable row level security;
alter table public.inventory enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_addresses enable row level security;
alter table public.payments enable row level security;
alter table public.deliveries enable row level security;
alter table public.notifications enable row level security;
alter table public.admin_audit_logs enable row level security;

-- Customers only see their own orders/addresses; merchants only their store's.
create policy "customers own orders" on public.orders for select
  using (customer_user_id = auth.uid() or exists (select 1 from public.merchant_members mm where mm.merchant_id = orders.merchant_id and mm.user_id = auth.uid()));
create policy "order addresses private" on public.order_addresses for select
  using (exists (select 1 from public.orders o where o.id = order_addresses.order_id and (o.customer_user_id = auth.uid())) or exists (select 1 from public.merchant_members mm join public.orders o on o.merchant_id = mm.merchant_id where o.id = order_addresses.order_id and mm.user_id = auth.uid()));
create policy "public active products" on public.products for select using (status = 'active');
create policy "public stores" on public.stores for select using (true);
create policy "own notifications" on public.notifications for select using (user_id = auth.uid());
create policy "audit admin read" on public.admin_audit_logs for select
  using (exists (select 1 from public.user_roles ur join public.roles r on r.id = ur.role_id where ur.user_id = auth.uid() and r.name in ('Super Admin','Boss Admin','Analyst')));
-- Writes go through server-side functions / service role with RBAC checks (never trust the client).
grant select on public.admin_audit_logs to authenticated;
revoke update, delete on public.admin_audit_logs from authenticated, anon;
