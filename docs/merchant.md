# Merchant system (Phase 4)

Complete merchant management for Catch, verified end-to-end against the running
app (see "Verification" below). All mutations are enforced **server-side**:
tenant (your own merchant only) + merchant-team permission. Hiding buttons in
the UI is never the security boundary.

## Routes (`src/app/(merchant)/merchant/`)

| URL | What |
|---|---|
| `/merchant` | Dashboard: revenue (30 d), orders to process, active products, low-stock alerts, 14-day activity chart, latest stock movements, unanswered customer questions |
| `/merchant/products` | Product list (stock, sales, status) with edit/archive |
| `/merchant/products/new` · `/merchant/products/[id]/edit` | Product editor: details, pricing (MAD + optional compare-at), image URLs **or uploads**, variants with SKU/price delta/stock |
| `/merchant/inventory` | Per-variant stock levels, manual adjustments (+/− or absolute set, mandatory reason), full movement journal |
| `/merchant/orders` · `/merchant/orders/[orderId]` | Order inbox with status filters; order detail with workflow buttons (confirm → prepare → ready → dispatch → transit → OTP-gated delivery), fulfilment choice, courier assignment, financials, history, and the customer message thread |
| `/merchant/analytics` | Real sales analytics: delivered revenue, average basket, cancellations, units, product views, QR scans, COD settlement state, 30-day chart, top products |
| `/merchant/store` | Public store profile editor (description, contacts, hours, returns, address, logo/cover, delivery methods) + link to the public page |
| `/merchant/team` | Team members, roles and per-member permissions (owner-managed) |
| `/merchant/qr` | Downloadable/printable store QR code pointing at `/s/<code>`, scan counter, regeneration |

Customers reply to merchants from `/orders` (message thread per order).

## Merchant-team permissions

`src/lib/logic.ts`: `MERCHANT_PERMISSIONS` =
`products.manage`, `inventory.manage`, `orders.manage`, `store.edit`,
`communications.manage`, `analytics.view`, `team.manage`.

- **Owner** (`merchant.ownerUserId`): all permissions, sole holder of `team.manage` by default.
- **Manager**: products, inventory, orders, communications, analytics by default (+ optional grants).
- **Staff**: only explicitly granted permissions.

Enforced in `src/lib/handlers.ts` via `gateMerchant()` on every merchant
mutation (product upsert/archive, stock adjust, order transitions,
fulfilment, courier assignment, store edit, Q&A, messages, QR regeneration,
team changes). A member without the permission gets **403** even with a raw
API call. Cross-tenant attempts (another merchant's product/order/question)
return **404**. Supabase mirror: `profiles.merchant_role` /
`merchant_permissions` (migration 0003) + RLS `auth_is_merchant_member`.

## Inventory ledger — no negative stock

Every stock change goes through one guarded operation,
`applyStockDelta()` (`src/lib/actions.ts`):

- rejects zero deltas and any result < 0 (**422**, no movement written);
- always appends an `InventoryMovement { actor, timestamp, delta, before,
  after, reason, variant }` — creation stock, product edits (per-variant
  deltas, added/removed variants), manual adjustments (reason **required**),
  checkout sales (`Vente — commande CODE`), and cancel/reject restocks;
- notifies the merchant when stock crosses the configured low-stock threshold
  (`settings.lowStockThreshold`, default 5).

Concurrency: the local adapter serializes the whole API dispatcher
(`handle()` in `handlers.ts`), so check-then-decrement sequences are atomic;
checkout additionally pre-validates aggregated demand per variant across all
cart groups before mutating anything. In Supabase mode the equivalent is
`adjust_variant_stock()` (migration 0003: `SELECT … FOR UPDATE`, raises on
insufficient stock, writes the ledger row in the same transaction) plus
`CHECK (stock >= 0)` on `inventory`.

SKUs are unique per merchant (`findDuplicateSku`, case-insensitive); the
editor also rejects duplicates inside one submission.

## Image uploads

`POST /api/upload` (merchant members only, PNG/JPG/WebP/GIF/AVIF, 5 MB max):

- Supabase configured → `product-images` bucket via the server-only
  service-role client, returns the public URL;
- local MVP → `data/uploads/<merchantId>/<file>`, served by the
  `/uploads/[merchantId]/[file]` route handler (Next production serves
  `public/` from a build-time manifest, so runtime files cannot live there).

## Customer communication

Order-scoped threads (`db.messages` / `order_messages` table, migration 0003,
append-only): merchant ↔ customer, each side notified in-app. Product
questions are answered from the dashboard (ownership-checked — answering
another merchant's question returns 404).

## Store QR

Per-store code (`Merchant.qrCode`, linked to the `/s/[code]` attribution
route). The QR page renders a real PNG (`qrcode` package) for the absolute
`/s/<code>` URL derived from the request host, shows the scan count from
analytics events, and allows regeneration (`store.edit`) — the old code stops
working immediately.

## Analytics definitions

`summarizeMerchantSales` in `logic.ts` (pure, unit-tested): revenue = subtotal of
**delivered** orders; gross/average basket exclude cancelled/rejected; units
and top-products come from live orders only. Nothing is invented — with no
orders the numbers are 0.

## Verification (this phase)

- `npm test` — 44 tests (incl. `merchantInventory.test.ts`: ledger recording,
  negative-stock refusal, low-stock alerts, permission resolution, SKU
  uniqueness, sales summary).
- `npm run test:rls` — 18/18 (unchanged); migration 0003 additionally applied
  cleanly on embedded Postgres in a throwaway check.
- Live API/UI run — **46 checks passed**: product create/edit with journalled
  deltas (initial stock, +5 restock edit, −2 removed variant, +4 added
  variant), duplicate-SKU refusal, negative-stock and missing-reason refusals,
  low-stock notification, COD checkout sale movement, two-way order messaging,
  staff permission denials (403) and allowed action (confirm), cross-tenant
  404s (stock, product edit, message, foreign customer reply, foreign Q&A),
  **5-way concurrent purchase of the last unit → exactly 1 order, stock 0,
  1 sale movement**, image upload + serving (and customer upload → 403), QR
  regeneration gating, all merchant pages rendering, member removal revoking
  access immediately.

Note for testers: auth endpoints are rate-limited (10 attempts / 10 min / IP,
Phase 2) — bulk account creation in tests must be spread across restarts.
