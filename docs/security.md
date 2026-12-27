# Catch — Security model

## Authentication & sessions
- Passwords hashed with **scrypt** (per-user salt) in the MVP adapter; production uses Supabase Auth (server-side JWT validation via `getUser()`, httpOnly cookies, middleware refresh — see `docs/auth.md`).
- **Account status**: suspended accounts (`profiles.status='suspended'` / local `users.status`) are rejected at login/session resolution and their live sessions are killed immediately (`admin:userStatus`, requires `accounts.manage`).
- Sessions are random 256-bit tokens in **httpOnly, SameSite=Lax** cookies; logout invalidates server-side.
- **Rate limiting** on login/register (in-memory MVP; move to Redis/Upstash at scale).

## Authorization (server-side, always)
- Every `/api` action re-checks identity: customers → own orders only; merchants → own store's products/orders only; admins → granular RBAC permission per action (`src/lib/permissions`: Super Admin, Boss Admin, Operations Admin, Merchant Verification Admin, Finance Admin, Customer Support Admin, Product Moderator, Analyst).
- Verification labels (`store_verified`, `brand_verified`, `authorized_distributor`, `top_seller`) can only be granted by an admin after reviewing evidence — never automatic, never purchasable.
- Organic ranking cannot be bought; sponsored placements must be labelled.

## Money & payments integrity
- Client-sent prices/totals are **never trusted**: checkout re-reads prices/stock from the DB.
- All amounts are integer MAD cents; commission/payout splits computed server-side from configurable settings.
- **No card data** is stored anywhere; online payments require a real provider adapter (`src/lib/payments.ts`) — until configured, checkout refuses `online`.
- COD Model A (funds custody via couriers) stays disabled pending legal/payment-provider review; Model B default.

## Privacy
- Customer phone/address are exposed only to the merchant fulfilling that order and to admins with `orders.manage`.
- Delivery OTP: the code is shown only to the customer; courier deliveries require it to confirm hand-over. (Production: store only a hash — see SQL schema note.)
- Analytics attribution uses server-side counting + a first-party cookie; no third-party trackers.

## Auditability
- Immutable audit log (`admin_audit_logs`) records actor, action, target, previous/new values for merchant verification, moderation, settings, settlements, RBAC changes.
- Inventory movements record every stock change with reason and actor.

## Data validation
- Zod schemas on forms (React Hook Form) **and** equivalent checks server-side (Moroccan phone format, required fields, quantities ≤ stock).
- Secure image handling: product images are URLs in the MVP; production uploads go to Supabase Storage private/public buckets with type/size limits (adapter point: product upsert handler).
