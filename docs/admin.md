# Phase 7 — Administration system (8 roles, governance, invitations)

Catch's back-office is a permission-driven console (`/admin`). Every action is
enforced **server-side** (and mirrored in Postgres RLS/`auth_has_permission`),
and every privileged action is written to an **append-only audit log**.

## The 8 official roles

| Role | Permissions (defaults) | Primary surface |
|---|---|---|
| **Boss Admin** | all 18 | Full console + admin governance (grants Boss/Super roles) |
| **Super Admin** | all 18 | Full console except granting Boss/Super and managing Bosses |
| **Operations Admin** | orders.manage, couriers.manage, analytics.read, audit.read | Orders, deliveries monitoring, couriers |
| **Finance Admin** | cod.reconcile, orders.refund, finance.settings, analytics.read | Finance & COD tab, settlements, financial settings |
| **Merchant Verification Admin** | merchants.review, merchants.verify, merchants.suspend | Merchant approvals, verification labels, suspension |
| **Support Admin** | orders.manage, complaints.manage, audit.read | Customer complaints, order monitoring |
| **Product Moderator** | products.moderate | Product moderation (+ product complaints) |
| **Analyst** | analytics.read | Overview metrics only — no datasets beyond aggregates |

Permission keys (18): `merchants.review`, `merchants.verify`, `merchants.suspend`,
`products.moderate`, `products.pricing`, `orders.manage`, `orders.refund`,
`cod.reconcile`, `couriers.manage`, `finance.settings`, `admins.invite`,
`admins.roles`, `admins.suspend`, `audit.read`, `settings.edit`,
`analytics.read`, `accounts.manage`, `complaints.manage`.

Source of truth: `ADMIN_ROLE_PERMS` in `src/lib/logic.ts`, mirrored by
`public.auth_has_permission()` in Supabase migrations (0002 as amended by 0006).

### Effective permissions
A non-empty custom `permissions` list on an account **replaces** the role
defaults (no silent union) — `adminEffectivePerms()` in `logic.ts`, mirrored
in SQL with `cardinality(p.permissions)`. Empty list = role defaults.

## Governance rules (Boss manages admins)

Enforced in the handlers (`guardAdminGovernance`, `canManageAdmin`,
`canGrantAdminRole`, `canGrantPermissions` — pure helpers, unit-tested):

1. **Rank hierarchy** — Boss (100) > Super (90) > specialists (50). You may
   only manage admins of strictly lower rank. Peer Boss→Boss management is
   allowed only while more than one Boss exists.
2. **No self-management** — nobody can edit their own role/permissions,
   suspend, or remove their own account.
3. **Role grants** — Boss and Super roles can only be granted by a Boss Admin
   (invite, direct-create, or promotion). Any other role can only be granted
   if **every** permission of that role is already held by the grantor.
4. **Permission grants** — custom permissions must be known keys that the
   grantor already holds (anti-amplification: nobody can mint powers they
   don't have, e.g. an Analyst with only `admins.roles` cannot hand out
   `cod.reconcile`).
5. **Last-Boss lockout protection** — the last *active* Boss Admin cannot be
   suspended, removed, or demoted, and must always retain
   `admins.invite`/`admins.roles`/`admins.suspend` (a suspended Boss is not
   protected: removing them while another Boss is active is allowed).
6. **Suspension kills sessions** — toggling an admin to suspended deletes
   their live sessions immediately and blocks login; reactivation requires a
   fresh login.
7. **Dedicated admin removal** (`admin:removeAdmin`, requires `admins.roles`)
   deletes the account and sessions; the `admin:userStatus` path applies the
   same governance when the target is an admin (no back-door around rank).

## Admin invitations

Public sign-up can only ever create customers (DB trigger guard in 0002).
Admin accounts are created only server-side, two ways:

- **Invitation** (`admin:inviteCreate` → `admin:inviteAccept`): the inviter
  (holder of `admins.invite`, governance-checked) creates a pending invitation
  with role and optional custom permissions. The plain token is returned
  **once** to the inviter (to transmit securely); only its SHA-256 hash is
  stored. The invitee accepts with token + name + password (≥8 chars) →
  account created with the invited role/permissions. Tokens expire after
  **7 days**, are **single-use**, and can be revoked (`admin:inviteRevoke`).
  Duplicate pending invitations and emails already tied to an account are
  rejected.
- **Direct creation** (`admin:createAdmin`, service-role only in Supabase
  mode) — for break-glass provisioning by a Boss; same governance checks.

## Console surfaces (`/admin`, tabs gated by permission)

- **Vue d'ensemble** — real metrics (GMV, commissions, COD dues, deliveries,
  reports, QR scans). Payload is **scoped server-side**: Analysts receive no
  audit logs, user roster, payments or settlements; Support receives no
  payments; only `audit.read` holders receive audit logs.
- **Marchands** — verification review: approve (grants verified status),
  reject with reason, suspend (`merchants.suspend`), reactivate, and verified
  labels (`merchants.verify`).
- **Modération** — product moderation (status whitelist) + **customer
  complaints** queue (`complaints.manage` or `products.moderate` to resolve;
  every resolution audited) + categories/promotions.
- **Commandes** — order monitoring with per-stage statuses and courier
  assignment.
- **Livraisons** — delivery monitoring: all delivery requests by status
  (awaiting/assigned/picked up/in transit/failed/delivered/returned),
  provider, courier, attempts, failure reasons. Read-only supervision —
  transitions stay with the assigned courier/merchant (OTP).
- **Finance & COD** — reconciliation report (Phase 6) + merchant settlements
  with bank references; `cod.reconcile` only.
- **Couriers** — courier profiles/companies and linked accounts.
- **Administrateurs** — admin roster with role/permission editing,
  suspend/reactivate, removal (confirm), invitation creation + pending list
  with revoke, and the role×permission matrix. Tabs and actions are hidden
  without the matching permission (server still enforces).
- **Paramètres** — financial configuration (commission, COD model A/B,
  delivery fees, thresholds) + account status management
  (`accounts.manage`; suspensions kill sessions immediately).
- **Audit** — append-only log viewer with search (requires `audit.read`).

## Audit log (append-only)

Every privileged mutation calls `audit()` (actor, action, target,
previous → next). In Postgres, migration 0002 adds triggers that raise on
UPDATE/DELETE and revokes those rights from `anon`/`authenticated`; the local
adapter exposes no mutation path for audit rows. The live suite verifies the
presence of `admin.invite.create/accept/revoke`, `admin.permissions`,
`admin.status`, `admin.remove`, `report.resolve`, `merchant.approve`,
`settlement.settle` entries — and that an Analyst's overview payload contains
no audit rows at all.

## Demo admin accounts (seed, password `catch1234`)

- `boss@catch.ma` — Boss Admin
- `admin@catch.ma` — Super Admin
- `finance@catch-demo.ma` — Finance Admin
- `support@catch-demo.ma` — Support Admin
- `analyst@catch-demo.ma` — Analyst

Operations Admin, Merchant Verification Admin and Product Moderator have no
seeded login: a Boss creates them by invitation (Administrateurs tab) — the
live suite exercises exactly that path.

## Data model

Migration `0006_admin_governance.sql` (PGlite-validated on top of 0001–0005):
`Support Admin` role name; `auth_has_permission` aligned to replace-semantics;
`admin_invitations` table (email, role, permissions, `token_hash`, inviter,
status, expiry, accepted user) with RLS limited to `admins.invite`/`admins.roles`
holders; audit-log created-at index.

## Verified

- Unit: `adminGovernance.test.ts` (21 tests) — role catalogue, ranks,
  effective-permission semantics, manage/grant matrices, last-Boss helper.
- PGlite: migration chain 0001–0006 applies; 15 SQL permission assertions
  (each role's grants/denials, custom-replace parity, suspended = no perms,
  invitation constraints).
- Live suite (106 checks, 3 phases): overview payload scoping per role;
  invitation lifecycle incl. reuse/revoke/bogus tokens; escalation probes
  (Super→Boss edits, self-escalation, subset-grant violations, userStatus
  back-door, direct Boss creation by Super); suspend/session-kill/reactivate;
  removal incl. peer-Boss rules; functional gates (moderator, support
  complaints, merchant verification incl. label/suspend split, finance
  settlement + COD report); audit-trail completeness.
