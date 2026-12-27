-- 0005: Phase 6 — fulfilment & payment infrastructure
-- Adds the `courier` account role, delivery execution fields, COD
-- collection/remittance tracking, and settlement metadata.
--
-- IMPORTANT (legal): Catch must not hold or transfer customer funds without
-- legal review and payment-provider approval. COD Model B (courier remits
-- directly to the merchant; Catch only reconciles amounts) is the default.
-- Model A (funds via Catch) requires licensing review — see docs.

-- 1) Account role: allow courier logins (profiles.account_role)
alter table public.profiles
  drop constraint if exists profiles_account_role_check;
alter table public.profiles
  add constraint profiles_account_role_check
  check (account_role in ('customer','merchant','courier','admin'));

-- 2) Deliveries: execution fields + courier account link
alter table public.deliveries
  add column if not exists courier_user_id uuid references public.profiles(id) on delete set null,
  add column if not exists attempts int not null default 1,
  add column if not exists failure_reason text,
  add column if not exists picked_up_at timestamptz,
  add column if not exists delivered_at timestamptz,
  add column if not exists returned_at timestamptz,
  add column if not exists pickup_address text,
  add column if not exists destination text,
  add column if not exists history jsonb not null default '[]'::jsonb,
  add column if not exists updated_at timestamptz not null default now();

create index if not exists deliveries_courier_user_idx on public.deliveries (courier_user_id);
create index if not exists deliveries_status_idx on public.deliveries (status);

-- 3) Couriers: independent riders vs third-party delivery companies
alter table public.couriers
  add column if not exists kind text not null default 'independent'
    check (kind in ('independent','company')),
  add column if not exists company_name text,
  add column if not exists email text,
  add column if not exists zones text[] not null default '{}',
  add column if not exists courier_user_id uuid references public.profiles(id) on delete set null;

-- 4) Payments: COD collection/remittance tracking (amounts stay separate:
--    product, delivery charge, commission, courier fee, merchant payout)
alter table public.payments
  add column if not exists cod_remitted_cents int not null default 0,
  add column if not exists cod_collected_by_type text check (cod_collected_by_type in ('merchant','courier')),
  add column if not exists cod_collected_by_id uuid references public.profiles(id) on delete set null,
  add column if not exists cod_collected_at timestamptz,
  add column if not exists cod_remitted_at timestamptz;

-- 5) Merchant settlements: who/when/reference (Model A/B kept on the row)
alter table public.merchant_settlements
  add column if not exists settled_at timestamptz,
  add column if not exists settled_by uuid references public.profiles(id) on delete set null,
  add column if not exists reference text;

-- 6) Orders: pickup confirmation code (customer pickup)
alter table public.orders
  add column if not exists pickup_code text;

-- 7) RLS: couriers see only their assigned deliveries; admins reconcile
-- helper used by courier policies (defined here; idempotent)
create or replace function public.is_admin_or_courier()
returns boolean
language sql stable
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.account_role in ('admin','courier')
  )
$$;

drop policy if exists deliveries_courier_select on public.deliveries;
create policy deliveries_courier_select on public.deliveries
  for select to authenticated
  using (courier_user_id = auth.uid() and public.is_admin_or_courier());
drop policy if exists deliveries_courier_update on public.deliveries;
create policy deliveries_courier_update on public.deliveries
  for update to authenticated
  using (courier_user_id = auth.uid() and public.is_admin_or_courier())
  with check (courier_user_id = auth.uid() and public.is_admin_or_courier());

drop policy if exists payments_admin_select_cod on public.payments;
create policy payments_admin_select_cod on public.payments
  for select to authenticated
  using (public.auth_is_admin());

drop policy if exists settlements_admin_all on public.merchant_settlements;
create policy settlements_admin_all on public.merchant_settlements
  for all to authenticated
  using (public.auth_is_admin()) with check (public.auth_is_admin());

comment on table public.payments is
  'Amounts are kept separate: product_cents (goods), delivery_cents (customer delivery charge), commission_cents (platform fee), courier_fee_cents (courier charge), merchant_payout_cents (goods - commission). COD cash: cod_collected_* records who collected; cod_remitted_cents tracks remittance. Catch must not hold funds without legal/provider approval.';
