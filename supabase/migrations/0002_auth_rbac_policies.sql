-- Catch — Phase 2: authentication, RBAC helpers, complete RLS, account status.
-- Builds on 0001_init.sql. Design rules enforced here:
--   * Public registration can ONLY create customer profiles (admin provisioning
--     happens exclusively server-side with the service-role key).
--   * Merchants never see another merchant's private rows.
--   * Customers only see their own profile/orders.
--   * Admin rights come from profiles.account_role + granular permissions,
--     checked server-side AND in RLS (defence in depth).
--   * admin_audit_logs is append-only.

-- ---------------------------------------------------------------------------
-- 1. Profile columns: role / admin role / explicit permissions / status
-- ---------------------------------------------------------------------------
alter table public.profiles
  add column if not exists email text,
  add column if not exists account_role text not null default 'customer'
    check (account_role in ('customer', 'merchant', 'admin')),
  add column if not exists admin_role text
    check (admin_role is null or admin_role in (
      'Super Admin', 'Boss Admin', 'Operations Admin', 'Merchant Verification Admin',
      'Finance Admin', 'Customer Support Admin', 'Product Moderator', 'Analyst')),
  add column if not exists permissions text[] not null default '{}',
  add column if not exists status text not null default 'active'
    check (status in ('active', 'suspended'));

create index if not exists profiles_role_status_idx on public.profiles (account_role, status);
create index if not exists merchants_owner_idx on public.merchants (owner_user_id);
create index if not exists merchant_members_user_idx on public.merchant_members (user_id);

-- Seed the RBAC reference data (roles + granular permission keys).
insert into public.roles (name) values
  ('Super Admin'), ('Boss Admin'), ('Operations Admin'), ('Merchant Verification Admin'),
  ('Finance Admin'), ('Customer Support Admin'), ('Product Moderator'), ('Analyst')
on conflict (name) do nothing;

insert into public.permissions (key) values
  ('merchants.review'), ('merchants.verify'), ('merchants.suspend'),
  ('products.moderate'), ('products.pricing'),
  ('orders.manage'), ('orders.refund'),
  ('cod.reconcile'), ('couriers.manage'),
  ('finance.settings'), ('accounts.manage'),
  ('admins.invite'), ('admins.roles'), ('admins.suspend'),
  ('audit.read'), ('settings.edit'), ('analytics.read')
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- 2. Authorization helper functions (SECURITY DEFINER, stable search_path)
-- ---------------------------------------------------------------------------
create or replace function public.auth_is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and account_role = 'admin' and status = 'active'
  );
$$;

create or replace function public.auth_has_permission(perm text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.account_role = 'admin' and p.status = 'active'
      and (
        perm = any (p.permissions)
        or p.admin_role in ('Super Admin', 'Boss Admin')
        or (p.admin_role = 'Operations Admin' and perm in ('orders.manage', 'couriers.manage', 'analytics.read', 'audit.read'))
        or (p.admin_role = 'Merchant Verification Admin' and perm in ('merchants.review', 'merchants.verify'))
        or (p.admin_role = 'Finance Admin' and perm in ('cod.reconcile', 'orders.refund', 'finance.settings', 'analytics.read'))
        or (p.admin_role = 'Customer Support Admin' and perm in ('orders.manage', 'audit.read'))
        or (p.admin_role = 'Product Moderator' and perm in ('products.moderate'))
        or (p.admin_role = 'Analyst' and perm in ('analytics.read'))
      )
  );
$$;

create or replace function public.auth_is_merchant_member(mid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.merchants m
    where m.id = mid and m.owner_user_id = auth.uid()
  ) or exists (
    select 1 from public.merchant_members mm
    where mm.merchant_id = mid and mm.user_id = auth.uid()
  );
$$;

create or replace function public.auth_is_store_member(sid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.stores s
    where s.id = sid and public.auth_is_merchant_member(s.merchant_id)
  );
$$;

create or replace function public.auth_owns_order(oid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.orders o
    where o.id = oid
      and (o.customer_user_id = auth.uid() or public.auth_is_merchant_member(o.merchant_id))
  );
$$;

-- ---------------------------------------------------------------------------
-- 3. New-user provisioning: public sign-up ONLY ever creates a customer.
--    Admin/merchant roles are granted later, server-side, with audit trails.
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, email, phone, city, account_role, status)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)),
    new.email,
    new.raw_user_meta_data ->> 'phone',
    coalesce(new.raw_user_meta_data ->> 'city', 'Tanger'),
    'customer',  -- forced: metadata can NEVER self-assign merchant/admin roles
    'active'
  )
  on conflict (id) do nothing;

  insert into public.users (id, email, phone, city, status)
  values (new.id, new.email, new.raw_user_meta_data ->> 'phone',
          coalesce(new.raw_user_meta_data ->> 'city', 'Tanger'), 'active')
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- A non-admin must never escalate their own role/permissions/status.
create or replace function public.guard_profile_privilege_escalation()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- Server-side provisioning (migrations / service role) is allowed; end users are not.
  -- NOTE: inside SECURITY DEFINER, current_user is the function owner, so the
  -- reliable signals are the JWT claims: service_role role, or no uid at all
  -- (direct DB/migration connection).
  if coalesce(auth.role(), '') = 'service_role' or auth.uid() is null then
    return new;
  end if;
  if not public.auth_is_admin()
     and (new.account_role is distinct from old.account_role
       or new.admin_role is distinct from old.admin_role
       or new.permissions is distinct from old.permissions
       or new.status is distinct from old.status) then
    raise exception 'insufficient_privilege: role changes require an administrator' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists guard_profile_privileges on public.profiles;
create trigger guard_profile_privileges
  before update on public.profiles
  for each row execute function public.guard_profile_privilege_escalation();

-- Financial fields of an order can only change via server-side finance code.
create or replace function public.guard_order_financials()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(auth.role(), '') not in ('service_role', 'postgres')
     and not public.auth_has_permission('finance.settings')
     and (new.subtotal_cents is distinct from old.subtotal_cents
       or new.delivery_fee_cents is distinct from old.delivery_fee_cents
       or new.total_cents is distinct from old.total_cents
       or new.commission_cents is distinct from old.commission_cents
       or new.merchant_payout_cents is distinct from old.merchant_payout_cents) then
    raise exception 'insufficient_privilege: order financials are server-controlled' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists guard_order_financials_trg on public.orders;
create trigger guard_order_financials_trg
  before update on public.orders
  for each row execute function public.guard_order_financials();

-- Append-only audit log (mutating requires an explicit break-glass setting).
create or replace function public.block_audit_mutation()
returns trigger language plpgsql as $$
begin
  if coalesce(current_setting('catch.allow_audit_mutation', true), '') <> 'on' then
    raise exception 'admin_audit_logs is append-only' using errcode = '42501';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

drop trigger if exists block_audit_update on public.admin_audit_logs;
create trigger block_audit_update before update on public.admin_audit_logs
  for each row execute function public.block_audit_mutation();
drop trigger if exists block_audit_delete on public.admin_audit_logs;
create trigger block_audit_delete before delete on public.admin_audit_logs
  for each row execute function public.block_audit_mutation();

-- ---------------------------------------------------------------------------
-- 4. RLS enablement (idempotent) + baseline grants for API roles.
--    NOTE: the service-role key bypasses RLS and must stay server-only.
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array ARRAY[
    'profiles','users','roles','permissions','user_roles','merchants','merchant_members',
    'merchant_verifications','verification_documents','stores','store_locations',
    'categories','brands','products','product_variants','product_images','inventory',
    'inventory_movements','carts','cart_items','orders','order_items','order_addresses',
    'payments','payment_transactions','cod_collections','merchant_settlements','refunds',
    'commissions','subscriptions','couriers','deliveries','courier_assignments','promotions',
    'reviews','reports','notifications','qr_codes','analytics_events','admin_audit_logs',
    'platform_settings'
  ] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant select, insert on public.analytics_events, public.reports to anon;
grant select on public.categories, public.brands, public.promotions,
               public.products, public.product_variants, public.product_images,
               public.stores, public.reviews to anon;
revoke update, delete on public.admin_audit_logs from anon, authenticated;
revoke insert on public.admin_audit_logs from anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5. Policies — profiles / identity
-- ---------------------------------------------------------------------------
drop policy if exists "profiles own or admin read" on public.profiles;
create policy "profiles own or admin read" on public.profiles for select
  using (id = auth.uid() or public.auth_is_admin());

drop policy if exists "profiles insert own customer" on public.profiles;
create policy "profiles insert own customer" on public.profiles for insert
  with check (id = auth.uid() and account_role = 'customer' and coalesce(admin_role, '') = '');

drop policy if exists "profiles update own non-privileged" on public.profiles;
create policy "profiles update own non-privileged" on public.profiles for update
  using (id = auth.uid() or public.auth_has_permission('accounts.manage'))
  with check (id = auth.uid() or public.auth_has_permission('accounts.manage'));

drop policy if exists "roles admin read" on public.roles;
create policy "roles admin read" on public.roles for select using (public.auth_is_admin());
drop policy if exists "permissions admin read" on public.permissions;
create policy "permissions admin read" on public.permissions for select using (public.auth_is_admin());
drop policy if exists "user_roles own or admin read" on public.user_roles;
create policy "user_roles own or admin read" on public.user_roles for select
  using (user_id = auth.uid() or public.auth_is_admin());
drop policy if exists "user_roles admin write" on public.user_roles;
create policy "user_roles admin write" on public.user_roles for all
  using (public.auth_has_permission('admins.roles'))
  with check (public.auth_has_permission('admins.roles'));
drop policy if exists "users mirror own read" on public.users;
create policy "users mirror own read" on public.users for select
  using (id = auth.uid() or public.auth_is_admin());

-- ---------------------------------------------------------------------------
-- 6. Policies — merchants, members, verification, stores
-- ---------------------------------------------------------------------------
drop policy if exists "merchants member or admin or public-verified read" on public.merchants;
create policy "merchants member or admin or public-verified read" on public.merchants for select
  using (
    public.auth_is_merchant_member(id)
    or public.auth_has_permission('merchants.review')
    or (status = 'active' and verification_status = 'verified')
  );
drop policy if exists "merchants owner update" on public.merchants;
create policy "merchants owner update" on public.merchants for update
  using (owner_user_id = auth.uid() or public.auth_has_permission('merchants.review'))
  with check (owner_user_id = auth.uid() or public.auth_has_permission('merchants.review'));

drop policy if exists "merchant_members own read" on public.merchant_members;
create policy "merchant_members own read" on public.merchant_members for select
  using (user_id = auth.uid() or public.auth_is_merchant_member(merchant_id) or public.auth_is_admin());
drop policy if exists "merchant_members owner or admin write" on public.merchant_members;
create policy "merchant_members owner or admin write" on public.merchant_members for all
  using (public.auth_is_merchant_member(merchant_id) or public.auth_has_permission('merchants.review'))
  with check (public.auth_is_merchant_member(merchant_id) or public.auth_has_permission('merchants.review'));

drop policy if exists "verifications member read" on public.merchant_verifications;
create policy "verifications member read" on public.merchant_verifications for select
  using (public.auth_is_merchant_member(merchant_id) or public.auth_has_permission('merchants.verify'));
drop policy if exists "verifications admin write" on public.merchant_verifications;
create policy "verifications admin write" on public.merchant_verifications for all
  using (public.auth_has_permission('merchants.verify'))
  with check (public.auth_has_permission('merchants.verify'));
drop policy if exists "verification_documents member read" on public.verification_documents;
create policy "verification_documents member read" on public.verification_documents for select
  using (exists (select 1 from public.merchant_verifications v
                 where v.id = verification_documents.verification_id
                   and (public.auth_is_merchant_member(v.merchant_id) or public.auth_has_permission('merchants.verify'))));

drop policy if exists "stores public read" on public.stores;
create policy "stores public read" on public.stores for select using (true);
drop policy if exists "stores member write" on public.stores;
create policy "stores member write" on public.stores for all
  using (public.auth_is_merchant_member(merchant_id))
  with check (public.auth_is_merchant_member(merchant_id));
drop policy if exists "store_locations member read" on public.store_locations;
create policy "store_locations member read" on public.store_locations for select
  using (public.auth_is_store_member(store_id) or exists (
    select 1 from public.stores s where s.id = store_locations.store_id));

-- Public-safe storefront view (no internal columns).
create or replace view public.stores_public as
  select s.id, s.slug, s.name, s.logo_url, s.cover_url, s.description,
         s.delivery_methods, s.qr_code, s.merchant_id
  from public.stores s
  join public.merchants m on m.id = s.merchant_id
  where m.status = 'active' and m.verification_status = 'verified';
grant select on public.stores_public to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 7. Policies — catalogue & inventory
-- ---------------------------------------------------------------------------
drop policy if exists "categories public read" on public.categories;
create policy "categories public read" on public.categories for select using (true);
drop policy if exists "categories admin write" on public.categories;
create policy "categories admin write" on public.categories for all
  using (public.auth_has_permission('settings.edit'))
  with check (public.auth_has_permission('settings.edit'));
drop policy if exists "brands public read" on public.brands;
create policy "brands public read" on public.brands for select using (true);

drop policy if exists "products public or member read" on public.products;
create policy "products public or member read" on public.products for select
  using (status = 'active' or public.auth_is_merchant_member(merchant_id) or public.auth_has_permission('products.moderate'));
drop policy if exists "products member write own" on public.products;
create policy "products member write own" on public.products for all
  using (public.auth_is_merchant_member(merchant_id))
  with check (public.auth_is_merchant_member(merchant_id));

drop policy if exists "variants public or member read" on public.product_variants;
create policy "variants public or member read" on public.product_variants for select
  using (exists (select 1 from public.products p where p.id = product_variants.product_id
                 and (p.status = 'active' or public.auth_is_merchant_member(p.merchant_id))));
drop policy if exists "variants member write own" on public.product_variants;
create policy "variants member write own" on public.product_variants for all
  using (exists (select 1 from public.products p where p.id = product_variants.product_id
                 and public.auth_is_merchant_member(p.merchant_id)))
  with check (exists (select 1 from public.products p where p.id = product_variants.product_id
                      and public.auth_is_merchant_member(p.merchant_id)));

drop policy if exists "images public or member read" on public.product_images;
create policy "images public or member read" on public.product_images for select
  using (exists (select 1 from public.products p where p.id = product_images.product_id
                 and (p.status = 'active' or public.auth_is_merchant_member(p.merchant_id))));
drop policy if exists "inventory member read" on public.inventory;
create policy "inventory member read" on public.inventory for select
  using (exists (select 1 from public.product_variants v join public.products p on p.id = v.product_id
                 where v.id = inventory.variant_id and public.auth_is_merchant_member(p.merchant_id))
         or public.auth_is_admin());
drop policy if exists "inventory member write" on public.inventory;
create policy "inventory member write" on public.inventory for all
  using (exists (select 1 from public.product_variants v join public.products p on p.id = v.product_id
                 where v.id = inventory.variant_id and public.auth_is_merchant_member(p.merchant_id)))
  with check (exists (select 1 from public.product_variants v join public.products p on p.id = v.product_id
                      where v.id = inventory.variant_id and public.auth_is_merchant_member(p.merchant_id)));
drop policy if exists "inventory_movements member read" on public.inventory_movements;
create policy "inventory_movements member read" on public.inventory_movements for select
  using (exists (select 1 from public.product_variants v join public.products p on p.id = v.product_id
                 where v.id = inventory_movements.variant_id and public.auth_is_merchant_member(p.merchant_id))
         or public.auth_is_admin());

-- ---------------------------------------------------------------------------
-- 8. Policies — carts, orders, addresses, payments, deliveries
-- ---------------------------------------------------------------------------
drop policy if exists "carts own all" on public.carts;
create policy "carts own all" on public.carts for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "cart_items own all" on public.cart_items;
create policy "cart_items own all" on public.cart_items for all
  using (exists (select 1 from public.carts c where c.id = cart_items.cart_id and c.user_id = auth.uid()))
  with check (exists (select 1 from public.carts c where c.id = cart_items.cart_id and c.user_id = auth.uid()));

drop policy if exists "customers own orders" on public.orders;
create policy "customers own orders" on public.orders for select
  using (public.auth_owns_order(id) or public.auth_has_permission('orders.manage'));
drop policy if exists "orders member update status" on public.orders;
create policy "orders member update status" on public.orders for update
  using (public.auth_is_merchant_member(merchant_id) or public.auth_has_permission('orders.manage'))
  with check (public.auth_is_merchant_member(merchant_id) or public.auth_has_permission('orders.manage'));
-- INSERTs go through server code (service role) — no authenticated insert policy by design.

drop policy if exists "order_items own read" on public.order_items;
create policy "order_items own read" on public.order_items for select
  using (public.auth_owns_order(order_id) or public.auth_has_permission('orders.manage'));
drop policy if exists "order addresses private" on public.order_addresses;
create policy "order addresses private" on public.order_addresses for select
  using (public.auth_owns_order(order_id) or public.auth_has_permission('orders.manage'));

drop policy if exists "payments own read" on public.payments;
create policy "payments own read" on public.payments for select
  using (public.auth_owns_order(order_id)
         or public.auth_has_permission('cod.reconcile')
         or public.auth_has_permission('orders.refund'));
drop policy if exists "settlements member or finance read" on public.merchant_settlements;
create policy "settlements member or finance read" on public.merchant_settlements for select
  using (public.auth_is_merchant_member(merchant_id) or public.auth_has_permission('cod.reconcile'));
drop policy if exists "settlements finance write" on public.merchant_settlements;
create policy "settlements finance write" on public.merchant_settlements for update
  using (public.auth_has_permission('cod.reconcile'))
  with check (public.auth_has_permission('cod.reconcile'));
drop policy if exists "refunds finance read" on public.refunds;
create policy "refunds finance read" on public.refunds for select
  using (public.auth_has_permission('orders.refund') or public.auth_has_permission('cod.reconcile'));
drop policy if exists "commissions finance" on public.commissions;
create policy "commissions finance" on public.commissions for select
  using (public.auth_has_permission('finance.settings'));
drop policy if exists "subscriptions member or finance" on public.subscriptions;
create policy "subscriptions member or finance" on public.subscriptions for select
  using (public.auth_is_merchant_member(merchant_id) or public.auth_has_permission('finance.settings'));

drop policy if exists "deliveries parties read" on public.deliveries;
create policy "deliveries parties read" on public.deliveries for select
  using (public.auth_owns_order(order_id) or public.auth_has_permission('couriers.manage')
         or public.auth_has_permission('orders.manage'));
drop policy if exists "deliveries member or couriers-admin write" on public.deliveries;
create policy "deliveries member or couriers-admin write" on public.deliveries for all
  using (public.auth_is_merchant_member(merchant_id) or public.auth_has_permission('couriers.manage'))
  with check (public.auth_is_merchant_member(merchant_id) or public.auth_has_permission('couriers.manage'));
drop policy if exists "couriers admin manage read" on public.couriers;
create policy "couriers admin manage read" on public.couriers for select
  using (public.auth_has_permission('couriers.manage') or exists (
    select 1 from public.merchant_members mm where mm.user_id = auth.uid()));
drop policy if exists "couriers admin write" on public.couriers;
create policy "couriers admin write" on public.couriers for all
  using (public.auth_has_permission('couriers.manage'))
  with check (public.auth_has_permission('couriers.manage'));
drop policy if exists "courier_assignments parties read" on public.courier_assignments;
create policy "courier_assignments parties read" on public.courier_assignments for select
  using (exists (select 1 from public.deliveries d where d.id = courier_assignments.delivery_id
                 and (public.auth_owns_order(d.order_id) or public.auth_has_permission('couriers.manage'))));

-- ---------------------------------------------------------------------------
-- 9. Policies — trust, content, notifications, analytics, audit, settings
-- ---------------------------------------------------------------------------
drop policy if exists "promotions public read" on public.promotions;
create policy "promotions public read" on public.promotions for select using (active = true or public.auth_is_admin());
drop policy if exists "promotions admin write" on public.promotions;
create policy "promotions admin write" on public.promotions for all
  using (public.auth_has_permission('settings.edit'))
  with check (public.auth_has_permission('settings.edit'));

drop policy if exists "reviews public read" on public.reviews;
create policy "reviews public read" on public.reviews for select using (true);
drop policy if exists "reviews delivered-order insert" on public.reviews;
create policy "reviews delivered-order insert" on public.reviews for insert
  with check (
    user_id = auth.uid() and exists (
      select 1 from public.orders o join public.order_items oi on oi.order_id = o.id
      where o.id = reviews.order_id and o.customer_user_id = auth.uid()
        and o.status = 'delivered' and oi.product_id = reviews.product_id
    )
  );

drop policy if exists "reports insert own" on public.reports;
create policy "reports insert own" on public.reports for insert
  with check (reporter_id is null or reporter_id = auth.uid());
drop policy if exists "reports moderators read" on public.reports;
create policy "reports moderators read" on public.reports for select
  using (public.auth_has_permission('products.moderate') or public.auth_has_permission('orders.manage'));
drop policy if exists "reports moderators update" on public.reports;
create policy "reports moderators update" on public.reports for update
  using (public.auth_has_permission('products.moderate'))
  with check (public.auth_has_permission('products.moderate'));

drop policy if exists "own notifications" on public.notifications;
create policy "own notifications" on public.notifications for select
  using (user_id = auth.uid()
         or (merchant_id is not null and public.auth_is_merchant_member(merchant_id)));
drop policy if exists "notifications own update" on public.notifications;
create policy "notifications own update" on public.notifications for update
  using (user_id = auth.uid() or (merchant_id is not null and public.auth_is_merchant_member(merchant_id)))
  with check (user_id = auth.uid() or (merchant_id is not null and public.auth_is_merchant_member(merchant_id)));

drop policy if exists "qr_codes member read" on public.qr_codes;
create policy "qr_codes member read" on public.qr_codes for select
  using (exists (select 1 from public.stores s where s.id = qr_codes.store_id
                 and public.auth_is_merchant_member(s.merchant_id)));

drop policy if exists "analytics insert events" on public.analytics_events;
create policy "analytics insert events" on public.analytics_events for insert
  with check (type in ('qr_scan', 'product_view', 'store_view'));
drop policy if exists "analytics member or analyst read" on public.analytics_events;
create policy "analytics member or analyst read" on public.analytics_events for select
  using ((merchant_id is not null and public.auth_is_merchant_member(merchant_id))
         or public.auth_has_permission('analytics.read'));

drop policy if exists "audit admin read" on public.admin_audit_logs;
create policy "audit admin read" on public.admin_audit_logs for select
  using (public.auth_has_permission('audit.read'));
-- INSERTs are performed by server code (service role); UPDATE/DELETE are revoked + trigger-blocked.

drop policy if exists "platform_settings admin read" on public.platform_settings;
create policy "platform_settings admin read" on public.platform_settings for select
  using (public.auth_is_admin());
drop policy if exists "platform_settings finance write" on public.platform_settings;
create policy "platform_settings finance write" on public.platform_settings for all
  using (public.auth_has_permission('finance.settings'))
  with check (public.auth_has_permission('finance.settings'));

-- ---------------------------------------------------------------------------
-- 10. Storage: verification documents stay private (owner-scoped).
--     Wrapped so local/stub environments without storage schema don't fail.
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    execute $pol$
      create policy "verification docs owner read" on storage.objects for select
        to authenticated
        using (bucket_id = 'verification-documents' and owner = auth.uid())
    $pol$;
    execute $pol$
      create policy "verification docs owner insert" on storage.objects for insert
        to authenticated
        with check (bucket_id = 'verification-documents' and owner = auth.uid())
    $pol$;
  end if;
exception when duplicate_object then null;
end $$;
