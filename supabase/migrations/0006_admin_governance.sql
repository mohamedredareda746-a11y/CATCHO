-- 0006: Phase 7 — complete administration system
-- * "Support Admin" role name (replaces "Customer Support Admin")
-- * admin_invitations table (hashed token, expiry, single use) + RLS
-- * auth_has_permission aligned with the TS source of truth:
--   a non-empty custom permissions array REPLACES role defaults.
-- * audit log index
--
-- Governance (also enforced in the API handlers): Boss(100) > Super(90) >
-- specialists(50); no self-management; Boss/Super roles granted only by a
-- Boss; grants limited to permissions the grantor already holds; the last
-- active Boss Admin can never be suspended/removed/demoted.

-- 1) Role name: Support Admin
alter table public.profiles drop constraint if exists profiles_admin_role_check;
alter table public.profiles
  add constraint profiles_admin_role_check
  check (admin_role is null or admin_role in (
    'Super Admin', 'Boss Admin', 'Operations Admin', 'Merchant Verification Admin',
    'Finance Admin', 'Support Admin', 'Product Moderator', 'Analyst'));

-- 2) Permission resolution aligned with src/lib/logic.ts (adminEffectivePerms)
create or replace function public.auth_has_permission(perm text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.account_role = 'admin' and p.status = 'active'
      and (
        -- custom permission set (non-empty) replaces role defaults
        (cardinality(p.permissions) > 0 and perm = any(p.permissions))
        or (cardinality(p.permissions) = 0 and (
          p.admin_role in ('Super Admin', 'Boss Admin')
          or (p.admin_role = 'Operations Admin' and perm in ('orders.manage', 'couriers.manage', 'analytics.read', 'audit.read'))
          or (p.admin_role = 'Merchant Verification Admin' and perm in ('merchants.review', 'merchants.verify', 'merchants.suspend'))
          or (p.admin_role = 'Finance Admin' and perm in ('cod.reconcile', 'orders.refund', 'finance.settings', 'analytics.read'))
          or (p.admin_role = 'Support Admin' and perm in ('orders.manage', 'complaints.manage', 'audit.read'))
          or (p.admin_role = 'Product Moderator' and perm in ('products.moderate'))
          or (p.admin_role = 'Analyst' and perm in ('analytics.read'))
        ))
      )
  );
$$;

-- 3) Admin invitations (token stored hashed; accepted/revoked/expired lifecycle)
create table if not exists public.admin_invitations (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  name text,
  admin_role text not null check (admin_role in (
    'Super Admin', 'Boss Admin', 'Operations Admin', 'Merchant Verification Admin',
    'Finance Admin', 'Support Admin', 'Product Moderator', 'Analyst')),
  permissions text[] not null default '{}',
  token_hash text not null,
  invited_by uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','revoked','expired')),
  expires_at timestamptz not null,
  accepted_user_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists admin_invitations_email_idx on public.admin_invitations (email, status);
create index if not exists admin_invitations_token_idx on public.admin_invitations (token_hash);

alter table public.admin_invitations enable row level security;

drop policy if exists admin_invitations_admin_all on public.admin_invitations;
create policy admin_invitations_admin_all on public.admin_invitations
  for all to authenticated
  using (public.auth_has_permission('admins.invite') or public.auth_has_permission('admins.roles'))
  with check (public.auth_has_permission('admins.invite') or public.auth_has_permission('admins.roles'));

-- 4) Audit log read index (append-only triggers/revokes already in 0002)
create index if not exists admin_audit_logs_created_idx on public.admin_audit_logs (created_at desc);

comment on table public.admin_invitations is
  'Admin invitations: token_hash = sha256(token); 7-day expiry; single use. Creation/acceptance/revocation are mirrored by admin_audit_logs rows. Public signup NEVER creates admins (see handle_new_user guard in 0002).';
