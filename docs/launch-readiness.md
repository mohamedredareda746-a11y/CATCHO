# Catch — Launch-readiness report (controlled pilot)

Date: 2026-12-26 · Branch: `arena/ba73723c-catcho` · Scope: security review,
RLS, authentication, authorization, API validation, rate limiting, uploads,
payments, checkout concurrency, backups, logging/monitoring, performance,
accessibility, mobile, SEO, deployment verification, staging environment.

**Verdict: CONDITIONAL GO for a controlled, supervised pilot** (invited
merchants, COD only, small customer cohort) — **NO-GO for public self-serve
launch** until the legal items (§4) and production-data replacement (§5) are
done. Online payments and Catch Max billing remain deliberately unconfigured.

## 1. Passed tests (evidence)

| Area | Result | Evidence |
|---|---|---|
| Unit tests | **102/102** | `npm test` (Vitest, 11 files) |
| RLS (Postgres policies) | **28/28** | `npm run test:rls` — PGlite over migrations 0001–0008; tenant isolation, no self-promotion, audit append-only, campaign/promotion isolation, plan write admin-only, subscription guard |
| Live security suite | **77/77** | `p9test.py` phases A–C (20 + 38 + 19), run against the production build |
| Auth | ✅ | scrypt + timing-safe verify; generic 401s (no enumeration, dummy-verify timing); session revoke on logout; suspended accounts rejected; role self-assignment impossible; forged/tampered tokens rejected; cookie flags HttpOnly+SameSite=Lax+Secure verified |
| Authorization | ✅ | customer/merchant/anon probes on admin & merchant actions (403/404 as designed); cross-tenant order/promo isolation |
| API validation | ✅ | malformed JSON→400, unknown action→404, type confusion→4xx (checkout fixed), >1 MiB body→413, no stack traces in responses, generic 500 JSON + logged |
| Rate limiting | ✅ | login/register 10/10min/IP → 429 verified live; checkout 30/10min per user/guest; upload 60/h per merchant; GET-mutations blocked (405) |
| Upload security | ✅ | merchant-only; magic-byte sniffing (spoofed PNG→415); 5 MiB cap→413; traversal→404; served with correct MIME + nosniff; random filenames |
| Payments (COD) | ✅ | online payment honestly rejected (`ONLINE_PAYMENT_NOT_CONFIGURED`); COD product−discount+delivery=total verified in DB; settlement/reconciliation from Phases 6–8 suites |
| Checkout concurrency | ✅ | 8 parallel buyers on stock=3 → exactly 3 succeed, stock ends 0, never negative; idempotency replay deduplicated |
| Production seed guard | ✅ | ephemeral prod instance: demo logins FAIL, env bootstrap Boss works, seed contains 1 user |
| Backup / restore | ✅ | backup + checksum-verified restore round-trip; tampered backup rejected (exit 1) |
| Staging separation | ✅ | own data file, own uploads, `catchstg_` cookies, staging-only demo password works, dev password rejected |
| Security headers | ✅ | CSP, X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-Policy, HSTS (prod), X-Powered-By removed — verified on live responses |
| SEO | ✅ | title/description/OG/canonical present; robots.txt + sitemap.xml serve real URLs |
| Accessibility (scripted) | ✅ | lang attribute, viewport, all homepage imgs alt-ed, login/header inputs labelled, icon buttons aria-labelled (2 gaps found & fixed) |
| Mobile (scripted) | ✅ | viewport meta; responsive layouts from earlier phases; touch-target/screen-reader manual pass still required (§5) |
| Performance (local) | ✅ | `/` 47 ms / 164 KB, `/shop` 26 ms / 101 KB, health 4 ms on this host; production hosting numbers TBD |
| Deployment | ✅ | clean production build; `check-env` gate; health endpoint; structured JSON logs for every API call |

## 2. Failed tests found during the review — all fixed

1. **Demo seed password hardcoded & unconditional** — anyone could Boss-login
   to a production-seeded instance. → Env-based demo password; demo seeding
   hard-off in production; env bootstrap Boss (≥12 chars). Verified live.
2. **Unlimited OTP/pickup-code guesses** — 6-digit codes brute-forceable. →
   5 failures lock the code 15 min (429), every failure audited (`otp.failed`).
3. **Type-confused checkout → 500** (`name: 42`). → String coercion guard at
   checkout entry; clean 400. Plus a dispatch-level catch-all returning a
   generic JSON 500 (logged, no leakage) for anything else.
4. **No security headers / `X-Powered-By` on.** → Full header set + CSP (below).
5. **Upload MIME trusted from the client.** → Server-side magic-byte sniffing,
   mismatch rejected; per-merchant upload rate limit.
6. **Mutations reachable via GET** (CSRF-shaped risk). → POST-only enforcement
   with a read-only allowlist (405 otherwise); orders phone-lookup moved to POST.
7. **Subscription self-assignment (Supabase mode)**: merchants could update
   their own row to `comped` via direct table writes. → Migration `0008`
   trigger guard + explicit table GRANTs for post-0002 tables (also found:
   grants relied on Supabase default privileges). RLS harness extended 18→28.
8. **Missing canonical; unlabeled search inputs; unlabeled menu button.** → Fixed.
9. **Session/limiter state unbounded** (expired sessions & limiter keys grew
   forever). → Pruning/sweeps added. Guest/campaign cookies lacked `Secure`
   in production → added.

## 3. Residual risks (accepted for the pilot, tracked)

- **In-memory limiters/locks reset on restart** and are per-instance. Pilot =
  single instance, so acceptable; multi-instance deployment needs Redis/DB
  counters (and sticky sessions or a shared session store).
- **CSP uses `'unsafe-inline'`** for scripts/styles (Next.js requirement
  without nonce plumbing). External origins are still blocked; tighten with
  nonces post-pilot.
- **Guest order lookup by phone number** (`orders:mine`) is enumerable by
  design (guest tracking). IP rate-limited; replace with a lookup code before
  public launch. Never put real phone data in fixtures.
- **Local JSON adapter is single-node.** The serialized dispatcher makes
  checkout race-safe in-process; horizontal scaling requires Supabase.
- **No per-account login lockout** beyond per-IP limiting (shared NAT = shared
  budget; distributed guessing is slowed, not stopped). Add account-level
  throttling at the identity layer in Supabase mode.
- **No self-service password reset** (no email flow exists). Pilot accounts
  are admin-provisioned; build reset-by-email with the SMTP integration (§5).

## 4. Unresolved legal dependencies (Morocco — needs counsel, not engineering)

- **Personal data (Loi 09-08 / CNDP)**: declaration/notification for customer
  & merchant data processing; privacy policy page (informations collected,
  purposes, retention, rights of access/rectification/opposition, contacts);
  consent capture at registration/checkout; breach-notification procedure.
  **There is currently no privacy-policy or CGV page in the app.**
- **E-commerce & consumer law (Loi 09-03, Loi 31-08)**: CGV (general terms of
  sale) — seller identity, pricing/VAT display, delivery times/zones,
  withdrawal & returns terms (with legal exceptions, e.g. perishables),
  warranty (legal guarantee), complaint channel. Merchant return policies
  exist per-store but need a compliant platform baseline.
- **Business registration**: registre de commerce, identifiant fiscal, taxe
  professionnelle; choose structure (auto-entrepreneur vs SARL) — affects
  invoicing (facturation) duties for commissions and COD handling.
- **Sector rules per catalogue**: food hygiene (ONSSA) for grocery/terroir,
  cosmetics regulation for beauty, electronics warranty/after-sales duties.
  Merchant onboarding must collect the right licences per category.
- **Payments law**: COD requires no PSP licence; enabling online payment
  requires a PSP contract (e.g. CMI) and PCI scope stays with the PSP.
- **Content rights**: demo product photos (Unsplash hotlinks) and demo
  catalogue must be replaced with merchant-owned media before public launch.

## 5. Integrations that remain unconfigured

| Integration | State | Pilot impact |
|---|---|---|
| Online payments | **Off by design** (`cod_only`); honest rejection, never simulated | COD-only pilot (intended) |
| Catch Max billing | Architecture only; `billingEnabled=false` forced everywhere | No subscriptions charged (intended) |
| Email / SMTP | Not wired — no password-reset or transactional email | Accounts admin-provisioned; add before public launch |
| SMS notifications | Not wired (in-app notifications only) | Merchants rely on dashboard/app |
| Supabase production | Migrations 0001–0008 ready + RLS-proven locally; **not deployed**; `product-images` bucket not created | Pilot runs local adapter or deploy first |
| Error monitoring / uptime | Structured stdout logs only; no external monitoring/alerting | Wire log drain + alerts at deployment |
| CDN / WAF | None | Add at the hosting layer for public launch |
| Maps / geocoding | Text addresses only | Acceptable for Tangier pilot |
| Analytics provider | First-party events only (by design) | No third-party trackers |

## 6. Pre-pilot checklist (do in order)

1. ☐ Legal: CGV + privacy policy drafted & published; CNDP formalities filed;
   merchant onboarding collects RC/IF + category licences.
2. ☐ Data: production instance seeded via bootstrap Boss (no demo users);
   invite pilot merchants as real accounts (Admin → invitations); replace
   demo catalogue with real pilot merchant data — no demo seed in prod.
3. ☐ Ops: daily backup job + off-host copies; log drain + alert on 5xx/health;
   HTTPS in front (Secure cookies, HSTS); `check-env` green for production.
4. ☐ Manual QA: full keyboard/screen-reader pass on storefront + checkout +
   merchant mobile app flows; poor-network (3G) checkout test in Tangier.
5. ☐ Rehearse: one backup-restore drill and one rollback on staging.
6. ☐ Freeze: tag the pilot commit; only Boss-approved fixes during the pilot.

Until ≥1–3 are checked, the correct label for any deployment is
**staging/demonstration**, not production.

