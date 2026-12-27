# Catch — Database & Authentication (Phase 2)

## Modes: Supabase (production) vs local MVP adapter

The app resolves identity in `src/lib/auth.ts` (`currentUser()`):

- **Supabase configured** (`NEXT_PUBLIC_SUPABASE_URL` + `NEXT_PUBLIC_SUPABASE_ANON_KEY` set): JWTs are validated server-side via `supabase.auth.getUser()`; role/status/permissions come from `public.profiles`; sessions live in httpOnly cookies managed by `@supabase/ssr`; `src/middleware.ts` refreshes sessions and redirects unauthenticated users away from `/admin`, `/merchant`, `/account`.
- **Not configured**: the local adapter (`data/db.json`) issues its own httpOnly session tokens with scrypt password hashes. This is the pre-launch demo mode — clearly labelled in the UI. Switching modes is by env var only; identity is never trusted from the client in either mode.

## Schema delivered

| Migration | Contents |
|---|---|
| `0001_init.sql` | All domain tables: `profiles`, `users`, `roles`, `permissions`, `user_roles`, `merchants`, `merchant_members`, `merchant_verifications`, `verification_documents`, `stores`, `store_locations`, `categories`, `brands`, catalogue, orders, payments/COD, delivery, trust, `admin_audit_logs`, `platform_settings` |
| `0002_auth_rbac_policies.sql` | `profiles` role/status/permission columns; RBAC seed data; helper functions (`auth_is_admin`, `auth_has_permission`, `auth_is_merchant_member/store_member`, `auth_owns_order`); new-user trigger; privilege-escalation + order-financials guard triggers; append-only audit trigger; **complete RLS policy set** for every table; public-safe `stores_public` view; private verification-document storage policies |

## Registration & roles — the rules

- **Public sign-up creates customers only.** `handle_new_user()` forces `account_role='customer'` regardless of signup metadata, and a trigger blocks any non-admin from changing role/admin_role/permissions/status afterwards. **There is no public admin registration path.**
- **Merchants** apply via onboarding (`/sell`); approval creates `merchant_members` ownership (RLS scopes everything by membership).
- **Admins are provisioned server-side only** (`admin:createAdmin`, requires `admins.invite`): in Supabase mode it uses the **service-role key inside the server** (`src/lib/supabase/admin.ts`, throws if imported client-side, never `NEXT_PUBLIC_`), creates the auth user with `email_confirm`, then sets `account_role='admin'` + role permissions and writes an audit row. Without the service key the action refuses (503) instead of faking success.
- **8 admin roles** with granular permissions (Super/Boss Admin, Operations, Merchant Verification, Finance, Customer Support, Product Moderator, Analyst) — mirrored in SQL (`auth_has_permission`) and TS (`src/lib/logic.ts`), enforced on the server for every action.

## Account status management

`admin:userStatus` (requires `accounts.manage` — Super/Boss Admin by default):
- Local mode: flips `users.status`, **deletes the target's live sessions immediately**, audits, notifies.
- Supabase mode: updates `profiles.status`, calls `auth.admin.signOut(userId, 'global')`, writes `admin_audit_logs`. Suspended profiles are also rejected at session resolution (`appUserFromSupabase` returns null → 403 on login).
- Admins cannot suspend their own account.

## Row Level Security summary

- **Customers:** own profile, own cart, own orders/items/addresses/payments/deliveries/notifications; reviews only on own delivered orders.
- **Merchants:** only their own store's products, inventory, orders, settlements, analytics, QR codes (via `auth_is_merchant_member`). Public read is limited to active products and verified/active merchants (plus the column-safe `stores_public` view).
- **Admins:** permission-scoped (`auth_has_permission('cod.reconcile')`, `merchants.verify`, …) — e.g. an Analyst can read analytics but cannot read orders or settle COD.
- **Anon:** catalogue/storefront reads + event/report inserts only; no orders/profiles/payments access.
- **Audit log:** SELECT for `audit.read`, INSERT service-only, UPDATE/DELETE revoked **and** trigger-blocked.
- **Financial integrity:** order money columns can't be forged by merchants/customers (guard trigger) — server code owns financials.

## Tests proving unauthorized access is blocked

```bash
npm run test:rls   # live Postgres (PGlite/WASM): applies 0001+0002, seeds 2 tenants,
                   # asserts 18 cross-tenant/escalation/anon/audit checks as the
                   # `authenticated` role with JWT claims. Exit 0 = all blocked.
npm test           # Vitest: app-level authz matrix (src/lib/authz.test.ts), RBAC, schemas
```

Harness note: PGlite ships without the `pgcrypto` extension, so `run-rls-local.mjs` skips that one line locally (`gen_random_uuid()` is core in PG13+); Supabase provides it natively. On a real Supabase project, apply with `supabase db push` and re-run the same assertions against the project pooler.
