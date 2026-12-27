# Shopping & ordering engine (Phase 5)

One customer checkout may contain products from several merchants. The engine
creates **one customer-facing parent order** that groups **separate
per-merchant fulfilment orders**, reserves stock transactionally, never
trusts browser prices, and is safe against duplicate submissions.

## Model

| Concept | Local adapter | Supabase |
|---|---|---|
| Parent order | `parentOrders: ParentOrder[]` (`src/lib/types.ts`) | `parent_orders` (migration 0004) |
| Merchant fulfilment order | `orders[]` with `parentId` | `orders.parent_order_id` |
| Idempotency ledger | `idempotency: IdempotencyRecord[]` | `idempotency_keys` (unique indexes, service-role only) |
| Return requests | `returns: ReturnRequest[]` | `return_requests` + `return_items` (RLS) |

Golden rules:

- **Parent** = what the customer sees: one code, address snapshot, payment
  method, summed totals, one status **derived** from its children
  (`deriveParentStatus`: earliest still-active stage wins; all-terminal →
  delivered if any child delivered, else cancelled).
- **Child** = what the merchant works on: own code, items with **price
  snapshots** (name, variant, SKU, unit price frozen at checkout), own
  fulfilment, delivery fee, commission, payout, payment and OTP.
  Merchants only ever see their own children (tenant checks return 404).
- Legacy child orders created before parent orders are wrapped as
  single-child parents in customer responses (`orphanView` in `handlers.ts`),
  so history never breaks.

## Cart

Persistent server-side carts (`carts` by user or guest cookie):

- add/set-quantity/remove all enforce `1 ≤ qty ≤ current stock` **on the
  server** (0 removes the line);
- guest carts **merge into the user cart at login**, capped at stock;
- prices shown in the cart are always recomputed server-side
  (`variantPrice` from the live product + variant delta).

## Checkout — one transaction

`checkout()` (`src/lib/actions.ts`) runs inside `transact()` (`src/lib/db.ts`):
the mutation runs on a deep clone and is only committed (single atomic file
write) when the whole operation succeeds. Any error discards the clone —
**no partial orders, no stock moved, cart untouched**. Steps:

1. **Idempotency replay**: if the actor already processed this key, return
   the existing parent (HTTP 200, `deduplicated: true`) without touching
   stock or creating orders.
2. Validate Moroccan address fields (name, city, district, address) and
   phone (`/^(\+212|0)(6|7)\d{8}$/`).
3. Rebuild the cart groups from the draft DB: server prices × quantities,
   merchant active/verified, fulfilment method offered by each merchant.
4. Aggregate demand per variant across **all** groups; refuse if any stock
   would go negative.
5. Create the parent and one child per merchant (unique codes, snapshots);
   reserve stock line-by-line through `applyStockDelta` (ledger entries
   `Vente — commande CODE`); create per-child payments; notify merchants
   and the customer; record the idempotency key; clear the cart; commit.

Client-supplied totals are ignored by construction (the handler only reads
address/payment/fulfilment fields). The checkout page generates one
idempotency key per attempt (`sessionStorage`), kept across retries and
cleared on success, and disables the submit button while in flight.

Supabase deployment: run the same steps in **one Postgres transaction**
(RPC), claiming the idempotency key first — the unique indexes in 0004 make
concurrent duplicates collapse onto the original parent; stock moves through
`adjust_variant_stock()` (0003) so `CHECK (stock >= 0)` always holds.

## Cancellation

- Per child (existing `orders:cancelByCustomer`, placed/confirmed only,
  restock + payment cancelled + merchant notified).
- Per parent (`orders:cancelParent`): cancels every still-cancellable child
  in one operation, restocks each, notifies each merchant.

## Returns workflow

States: `requested → approved → received → refunded`, plus `rejected`
(merchant, reason required) and `cancelled` (customer, while requested).

- **Customer** (`returns:create`, own delivered child orders only): chooses
  items/quantities — server caps each line at *delivered − already returned*
  — and a reason (`damaged`, `defective`, `wrong_item`, `quality`,
  `changed_mind`, `other`). The merchant is notified.
- **Merchant** (`merchant:returnTransition`, `orders.manage`, own tenant):
  approve → receive/inspect (restocks through the ledger with reason
  `Retour client — RET-… (réception contrôlée)`) → refund.
- **Refund amount** (`computeReturnRefundCents`): returned goods always;
  the delivery fee is also refunded **only when the whole merchant order
  ends up returned**. The merchant settlement is clawed back proportionally
  (goods minus the commission share); if the payout was already settled, a
  negative pending settlement nets against the next payout
  (`adjustSettlementForRefund`).
- UI: customer return form + status chips on `/orders`; merchant review
  buttons on the order detail; pending returns flagged on the dashboard.

## Verification (this phase)

- `npm test` — 53 tests (incl. `orderingEngine.test.ts`: parent-status
  derivation, refund computation, idempotency matching).
- Migration 0004 applied cleanly on embedded Postgres (throwaway check);
  `npm run test:rls` still 18/18.
- Live run — **43 checks passed**: guest→login cart merge and cross-session
  persistence; quantity/stock caps; invalid-fulfilment checkout rolled back
  with stock and cart intact; multi-merchant checkout = 1 parent + 2
  children with server totals (browser total tampering ignored) and price
  snapshots surviving a later merchant price change; idempotent replay
  (same parent, stock reserved once); merchant separation (own child only,
  foreign transition 404); second-buyer insufficient-stock refusal with
  intact cart; **3-buyer simultaneous race on the last unit → exactly 1
  order**; parent cancellation restocking; full return lifecycle
  (over-quantity refused → request → foreign merchant 404 → approve →
  receive/restock → refund = goods + delivery fee, settlement clawed to 0)
  and the rejection path (reason required, no restock).
