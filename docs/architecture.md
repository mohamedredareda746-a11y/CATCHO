# Catch — Architecture

## Principles

1. **Business logic ≠ UI ≠ infrastructure.** Pages render; `src/lib/handlers.ts` + `src/lib/actions.ts` decide; `src/lib/db.ts` (local JSON) or `src/lib/supabase/*` (production) persist.
2. **Never trust the client.** Prices, stock, permissions and ownership are revalidated server-side on every mutation (checkout re-prices from the DB; merchant actions check `merchantId`; admin actions check RBAC permissions).
3. **Money is integer MAD cents** (`src/lib/money`). **No simulated integrations**: online payment refuses until a real provider adapter exists; notifications are in-app first.
4. **Configurable, never hardcoded** finance: commission %, COD settlement model (A/B), delivery fees, free-delivery threshold, low-stock threshold, moderation on/off — all in `platform_settings`, edited in the admin panel and audit-logged.

## Layout

```
src/
  app/
    (storefront)/   page.tsx (home), shop/, marketplace/ (alias→/shop), categories/,
                    product/[id]/, store/[slug]/, stores/
    (customer)/     cart/, checkout/, orders/, account/
    (merchant)/     merchant/ (dashboard), sell/ (onboarding application)
    (admin)/        admin/
    (auth)/         login/, register/
    api/            single dispatcher: POST/GET /api?action=… (see lib/handlers.ts)
    s/[code]/       Catch QR redirect + attribution cookie
  components/
    ui/             shadcn/ui-style design system (button, input, card, badge, table,
                    dialog, toast, feedback states) — tokens in tailwind.config.ts
    layout/         Header/Footer chrome
    *.tsx           marketplace widgets (ProductCard, Q&A, share/QR, recently viewed)
  features/         authentication (Zod schemas), merchants, catalog, inventory, cart,
                    checkout, orders, payments, delivery, analytics, notifications
  lib/
    db.ts           local MVP persistence adapter (JSON file, atomic writes, auto-seed)
    supabase/       browser + server clients (return null until env configured)
    actions.ts      cart/search/checkout/stock business logic
    handlers.ts     API action handlers: authz + audit + notifications
    auth.ts         sessions (httpOnly), scrypt passwords, rate limiting
    logic.ts        ranking engine, RBAC, slugs, Moroccan phone
    money/          integer-cents MAD helpers
    permissions/    RBAC public surface (8 admin roles, granular permissions)
    validation/     shared Zod schemas (checkout, product upsert…)
    i18n.ts         FR/EN/AR dictionaries (full RTL for Arabic)
    types.ts        domain types mirroring the SQL schema
    server.ts       server-side catalogue reads (ranked, filtered)
    payments.ts     online-payment adapter interface (unconfigured by design)
supabase/
  migrations/0001_init.sql   production schema (33 tables, RLS, constraints)
  seed.sql                   labelled demo seed (settings, categories, promo)
  tests/                     structural RLS/constraint checks
docs/  architecture.md · database.md · security.md · deployment.md · implementation-log.md · TESTING.md
```

## Request flow (example: place a COD order)

1. Browser → `POST /api {action:"checkout", input}` (React Hook Form + Zod on the client).
2. `src/app/api/route.ts` resolves session/guest + QR attribution cookie, dispatches to `handlers.ts`.
3. `actions.checkout` revalidates phone/address, re-prices every item from the DB, checks stock per variant, splits by merchant, applies configured commission + delivery fees, decrements stock with inventory movements, creates orders + COD payment records + notifications.
4. Merchant advances the order (`merchant:orderTransition` with `op`), chooses fulfilment (`merchant:setFulfilment` creates a `deliveries` row for courier/third-party), assigns a courier manually; delivery completes only with the customer's OTP.
5. Admin reconciles COD settlements; every sensitive admin action writes an immutable audit entry.

## Rendering

Storefront pages are Server Components reading via `lib/server.ts` (ranked catalogue); interactive islands (cart, product actions, dashboards, forms) are Client Components using `AppProvider` (lang/user/cart context) and the `/api` dispatcher. Forms use React Hook Form + Zod (`features/authentication/schemas.ts`, `lib/validation`).
