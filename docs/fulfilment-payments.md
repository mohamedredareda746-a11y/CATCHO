# Phase 6 — Fulfilment & payment infrastructure

Catch currently accepts **Cash on Delivery (COD) only**. No online payment
provider is configured, no payment is simulated, and Catch does **not** hold
or transfer customer funds. Activating online payments (or COD Model A, where
funds transit through Catch) requires legal review and a real
payment-provider contract (e.g. CMI/Stripe) — the plugin point is ready
(`src/lib/payments.ts`, `paymentProviderStatus()`), the integration is not.

## Fulfilment methods (per merchant, chosen at checkout)

| Method | Value | Delivery request | Who executes | Provider |
|---|---|---|---|---|
| Customer pickup | `pickup` | none — 6-digit `pickupCode` on the order | Merchant confirms with the customer's code | — |
| Merchant-owned delivery | `merchant_delivery` | created at checkout, `awaiting_merchant` | Merchant's own driver/team | `merchant_fleet` |
| Independent courier | `courier` | created at checkout, `awaiting_courier` | Courier assigned manually by merchant/admin | `courier_manuel` |
| Third-party delivery company | `third_party` | created at checkout, `awaiting_courier` | Delivery company (assigned manually) | `third_party` |

A delivery request is created **at checkout** for every non-pickup child
order (pickup/destination addresses snapshotted, fee recorded). Courier
assignment is manual: `admin:assignCourier` / `merchant:assignCourier` pick
from courier **profiles**; a profile may be linked to a courier login
(`courierUserId`) so the rider gets their own app (`/courier`) and delivery
notifications. Admins can create a profile with a login account in one step
(`admin:courierSave` with `createAccount` + email → temporary password
returned once).

## Delivery state machine (server-enforced, single source of truth)

`canDeliveryTransition(status, op, provider)` in `src/lib/logic.ts` —
ops: `picked_up`, `in_transit`, `deliver` (OTP-gated), `fail` (reason
required), `retry`, `return` (to merchant, restocks).

```
awaiting_courier ──assign──▶ courier_assigned ──▶ picked_up ──▶ in_transit ──▶ delivered (OTP)
        │                          │                    │            │             _fail/retry/return_
        └── fail ──────────────────┴────────────────────┴──▶ failed ─┴─▶ retry (attempts+1)
awaiting_merchant ──deliver (merchant_fleet shortcut)──▶                       │
failed ──return──▶ returned (restocked, COD due cancelled) ◀────────────────────┘
```

- Independent/third-party couriers cannot deliver before pickup (no
  `courier_assigned → delivered` shortcut); `merchant_fleet` may deliver
  directly from `awaiting_merchant`/`courier_assigned`.
- Terminal states (`delivered`, `returned`, `cancelled`) accept nothing.
- The assigned courier acts via `delivery:act` (scoped to
  `deliveries.courierUserId === actor`); the merchant team of the owning
  merchant may also act. Everyone else gets 404. Every transition is
  history-logged and audit-logged, and the customer sees a tracking timeline
  on `/orders`.
- **Proof of delivery**: `deliver` requires the customer's 6-digit OTP
  (shown only to the customer). **Pickup** uses the separate `pickupCode`,
  confirmed by the merchant (`merchant:orderTransition` `pickupConfirm`).
  Both complete through the single `completeDelivery()` path.

## Money: kept separate, never simulated

Per child order, amounts stay in distinct fields end-to-end (types → payment
record → COD report):

- `productCents` — goods; `deliveryCents` — delivery charge paid by the customer;
  `commissionCents` — Catch platform fee; `courierFeeCents` — courier charge;
  `merchantPayoutCents` — goods − commission (the settlement amount).
- COD cash: `codCollectedCents` + `codCollectedByType` (`merchant|courier`) +
  `codCollectedById` + `codCollectedAt` record **who** took the cash at
  delivery (`cod_collected` status). Remittance back is tracked separately:
  `codRemittedCents` + `codRemittedAt`, recorded by an admin via `cod:remit`
  (Finance permission `cod.reconcile`; over-remittance rejected).
  `codOutstandingCents()` = collected − remitted (floored at 0).
- **Settlement model** (`settings.codSettlementModel`, configurable):
  - **B (default)**: courier/merchant remits directly to the merchant; Catch
    reconciles amounts and invoices its commission. No customer funds transit Catch.
  - **A**: courier remits to Catch, then Catch pays the merchant. **Requires
    legal + payment-provider approval before activation** — flagged in the
    admin UI and in the settings.
- Settlements are booked at delivery completion (`status: pending`, model
  snapshotted), marked settled by Finance with an optional bank reference
  (`admin:settle` → `settledAt`, `settledBy`, `reference`). Double-settle is
  rejected. Returns claw the settlement back (Phase 5).

## Reconciliation (admin → Commandes & COD)

Permission-gated (`cod.reconcile`) report, computed live from payment records:
totals with every amount separate (collected / remitted / outstanding,
goods, delivery charges, commissions, courier fees, payouts, settled
amounts), balances per collector (each independent courier and direct
merchant collection), and a per-payment detail table where Finance records
remittances (partial allowed; exceeds-outstanding rejected). The payment
status line always states plainly that online payment is **not activated**.

## Courier app (`/courier`)

Dedicated surface for role `courier` (linked from the account menu): only
deliveries assigned to that courier, with pickup address, customer,
destination, items and the COD amount to collect; actions follow the state
machine above (pickup → in transit → OTP delivery / fail with reason →
retry / return). Customers/admins/merchants get an explanatory restricted
page. The header shows "Mes livraisons" only to courier accounts.

## Data model

Supabase migration `0005_fulfilment_payments.sql` (PGlite-validated on top of
0001–0004): `courier` added to `profiles.account_role`; deliveries gain
`courier_user_id`, `attempts`, `failure_reason`, `picked_up_at`,
`delivered_at`, `returned_at`, `pickup_address`, `destination`, `history`,
`updated_at`; couriers gain `kind` (`independent|company`), `company_name`,
`email`, `zones`, `courier_user_id`; payments gain the COD
collection/remittance columns; settlements gain `settled_at/settled_by/
reference`; orders gain `pickup_code`. RLS: couriers read/update only their
own assigned deliveries; admins reconcile payments/settlements.

## Verified (live suite, 66 checks)

All four fulfilment methods; illegal transitions rejected (deliver before
pickup, double pickup, deliver from failed, retry from returned, customer /
unrelated-merchant acting on a delivery); wrong-OTP and wrong-pickup-code
rejection; failed delivery requires a reason, retry increments attempts;
return-to-merchant restocks; online checkout refused with cart intact;
COD partial/over/final remittance rules; settlement settle-with-reference and
double-settle rejection; courier profile + account creation and login;
permission gates (`cod.reconcile`, `couriers.manage`). Unit coverage:
`src/lib/fulfilmentPayments.test.ts` (full transition matrix incl. the
merchant-fleet shortcut, COD outstanding math, adapter-stays-offline).
