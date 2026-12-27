# Catch — Operations runbook (pilot)

Deployment, environments, rollback, backups, incident response and routine
operations for the controlled pilot. Companion: `docs/launch-readiness.md`
(test evidence + open items), `docs/TESTING.md` (how each suite works).

## 1. Environments

| | Development | Staging | Production (pilot) |
|---|---|---|---|
| `APP_ENV` | `development` | `staging` | `production` |
| Env file | `.env.local` | `.env.staging` (git-ignored) | host secrets / `.env.production` |
| Port (this repo) | 3000 (`npm run dev`) | 3100 | 3000 (`npm run start`) |
| Data file | `data/db.json` | `data-staging/db.json` | `data/db.json` (local adapter) **or Supabase** |
| Uploads | `data/uploads` | `data-staging/uploads` | `data/uploads` or Supabase Storage |
| Cookie prefix | `catch` | `catchstg` | `catch` |
| Demo accounts | seeded, `catch1234` | seeded, staging-only password | **never seeded** |
| Bootstrap Boss | — | — | `CATCH_BOOTSTRAP_ADMIN_*` env (≥12 chars) |

Hard rules:
- **Credentials are environment-specific.** Every environment has its own
  `CATCH_DEMO_PASSWORD`; production defines none (demo seeding is hard-off
  when `APP_ENV=production`, verified by test). Rotate the bootstrap password
  after first login.
- **Never real customer data outside production.** Fixtures are demo-labelled
  fake data (06xxxxxxxx demo numbers, `@catch-demo.ma`).
- Staging and production must never share a data file, uploads dir, or cookie
  prefix. `npm run check-env` validates this (exit 1 on blockers).

Start commands:
```bash
# production (after npm run build)
APP_ENV=production CATCH_BOOTSTRAP_ADMIN_EMAIL=… CATCH_BOOTSTRAP_ADMIN_PASSWORD=… npm run start
# staging
set -a; . ./.env.staging; set +a; npm run start   # PORT from env file / -p 3100
```
Note: the app is a production build (`next start`, `NODE_ENV=production`) in
both cases — session cookies carry `Secure`, so browsers only persist them
over HTTPS. Local staging over plain HTTP still works for API tests (clients
that ignore `Secure`), but real staging needs HTTPS or a dev build.

## 2. Deployment procedure

1. `git pull` the exact commit; check `git log -1`.
2. `APP_ENV=<env> npm run check-env` — must exit 0.
3. Gates: `npm run typecheck && npm run lint && npm test && npm run test:rls && npm run build`.
4. **Backup before deploying** (§4).
5. `npm run build` with the target env's `NEXT_PUBLIC_*` baked (site URL).
6. Restart the process; verify: `GET /api?action=health` → `{"ok":true,"db":"ok"}`,
   homepage 200, boss login works, one smoke checkout on staging.
7. Watch logs (§6) for 15 minutes; confirm no `api_error` spike.

Supabase production path (target): create the project, apply
`supabase/migrations/0001…0008` in order, set `NEXT_PUBLIC_SUPABASE_URL`,
`NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, create the
`product-images` storage bucket. The same build then serves real data; the
local adapter code remains as the dev/staging fallback. Re-run
`npm run test:rls` (28 checks) against the migration chain before switching.

## 3. Rollback

- **App**: redeploy the previous commit (`git checkout <prev>` → `npm run build`
  → restart). Schema is additive-only so far; older code tolerates newer
  columns (local adapter) / additive migrations don't need downgrades.
- **Data**: stop the server, restore the pre-deploy backup (§4), restart.
- Decision rule: rollback if health fails, checkout breaks, or data corruption
  is suspected. A rollback is always preferable to a long hot-fix under load.

## 4. Backups

Local adapter (current pilot):
```bash
npm run backup            # writes backups/backup-<ts>/ (db.json + uploads + manifest with sha256)
npm run restore -- backups/backup-<ts> [--force]   # verifies checksums, then restores
```
- Schedule: daily automated + before every deploy. Keep ≥14 daily + ≥4 weekly.
  Store off-host (object storage / second machine) — a backup on the same
  disk does not protect against disk loss.
- Restore drill: quarterly, restore into a scratch dir, boot staging on it,
  verify logins/orders. (Round-trip + tamper detection verified in Phase 9.)

Supabase: enable PITR on the project; additionally nightly `pg_dump` to
off-host storage. Test restore into a scratch project monthly.

## 5. Incident response

1. **Detect**: health probe failures, `api_error` log spikes, 429 storms,
   merchant/customer reports. (No external monitoring is wired yet — §6.)
2. **Contain**: if checkout/payments are affected, rollback (§3) first, debug
   second. If accounts are compromised: suspend via Admin → Administrateurs
   (kills live sessions), rotate `CATCH_BOOTSTRAP_ADMIN_PASSWORD`, re-seed
   sessions by restarting (clears in-memory limiters — acceptable).
3. **Communicate**: status note to pilot merchants (WhatsApp/email template:
   what happened, whether orders/COD are affected, ETA). No customer PII in
   incident messages.
4. **Recover & verify**: health + smoke checkout + COD reconciliation check
   (Finance tab) before reopening.
5. **Review**: within 48h — timeline, root cause, audit-log excerpts
   (`auditLogs` is append-only in-app), follow-up actions in the backlog.

Severity guide: S1 = data loss / auth bypass / payment corruption → rollback
immediately, Boss-only comms. S2 = checkout or delivery flow down → rollback
if not fixed in 30 min. S3 = cosmetic/single-merchant issue → backlog.

## 6. Logging & monitoring

- Every API call emits one structured JSON line on stdout:
  `{ts, evt:"api", action, method, status, ms, role}` — no bodies, no emails,
  no tokens. Errors add `{evt:"api_error", action, error}`.
- Ship stdout to your log store (journald, Docker logs, platform log drain)
  and alert on: `status>=500` rate, `health` non-200, 429 spikes on `login`.
- In-app audit log (Admin → Audit) is the business-level trail: admin
  actions, plan/sponsored changes, OTP failures, settlements.
- Health probe: `GET /api?action=health` (cheap, checks the DB adapter).

Current limitations (documented, pilot-acceptable): limiters and OTP lockouts
are in-memory per process (restart clears them; run a single instance);
no external uptime/error monitoring wired yet.

## 7. Routine operations

- **Daily**: health check; Finance COD panel (outstanding per collector);
  new merchant applications review; failed-delivery review.
- **Weekly**: backup rotation check; dependency audit (`npm audit`);
  review `otp.failed` audits; low-stock/stockout merchants.
- **Monthly**: restore drill; rotate staging credentials; review admin
  roster & permissions (Boss); re-run full gates on the release branch.

## 8. Known pilot constraints

- COD only. Online payment buttons are deliberately absent — never simulate.
- Catch Max billing is architecture-only (`billingEnabled` cannot be enabled).
- Demo catalogue/accounts exist only in dev/staging seeds; production seed
  has no demo users. Replace demo catalogue data before any public traffic.
- Single-instance local adapter: the JSON file is the database. Move to
  Supabase before load grows or a second instance is needed.
