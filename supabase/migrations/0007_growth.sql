-- 0007: Phase 8 — merchant growth infrastructure
-- QR/link campaigns, merchant-funded promotions, Catch Max subscription
-- architecture (plans + entitlements, billing always disabled here),
-- order attribution. Sponsored placements live in settings.sponsoredProductIds
-- (admin-configured, always labelled, never part of organic ranking).

-- 1) QR / link campaigns (unique code used by /s/<code> and ?c=<code>)
create table if not exists public.qr_campaigns (
  id uuid primary key default gen_random_uuid(),
  merchant_id uuid not null references public.merchants(id) on delete cascade,
  name text not null,
  code text not null unique,
  kind text not null default 'qr' check (kind in ('qr','link')),
  channel text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists qr_campaigns_merchant_idx on public.qr_campaigns (merchant_id, active);

-- 2) Merchant-funded promotions (amounts computed server-side at checkout)
create table if not exists public.merchant_promotions (
  id uuid primary key default gen_random_uuid(),
  merchant_id uuid not null references public.merchants(id) on delete cascade,
  name text not null,
  kind text not null check (kind in ('percent','fixed')),
  value int not null check (value > 0),
  scope text not null default 'store' check (scope in ('store','product')),
  product_id uuid references public.products(id) on delete cascade,
  code text,
  starts_at timestamptz not null default now(),
  ends_at timestamptz not null,
  active boolean not null default true,
  usage_limit int check (usage_limit is null or usage_limit > 0),
  usage_count int not null default 0,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);
create index if not exists merchant_promotions_merchant_idx on public.merchant_promotions (merchant_id, active);

-- 3) Subscription plans (Catch Max architecture — billing NEVER enabled by schema default)
create table if not exists public.subscription_plans (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  price_cents_monthly int not null default 0 check (price_cents_monthly >= 0),
  billing_enabled boolean not null default false,
  entitlements text[] not null default '{}',
  commission_percent_override numeric,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 4) Merchant subscription assignment (status: none/trial/comped/active-display)
alter table public.merchants
  add column if not exists subscription_plan_id uuid references public.subscription_plans(id) on delete set null,
  add column if not exists subscription_status text not null default 'none'
    check (subscription_status in ('none','trial','active','comped')),
  add column if not exists subscription_since timestamptz;

-- 5) Order attribution + promotion link; payment discount kept separate from goods
alter table public.orders
  add column if not exists promotion_id uuid references public.merchant_promotions(id) on delete set null,
  add column if not exists attribution_campaign_id uuid references public.qr_campaigns(id) on delete set null,
  add column if not exists attribution_source text check (attribution_source in ('qr','campaign','link'));
alter table public.payments
  add column if not exists discount_cents int not null default 0;
alter table public.analytics_events
  add column if not exists campaign_id uuid references public.qr_campaigns(id) on delete set null,
  add column if not exists order_id uuid references public.orders(id) on delete set null;

-- 6) RLS: merchants manage their own campaigns/promotions; plans are admin-configured
alter table public.qr_campaigns enable row level security;
alter table public.merchant_promotions enable row level security;
alter table public.subscription_plans enable row level security;

drop policy if exists qr_campaigns_merchant_all on public.qr_campaigns;
create policy qr_campaigns_merchant_all on public.qr_campaigns
  for all to authenticated
  using (public.auth_is_merchant_member(merchant_id))
  with check (public.auth_is_merchant_member(merchant_id));

drop policy if exists merchant_promotions_merchant_all on public.merchant_promotions;
create policy merchant_promotions_merchant_all on public.merchant_promotions
  for all to authenticated
  using (public.auth_is_merchant_member(merchant_id))
  with check (public.auth_is_merchant_member(merchant_id));

drop policy if exists subscription_plans_admin_read on public.subscription_plans;
create policy subscription_plans_admin_read on public.subscription_plans
  for select to authenticated using (public.auth_is_admin());
drop policy if exists subscription_plans_finance_write on public.subscription_plans;
create policy subscription_plans_finance_write on public.subscription_plans
  for all to authenticated
  using (public.auth_has_permission('finance.settings'))
  with check (public.auth_has_permission('finance.settings'));

comment on table public.subscription_plans is
  'Catch Max plans are CONFIGURATION only: billing_enabled must stay false until real billing rules + a payment provider exist. Entitlements gate features (promotions.unlimited, analytics.advanced, sponsored.eligible, commission.reduced), never charges.';
comment on table public.qr_campaigns is
  'code is the public handle used by /s/<code> QR scans and ?c=<code> share links; scans/visits land in analytics_events with campaign_id; orders carry attribution_campaign_id.';
