/**
 * Local RLS proof for Catch (no Supabase project needed).
 * Boots an ephemeral Postgres (PGlite/WASM), stubs Supabase's auth schema,
 * applies 0001+0002 migrations, seeds two tenants, then asserts — acting as
 * the `authenticated` role with JWT claims — that cross-tenant and
 * privilege-escalation attempts are blocked.
 *
 * Run: npm run test:rls   (exit code 0 = all assertions passed)
 */
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "fs";

const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
};

const db = new PGlite();
const sql = (p) => {
  let s = readFileSync(new URL(p, import.meta.url), "utf8");
  // PGlite base build has no pgcrypto extension; gen_random_uuid() is core in PG13+.
  // Supabase provides pgcrypto, so this adaptation is local-test only:
  s = s.replace(/create extension if not exists "pgcrypto";/i, "-- (pgcrypto skipped in local PGlite harness)");
  return s;
};

// --- Stub Supabase auth schema/roles (present natively on Supabase) ---
await db.exec(`
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb not null default '{}'::jsonb);
  create or replace function auth.uid() returns uuid language sql stable as $$
    select (coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb ->> 'sub')::uuid
  $$;
  create or replace function auth.role() returns text language sql stable as $$
    select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '')
  $$;
`);

await db.exec(sql("../migrations/0001_init.sql"));
await db.exec(sql("../migrations/0002_auth_rbac_policies.sql"));

// --- Seed two tenants + customer + admin ---
const [custA, custB, merchA, merchB, admin] = Array.from({ length: 5 }, () => crypto.randomUUID());
await db.exec(`
  insert into auth.users (id, email, raw_user_meta_data) values
    ('${custA}', 'a@catch.ma', '{"full_name":"Client A","phone":"0611111111"}'),
    ('${custB}', 'b@catch.ma', '{"full_name":"Client B"}'),
    ('${merchA}', 'ma@catch.ma', '{"full_name":"Marchand A"}'),
    ('${merchB}', 'mb@catch.ma', '{"full_name":"Marchand B"}'),
    ('${admin}', 'admin@catch.ma', '{"full_name":"Boss"}');
  update public.profiles set account_role = 'merchant' where id in ('${merchA}', '${merchB}');
  update public.profiles set account_role = 'admin', admin_role = 'Super Admin' where id = '${admin}';

  insert into public.merchants (id, owner_user_id, business_name, seller_type, status, verification_status) values
    ('11111111-1111-1111-1111-111111111111', '${merchA}', 'Boutique A (démo)', 'physical_store', 'active', 'verified'),
    ('22222222-2222-2222-2222-222222222222', '${merchB}', 'Boutique B (démo)', 'physical_store', 'active', 'verified'),
    ('33333333-3333-3333-3333-333333333333', '${merchB}', 'Boutique Secrète B (démo)', 'online_brand', 'pending_application', 'pending');
  insert into public.stores (id, merchant_id, slug, name, qr_code) values
    ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'boutique-a', 'Boutique A', 'QR-A'),
    ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '22222222-2222-2222-2222-222222222222', 'boutique-b', 'Boutique B', 'QR-B');
  insert into public.products (id, store_id, merchant_id, name, status) values
    ('10000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'Produit A', 'active'),
    ('10000000-0000-0000-0000-000000000002', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '22222222-2222-2222-2222-222222222222', 'Produit B', 'active');
  insert into public.product_variants (id, product_id, name, sku, price_cents) values
    ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Std', 'A-1', 10000),
    ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000002', 'Std', 'B-1', 20000);
  insert into public.inventory (variant_id, stock) values
    ('20000000-0000-0000-0000-000000000001', 9), ('20000000-0000-0000-0000-000000000002', 4);
  insert into public.orders (id, code, customer_user_id, merchant_id, store_id, subtotal_cents, delivery_fee_cents, total_cents, payment_method) values
    ('30000000-0000-0000-0000-00000000000a', 'CATCH-A', '${custA}', '11111111-1111-1111-1111-111111111111', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 10000, 2000, 12000, 'cod'),
    ('30000000-0000-0000-0000-00000000000b', 'CATCH-B', '${custB}', '22222222-2222-2222-2222-222222222222', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 20000, 2000, 22000, 'cod');
  insert into public.order_items (order_id, product_id, product_name, sku, unit_price_cents, qty) values
    ('30000000-0000-0000-0000-00000000000a', '10000000-0000-0000-0000-000000000001', 'Produit A', 'A-1', 10000, 1);
  insert into public.order_addresses (order_id, customer_name, phone, city, address) values
    ('30000000-0000-0000-0000-00000000000a', 'Client A', '0611111111', 'Tanger', 'Adresse privée A');
  insert into public.admin_audit_logs (actor_id, actor_name, action, target) values
    ('${admin}', 'Boss', 'test.seed', 'demo');
`);

async function as(userId, role = "authenticated") {
  await db.exec("reset role");
  await db.exec(`set role ${role}`);
  await db.exec(`select set_config('request.jwt.claims', '{"sub":"${userId}","role":"${role}"}', false)`);
}
async function asOwner() {
  await db.exec("reset role");
  await db.exec(`select set_config('request.jwt.claims', '{}', false)`);
}
const q = async (sqlText) => (await db.query(sqlText)).rows;
const throws = async (sqlText) => { try { await db.query(sqlText); return false; } catch { return true; } };

// 1. Customers see ONLY their own orders/addresses
await as(custA);
let rows = await q("select code from public.orders order by code");
check("customer A sees only own order", rows.length === 1 && rows[0].code === "CATCH-A", JSON.stringify(rows.map((r) => r.code)));
rows = await q("select address from public.order_addresses");
check("customer A sees only own address", rows.length === 1 && rows[0].address.includes("privée A"));
// 2. Customers see only their own profile
rows = await q("select count(*)::int as n from public.profiles");
check("customer A sees only own profile", rows[0].n === 1, `n=${rows[0].n}`);
// 3. Customer cannot escalate own role
check("customer cannot self-promote to admin", await throws(`update public.profiles set account_role='admin' where id='${custA}'`));
// 4. Customer cannot tamper order financials (RLS: 0 rows)
const upd = await db.query("update public.orders set total_cents = 1 where code = 'CATCH-A'");
check("customer cannot update order totals", upd.affectedRows === 0);
// 5. Review for someone else's order blocked by RLS check
check("customer cannot review another customer's order", await throws(
  `insert into public.reviews (product_id, order_id, user_id, rating) values ('10000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-00000000000a','${custB}',5)`));

// 6. Merchant B cannot see merchant A's inventory / non-public merchant record / orders
await as(merchB);
rows = await q("select count(*)::int as n from public.inventory where variant_id = '20000000-0000-0000-0000-000000000001'");
check("merchant B cannot see merchant A inventory", rows[0].n === 0);
rows = await q("select count(*)::int as n from public.orders where merchant_id = '11111111-1111-1111-1111-111111111111'");
check("merchant B cannot see merchant A orders", rows[0].n === 0);
rows = await q("select count(*)::int as n from public.merchants where id = '33333333-3333-3333-3333-333333333333'");
check("merchant B pending store visible only to owner (self=1)", rows[0].n === 1);
await as(merchA);
rows = await q("select count(*)::int as n from public.merchants where id = '33333333-3333-3333-3333-333333333333'");
check("merchant A cannot see merchant B pending (private) record", rows[0].n === 0);
rows = await q("select count(*)::int as n from public.inventory");
check("merchant A sees own inventory", rows[0].n === 1, `n=${rows[0].n}`);
// 7. Merchant cannot edit another merchant's product (0 rows via RLS)
const upd2 = await db.query("update public.products set name = 'HACK' where id = '10000000-0000-0000-0000-000000000002'");
check("merchant A cannot rename merchant B product", upd2.affectedRows === 0);
// 8. Merchant cannot forge order financials (trigger)
check("merchant cannot forge order total_cents", await throws("update public.orders set total_cents = 1 where code = 'CATCH-A'"));

// 9. Admin: can read audit log; cannot delete it (append-only trigger); cannot be inserted by authenticated users
await as(admin);
rows = await q("select count(*)::int as n from public.admin_audit_logs");
check("super admin can read audit log", rows[0].n >= 1);
check("audit log delete blocked even for admin", await throws("delete from public.admin_audit_logs where action = 'test.seed'"));
check("authenticated cannot forge audit entries", await throws(
  `insert into public.admin_audit_logs (actor_id, actor_name, action, target) values ('${admin}','Boss','fake','x')`));

// 10. Anon: no orders access at all (permission denied or zero rows)
await asOwner();
await db.exec("reset role");
await db.exec("set role anon");
await db.exec(`select set_config('request.jwt.claims', '{}', false)`);
let anonBlocked = false;
try { rows = await q("select count(*)::int as n from public.orders"); anonBlocked = rows[0].n === 0; } catch { anonBlocked = true; }
check("anon cannot read orders", anonBlocked);
await asOwner();

// 11. New-user trigger forces customer role even if metadata begs otherwise
await db.exec(`insert into auth.users (id, email, raw_user_meta_data) values ('${crypto.randomUUID()}', 'sneaky@catch.ma', '{"account_role":"admin","admin_role":"Super Admin"}')`);
rows = await q("select account_role from public.profiles where email = 'sneaky@catch.ma'");
check("public signup can never self-create an admin profile", rows.length === 1 && rows[0].account_role === "customer", JSON.stringify(rows));

// 12. Phase 8 growth schema + policies (migrations 0003-0008 applied on top)
for (const f of ["0003_merchant_operations.sql", "0004_parent_orders_returns.sql", "0005_fulfilment_payments.sql", "0006_admin_governance.sql", "0007_growth.sql", "0008_subscription_guard.sql", "0009_catalog_enhancement.sql"]) {
  await db.exec(sql("../migrations/" + f));
}
const merchAId = "11111111-1111-1111-1111-111111111111";
const merchBId = "22222222-2222-2222-2222-222222222222";
// 12a. Campaigns: owner manages own; other tenant invisible/blocked
await as(merchA);
rows = await q(`insert into public.qr_campaigns (merchant_id, name, code) values ('${merchAId}', 'Flyer', 'FLYER-A') returning code`);
check("merchant A creates own campaign", rows.length === 1 && rows[0].code === "FLYER-A");
await as(merchB);
rows = await q("select count(*)::int as n from public.qr_campaigns");
check("merchant B cannot see merchant A campaigns", rows[0].n === 0);
check("merchant B cannot create campaign for A", await throws(
  `insert into public.qr_campaigns (merchant_id, name, code) values ('${merchAId}', 'Hack', 'HACK-B')`));
// 12b. Promotions: owner manages own; other tenant cannot update
await as(merchA);
await q(`insert into public.merchant_promotions (merchant_id, name, kind, value, ends_at) values ('${merchAId}', 'Soldes', 'percent', 10, now() + interval '7 days')`);
await as(merchB);
const updPromo = await db.query(`update public.merchant_promotions set active = false where merchant_id = '${merchAId}'`);
check("merchant B cannot update merchant A promotion", updPromo.affectedRows === 0);
// 12c. Plans: readable/writable by admins only
await as(custA);
rows = await q("select count(*)::int as n from public.subscription_plans");
check("customer cannot read subscription plans", rows[0].n === 0);
await as(merchA);
check("merchant cannot create subscription plans", await throws(
  `insert into public.subscription_plans (name, slug, price_cents_monthly) values ('Self Max', 'self-max', 0)`));
await as(admin);
rows = await q(`insert into public.subscription_plans (name, slug, price_cents_monthly, entitlements) values ('Catch Max', 'catch-max', 14900, array['sponsored.eligible']) returning billing_enabled, id`);
check("admin creates plan, billing disabled by default", rows.length === 1 && rows[0].billing_enabled === false);
const planId = rows[0].id;
// 12d. Subscription self-assignment guard (0008): merchant blocked, admin allowed, normal edits unaffected
await as(merchA);
check("merchant cannot self-assign Catch Max (comped)", await throws(
  `update public.merchants set subscription_plan_id = '${planId}', subscription_status = 'comped' where id = '${merchAId}'`));
const updName = await db.query(`update public.merchants set business_name = 'Boutique A Renommée' where id = '${merchAId}'`);
check("merchant can still edit own store name", updName.affectedRows === 1);
await as(admin);
const updPlan = await db.query(`update public.merchants set subscription_plan_id = '${planId}', subscription_status = 'comped' where id = '${merchAId}'`);
check("admin assigns plan to merchant", updPlan.affectedRows === 1);
await asOwner();

// 13. Catalogue enhancement (0009): categories, legal pages, review v2, product SEO/variant axes
const catParent = "40000000-0000-0000-0000-000000000001";
const catChild = "40000000-0000-0000-0000-000000000002";
const catHidden = "40000000-0000-0000-0000-000000000003";
await db.exec(`
  insert into public.categories (id, slug, name_fr, parent_id, active) values
    ('${catParent}', 'electronique', 'Électronique', null, true),
    ('${catChild}', 'electronique-audio', 'Audio', '${catParent}', true),
    ('${catHidden}', 'archivee', 'Archivée', null, false);
  insert into public.legal_pages (slug, title_fr, body_fr, status, review_status, validation_notes) values
    ('confidentialite', 'Confidentialité', 'Texte FR', 'published', 'pending', 'SECRET admin only'),
    ('brouillon', 'Brouillon', 'Texte FR', 'draft', 'pending', null);
  update public.orders set status = 'delivered' where code = 'CATCH-A';
`);
// 13a. Anon reads only active categories
await db.exec("reset role"); await db.exec("set role anon");
await db.exec(`select set_config('request.jwt.claims', '{}', false)`);
rows = await q("select count(*)::int as n from public.categories");
check("anon sees only active categories", rows[0].n === 2, `n=${rows[0].n}`);
// 13b. Anon reads only published legal pages; validation_notes never granted
rows = await q("select slug from public.legal_pages");
check("anon sees only published legal page", rows.length === 1 && rows[0].slug === "confidentialite", JSON.stringify(rows.map((r) => r.slug)));
check("validation_notes column denied to anon", await throws("select validation_notes from public.legal_pages"));
// 13c. Customer cannot write legal pages; admin (settings.edit) can
await as(custA);
check("customer cannot create legal page", await throws(
  `insert into public.legal_pages (slug, title_fr, body_fr) values ('hack', 'Hack', 'x')`));
await as(admin);
rows = await q(`insert into public.legal_pages (slug, title_fr, body_fr, review_status) values ('paiement', 'Paiement', 'COD…', 'pending') returning slug`);
check("admin creates legal page (pending review)", rows.length === 1 && rows[0].slug === "paiement");
// 13d. Product slug unique + draft status + variant color check
await as(merchA);
rows = await q(`insert into public.products (store_id, merchant_id, name, status, slug)
  values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '${merchAId}', 'Produit Brouillon', 'draft', 'bonjour-slug') returning slug`);
check("merchant creates draft product with slug", rows.length === 1 && rows[0].slug === "bonjour-slug");
check("duplicate product slug rejected", await throws(
  `insert into public.products (store_id, merchant_id, name, status, slug)
   values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '${merchAId}', 'Copie', 'draft', 'bonjour-slug')`));
check("invalid variant color_hex rejected", await throws(
  `insert into public.product_variants (product_id, name, sku, price_cents, color_hex)
   values ('10000000-0000-0000-0000-000000000001', 'Rouge', 'A-RED', 10000, 'rouge')`));
rows = await q(`insert into public.product_variants (product_id, name, sku, price_cents, color_name, color_hex, size)
  values ('10000000-0000-0000-0000-000000000001', 'Rouge / M', 'A-RED-M', 11000, 'Rouge', '#C0392B', 'M') returning sku`);
check("merchant adds structured variant (color/size)", rows.length === 1 && rows[0].sku === "A-RED-M");
// 13e. Review flow: customer posts verified review; merchant may respond but never edit/hide; moderator hides
await as(custA);
rows = await q(`insert into public.reviews (product_id, order_id, user_id, rating, comment, verified_purchase, variant_name)
  values ('10000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-00000000000a', '${custA}', 5, 'Excellent', true, 'Std') returning id`);
check("customer posts review on delivered order", rows.length === 1);
const reviewId = rows[0].id;
await as(merchA);
const resp = await db.query(`update public.reviews set merchant_response_body = 'Merci !', merchant_response_at = now() where id = '${reviewId}'`);
check("merchant can respond to review of own product", resp.affectedRows === 1);
check("merchant cannot secretly edit review comment", await throws(`update public.reviews set comment = 'HACK' where id = '${reviewId}'`));
check("merchant cannot hide own product review", await throws(`update public.reviews set status = 'hidden' where id = '${reviewId}'`));
check("merchant cannot forge verified flag", await throws(`update public.reviews set verified_purchase = false where id = '${reviewId}'`));
await as(admin);
const hid = await db.query(`update public.reviews set status = 'hidden', moderation_note = 'test modération' where id = '${reviewId}'`);
check("moderator hides review with note", hid.affectedRows === 1);
await db.exec("reset role"); await db.exec("set role anon");
await db.exec(`select set_config('request.jwt.claims', '{}', false)`);
rows = await q("select count(*)::int as n from public.reviews where id = '" + reviewId + "'");
check("anon cannot read hidden review", rows[0].n === 0);
// 13f. Report target 'review' accepted
await as(custA);
await db.query(`insert into public.reports (target_type, target_id, reason, reporter_id)
  values ('review', '${reviewId}', 'test', '${custA}')`);
await asOwner();
rows = await q("select count(*)::int as n from public.reports where target_type = 'review'");
check("report with target_type=review accepted", rows[0].n === 1);
// (no RETURNING above: reports SELECT is moderator-only, so RETURNING would fail RLS visibility)
await asOwner();

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} RLS checks passed`);
process.exit(failed.length ? 1 : 0);
