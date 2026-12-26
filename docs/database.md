# Catch — Database

## Production target: Supabase PostgreSQL

`supabase/migrations/0001_init.sql` defines the full schema (33 tables):

- **Identity/RBAC:** `profiles`, `users`, `roles`, `permissions`, `user_roles`
- **Merchants:** `merchants`, `merchant_members`, `merchant_verifications`, `verification_documents`, `stores`, `store_locations`
- **Catalogue:** `categories`, `brands`, `products`, `product_variants`, `product_images`, `inventory`, `inventory_movements`
- **Commerce:** `carts`, `cart_items`, `orders`, `order_items`, `order_addresses` — order rows **snapshot** product name, SKU, unit price, merchant and fees at purchase time
- **Money:** `payments`, `payment_transactions`, `cod_collections`, `merchant_settlements`, `refunds`, `commissions`, `subscriptions`
- **Delivery:** `couriers`, `deliveries`, `courier_assignments`
- **Trust/content:** `promotions`, `reviews` (unique per delivered order), `reports`, `notifications`, `qr_codes`, `analytics_events`, `admin_audit_logs` (append-only), `platform_settings`

Conventions: **integer cents of MAD** everywhere (`price_cents`, `*_cents`), `check` constraints (non-negative stock/prices, order-total invariant), indexes on hot paths (products by store/status, orders by merchant+status, analytics by merchant+date), `Africa/Casablanca` timestamps (`timestamptz`).

## Row Level Security

Enabled on all sensitive tables. Customers see only their orders/addresses; merchant members only their store's orders; active products/stores are public; `admin_audit_logs` is SELECT-only for admins with UPDATE/DELETE revoked. Writes go through server-side code with RBAC checks — RLS is defence-in-depth, not the only gate. Structural checks live in `supabase/tests/rls_checks.sql`.

## Local MVP adapter (until Supabase is connected)

`src/lib/db.ts` mirrors the same collections in `data/db.json` (git-ignored, atomically rewritten, auto-seeded with **labelled demo** data). Swapping to Supabase means implementing the same repository calls in `src/lib/supabase/` (clients already scaffolded) against the SQL schema — handlers/business logic stay unchanged.

## Phase 2 additions (`0002_auth_rbac_policies.sql`)

Profile role/status/permission columns, RBAC seed data, `auth_is_admin()` / `auth_has_permission()` / `auth_is_merchant_member()` helpers, new-user trigger (public signup can only ever create customers), privilege-escalation and order-financials guard triggers, append-only `admin_audit_logs`, the complete RLS policy set for every table, a column-safe `stores_public` view, and owner-scoped storage policies for verification documents. Verified live with `npm run test:rls` (18/18 unauthorized-access checks pass on ephemeral Postgres).

## Applying the production schema

```bash
# Supabase CLI (recommended) or psql against the project pooler:
supabase db push                      # applies supabase/migrations/*
# or: psql "$DATABASE_URL" -f supabase/migrations/0001_init.sql
psql "$DATABASE_URL" -f supabase/seed.sql
psql "$TEST_DATABASE_URL" -f supabase/tests/rls_checks.sql
```

Then set `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` (see `.env.example`).
