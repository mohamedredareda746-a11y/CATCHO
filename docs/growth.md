# Phase 8 — Merchant growth infrastructure

Unique merchant QR codes, shareable links, QR/link campaigns with attribution,
merchant-funded promotions, sales & product & stock performance, configurable
organic ranking, labelled sponsored placements (strictly separate from
organic ranking), and the Catch Max subscription **architecture**
(entitlements configurable, billing permanently off until billing rules exist).

## The honesty rules (non-negotiable)

- **Analytics come only from real events and completed orders.** QR scans,
  link visits and product views are recorded events (`qr_scan`, `visit`,
  `product_view`); sales figures derive from orders — delivered, minus
  refunded returns, on amounts actually paid (promotions prorated).
  Nothing is estimated, extrapolated or invented.
- **Paid is never organic.** Sponsored placements are an admin-curated list
  (`settings.sponsoredProductIds`, max 24, in-stock only) rendered in their
  own labelled section ("Sponsorisé" badge + explanatory note) on the
  homepage and shop page. They are built **outside** `ranked` and
  `rankScore` has no sponsored input at all — buying a placement cannot
  change organic order, and unit tests pin this.
- **No billing.** `SubscriptionPlan.billingEnabled` is a `false` literal in
  the type and is forced to `false` in `admin:planSave` whatever the client
  sends. Assigning a plan (trial/comped/active) charges nothing and is
  audited as such ("no billing charged"). Prices on plans are display-only
  until real billing rules + a payment provider exist.

## QR codes & campaigns

- Every merchant has a permanent store QR (`/s/<qrCode>`) → scan event +
  `catch_qr` cookie → store page; orders from that session carry
  `attributionSource: "qr"`.
- **Campaigns** (`qrCampaigns`): each gets a unique public code derived from
  its name (accent-stripped slug, `-2`/`-3` on collision, also avoiding
  merchant QR collisions). Two entry points, both recorded:
  - QR: `/s/<CODE>` → `qr_scan` event with `campaignId`, sets both
    `catch_qr` (merchant) and `catch_campaign` cookies, redirects to the store.
  - Link: `/store/<slug>?c=<CODE>` → client fires `growth:visit` once →
    `visit` event with `campaignId`, sets `catch_campaign` (30 d, httpOnly).
- Attribution: at checkout the campaign applies **only if its merchant
  matches the order's merchant** → child order gets
  `attributionCampaignId` + `attributionSource: "campaign"` (campaign beats
  plain QR). Campaign stats (scans, visits, attributed orders/revenue) are
  live counts over events + attributed orders — see merchant Croissance page.

## Merchant promotions (merchant-funded, server-side)

`merchantPromotions`: percent (1–90 %) or fixed cents (≤ 1,000,000), scope
store or one own product, optional code, date window, optional usage limit.

- Resolution per merchant at checkout: an explicit `promoCode` (uppercased)
  wins; otherwise the active code-less store-wide promotion applies
  automatically. Product-scope promos discount only that product's lines;
  fixed discounts clamp at the scoped subtotal (`promoDiscountCents`).
- Usage is counted **inside the checkout transaction** — failed checkouts
  never consume a use.
- Money correctness: commission and merchant payout are computed on the
  **discounted** goods (`effectiveCommissionPercent`); returns refund the
  prorated amount actually paid, with settlement clawback over the paid base
  (live-verified: 10 % promo → refund of exactly 90 % of the returned item).
- **Entitlement `promotions.unlimited`**: Starter merchants may have at most
  1 active promotion (enforced on save *and* toggle, 403 with an upsell
  message); Catch Max lifts the cap.

## Performance analytics (`merchant:growthOverview`, gate `analytics.view`)

- **Campaigns**: scans / visits / attributed orders / attributed revenue.
- **Products (30 d)**: real `product_view` events; units & revenue **net**
  (delivered − refunded), paid amounts (promo-prorated); conversion =
  net units ÷ views.
- **Stock (30 d) — entitlement `analytics.advanced`**: sell-through %,
  estimated days of stock left, stockout movements from `inventoryMovements`.
  Without the entitlement the payload is `stockLocked: true` and the UI shows
  a lock explanation instead of numbers.
- Everything is recomputed from `db.analytics` + orders/returns on each call.

## Configurable organic ranking

`rankScore(product, merchant, stats, weights)` — weights in settings
(`rankW_*`, validated 0–100, admin-only `finance.settings`):

| key | meaning | default |
|---|---|---|
| `rankW_stock` | × min(stock,20)/10 tiers | 1 |
| `rankW_sales` | per sale, capped | 0.8 (cap 100) |
| `rankW_views` | per view, capped | 0.02 (cap 1000) |
| `rankW_rating` | × average rating | 6 |
| `rankW_freshness` | decay from day 15 | 0.5 |
| `rankW_verified` | verified merchant bonus | 12 |
| `rankW_topSeller` | top-seller label bonus | 8 |
| `rankW_fulfilment` | reliability bonus | 12 |
| `rankW_cancellation` | per cancellation (penalty) | 20 |

Defaults reproduce the historical formula exactly (unit-tested). Sponsored
status is **not** a ranking input — see above.

## Sponsored placements

- Admin (`finance.settings`) picks products in Admin → Paramètres; each
  product's merchant must hold entitlement **`sponsored.eligible`** on an
  active plan with status trial/active/comped, else the whole save is
  rejected (403, audited as `sponsored.update`).
- Rendered as a separate labelled section (homepage + shop unfiltered page 1),
  in admin order, in-stock only, max 24. A sponsored product may still appear
  in organic results on its own merits — unlabelled there, because that
  position is organic.

## Catch Max subscriptions (architecture only)

Plans (`subscriptionPlans`): Starter (free, no entitlements) and Catch Max
(14900 ¢/mo display price, all four entitlements, `commissionPercentOverride`
8 %). Entitlement catalog (`ENTITLEMENT_CATALOG` in `logic.ts`):

| entitlement | gates |
|---|---|
| `promotions.unlimited` | >1 active promotion |
| `analytics.advanced` | stock performance panel |
| `sponsored.eligible` | admin may place the merchant's products as sponsored |
| `commission.reduced` (+ plan override %) | reduced commission on orders (only with trial/active/comped status; clipped 0–90 %) |

Admins manage plans and assign them (`admin:planSave`, `admin:merchantPlan`,
both `finance.settings`, audited). **No plan ever charges anything**:
`billingEnabled` cannot be turned on. Activating paid plans requires, later:
defined billing rules (proration, failed-payment grace, VAT), a real payment
provider, dunning/cancellation flows — none of which exist yet, deliberately.

## Data model (migration 0007)

`qr_campaigns` (unique `code`), `merchant_promotions`,
`subscription_plans`; merchant subscription columns
(`subscription_plan_id/status/since`, status ∈ none|trial|active|comped);
order `promotion_id`, `attribution_campaign_id/source`; payment
`discount_cents`; analytics `campaign_id/order_id`. RLS: merchants manage own
campaigns/promotions (`auth_is_merchant_member`); plans readable by admins,
writable only with `finance.settings`. Verified on PGlite over 0001–0007
(8 constraint checks).

## Surfaces

- Merchant: **Croissance** (`/merchant/growth`, nav + `analytics.view`):
  store QR + shareable link copy buttons, campaign QRs/links with live stats,
  promotion create/toggle, product & stock performance tables, Catch Max card.
- Admin: Paramètres tab — ranking weights, sponsored picker (eligibility
  shown per row), plan manager + per-merchant plan assignment.
- Customer: sponsored sections (labelled), optional promo-code field at
  checkout, discount line on orders.

## Verification

Unit: `src/lib/growthEngine.test.ts` (11 tests: promo math, weights defaults,
sponsored∉organic, entitlements/commission, campaign codes).
Live: `p8test.py` phases 1–2 — **71/71** (campaigns/QR attribution, promo
checkout math incl. commission override 8 % on discounted goods, prorated
refund, Starter caps & lock states, sponsored eligibility + homepage label,
plan billing forced off, rank-weight settings, audit trail).
