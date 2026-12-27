-- 0008: Pilot hardening — subscription fields on merchants are admin-managed.
-- Without this guard, a merchant member could update their own row directly
-- via PostgREST (the merchants UPDATE policy allows member edits) and set
-- subscription_status='comped' + a plan id, self-granting Catch Max
-- entitlements (unlimited promotions, advanced analytics, sponsored
-- eligibility, reduced commission) without any payment or admin approval.
-- The trigger blocks exactly those columns for non-admin authenticated users;
-- service_role (auth.role() <> 'authenticated') and admins are unaffected.

create or replace function public.guard_merchant_subscription()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.role() = 'authenticated' and not public.auth_is_admin()
     and (new.subscription_plan_id is distinct from old.subscription_plan_id
       or new.subscription_status is distinct from old.subscription_status
       or new.subscription_since is distinct from old.subscription_since) then
    raise exception 'subscription fields are administered by Catch (admin only)';
  end if;
  return new;
end;
$$;

drop trigger if exists merchants_guard_subscription on public.merchants;
create trigger merchants_guard_subscription
  before update on public.merchants
  for each row execute function public.guard_merchant_subscription();

comment on function public.guard_merchant_subscription() is
  'Prevents merchants from self-assigning subscription plan/status via direct table writes (pilot hardening, found in RLS review). Admins (finance.settings via admin actions) and service_role are unaffected.';

-- 6) Table privileges for post-0002 tables. 0002 granted on all tables existing
-- at that time; tables created in 0003-0007 relied on Supabase default
-- privileges. Grant explicitly so RLS (not the grant layer) is the only gate,
-- on any Postgres — found by the local RLS harness (42501 on qr_campaigns).
grant select, insert, update, delete on
  public.order_messages, public.idempotency_keys, public.parent_orders,
  public.return_items, public.return_requests, public.admin_invitations,
  public.qr_campaigns, public.merchant_promotions, public.subscription_plans
  to authenticated;
