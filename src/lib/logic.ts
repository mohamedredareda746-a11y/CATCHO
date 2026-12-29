import type { Product, Merchant } from "./types";
import { isLang, type Lang } from "./i18n";

export const mad = (cents: number) => (cents / 100).toLocaleString("fr-MA", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " MAD";
export const madShort = (cents: number) => (cents / 100).toLocaleString("fr-MA", { minimumFractionDigits: 0, maximumFractionDigits: 2 }) + " DH";
export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
export const slugify = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") || "item";
export const validMoroccanPhone = (p: string) => /^(\+212|0)(6|7)[0-9]{8}$/.test(p.replace(/\s/g, ""));
export const deliveryOtp = () => String(Math.floor(100000 + Math.random() * 900000));

export function productStock(p: Product): number {
  if (!p.variants?.length) return 0;
  return p.variants.reduce((s, v) => s + v.stock, 0);
}
export function variantPrice(p: Product, variantId?: string): number {
  const v = p.variants?.find((x) => x.id === variantId);
  return p.priceCents + (v?.priceDeltaCents ?? 0);
}
/** Configurable ranking (Stage 7). Merchants CANNOT buy organic rank; sponsored slots are labelled separately. */
export interface RankWeights { stock: number; sales: number; views: number; rating: number; freshness: number; verified: number; topSeller: number; fulfilment: number; cancellation: number; }
/** Defaults reproduce the historical ranking exactly; admins may retune via settings (rankW_* keys). Sponsored status NEVER enters this score. */
export const DEFAULT_RANK_WEIGHTS: RankWeights = { stock: 1, sales: 0.8, views: 0.02, rating: 6, freshness: 0.5, verified: 12, topSeller: 8, fulfilment: 12, cancellation: 20 };
export function parseRankWeights(settings?: Record<string, string> | null): RankWeights {
  const w: RankWeights = { ...DEFAULT_RANK_WEIGHTS };
  if (!settings) return w;
  const num = (k: string, cur: number) => { const v = parseFloat(settings[k] || ""); return isFinite(v) && v >= 0 ? v : cur; };
  w.stock = num("rankW_stock", w.stock); w.sales = num("rankW_sales", w.sales); w.views = num("rankW_views", w.views);
  w.rating = num("rankW_rating", w.rating); w.freshness = num("rankW_freshness", w.freshness); w.verified = num("rankW_verified", w.verified);
  w.topSeller = num("rankW_topSeller", w.topSeller); w.fulfilment = num("rankW_fulfilment", w.fulfilment); w.cancellation = num("rankW_cancellation", w.cancellation);
  return w;
}
export function rankScore(p: Product, merchant?: Merchant, merchantStats?: { completed: number; cancelled: number; total: number }, w: RankWeights = DEFAULT_RANK_WEIGHTS): number {
  let s = 0;
  const stock = productStock(p);
  if (stock > 10) s += 20 * w.stock; else if (stock > 0) s += 10 * w.stock;
  s += Math.min(p.salesCount, 100) * w.sales;
  s += Math.min(p.views, 1000) * w.views;
  if (p.ratingCount > 0) s += (p.ratingSum / p.ratingCount) * w.rating;
  const ageDays = (Date.now() - new Date(p.createdAt).getTime()) / 86400000;
  s += Math.max(0, 15 - ageDays * w.freshness); // freshness
  if (merchant?.verificationStatus === "verified") s += w.verified;
  if (merchant?.labels?.includes("top_seller")) s += w.topSeller;
  if (merchantStats && merchantStats.total > 0) {
    const fulfil = merchantStats.completed / Math.max(1, merchantStats.total);
    s += fulfil * w.fulfilment;
    s -= (merchantStats.cancelled / Math.max(1, merchantStats.total)) * w.cancellation;
  }
  return Math.round(s * 100) / 100;
}
/* ================= Real signals (AUD-02) =================
 * Popularity signals shown to shoppers (units sold, product views, ratings)
 * are ALWAYS computed at read time from real events: non-cancelled orders,
 * recorded product-view events and published reviews. Seeded or legacy
 * counters stored on a product row are never trusted for display, so a demo
 * database (or an old database that still holds the old fake numbers) cannot
 * show invented "best seller" status or ratings.
 */
export interface SignalOrderItem { productId: string; qty: number }
export interface SignalSources {
  orders: { status: string; items: SignalOrderItem[] }[];
  analytics?: { type: string; productId?: string }[];
  reviews?: { productId: string; rating: number; status?: string }[];
}
/** Orders that never count as a sale (refused or cancelled). */
export const DEAD_ORDER_STATUSES = ["cancelled", "rejected"];
/** Units sold per product, from real non-cancelled orders only. */
export function unitsSoldByProduct(orders: SignalSources["orders"] | undefined | null): Map<string, number> {
  const out = new Map<string, number>();
  for (const o of orders || []) {
    if (!o || DEAD_ORDER_STATUSES.includes(o.status)) continue;
    for (const i of o.items || []) {
      if (!i?.productId) continue;
      out.set(i.productId, (out.get(i.productId) || 0) + (Number(i.qty) || 0));
    }
  }
  return out;
}
/** Product views counted from recorded product-view events only. */
export function viewsByProduct(events: SignalSources["analytics"] | undefined | null): Map<string, number> {
  const out = new Map<string, number>();
  for (const e of events || []) {
    if (!e || e.type !== "product_view" || !e.productId) continue;
    out.set(e.productId, (out.get(e.productId) || 0) + 1);
  }
  return out;
}
/** Aggregate rating per product, from PUBLISHED (visible) reviews only. */
export function ratingsByProduct(reviews: SignalSources["reviews"] | undefined | null): Map<string, { sum: number; count: number }> {
  const out = new Map<string, { sum: number; count: number }>();
  for (const r of reviews || []) {
    if (!r?.productId || (r.status || "visible") !== "visible") continue;
    const cur = out.get(r.productId) || { sum: 0, count: 0 };
    cur.sum += Number(r.rating) || 0; cur.count += 1;
    out.set(r.productId, cur);
  }
  return out;
}
export interface ProductSignals { salesCount: number; views: number; ratingSum: number; ratingCount: number }
/** Copies of the products whose sales/views/rating fields hold the REAL values. */
export function applyRealSignals<T extends { id: string } & ProductSignals>(products: T[], src: SignalSources): T[] {
  const sales = unitsSoldByProduct(src.orders);
  const views = viewsByProduct(src.analytics);
  const ratings = ratingsByProduct(src.reviews);
  return products.map((p) => {
    const r = ratings.get(p.id);
    return { ...p, salesCount: sales.get(p.id) || 0, views: views.get(p.id) || 0, ratingSum: r?.sum || 0, ratingCount: r?.count || 0 };
  });
}
/** Products with at least one real sale, best sellers first (deterministic ties: name, then id). */
export function bestSellerList<T extends { id: string; name: string } & ProductSignals>(products: T[]): T[] {
  return products
    .filter((p) => p.salesCount > 0)
    .sort((a, b) => b.salesCount - a.salesCount || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}
/** Catch Max entitlements catalogue (configurable architecture — billing stays disabled until rules exist). */
export const ENTITLEMENT_CATALOG = [
  { key: "promotions.unlimited", labelFr: "Promotions illimitées (sinon 1 promotion active)" },
  { key: "analytics.advanced", labelFr: "Analytics avancées (performance stock : rotation, jours de stock, ruptures)" },
  { key: "sponsored.eligible", labelFr: "Éligible aux placements sponsorisés (sélection admin, toujours étiquetés)" },
  { key: "commission.reduced", labelFr: "Commission réduite du plan" },
] as const;
export type PlanLike = { id: string; entitlements?: string[]; active?: boolean; commissionPercentOverride?: number | null };
export function planById(plans: PlanLike[] | undefined | null, planId?: string): PlanLike | undefined { return (plans || []).find((x) => x.id === planId); }
export function merchantEntitlements(merchant: { subscriptionPlanId?: string; subscriptionStatus?: string } | undefined | null, plans: PlanLike[] | undefined | null): string[] {
  if (!merchant?.subscriptionPlanId) return [];
  const plan = planById(plans as any, merchant.subscriptionPlanId);
  if (!plan || plan.active === false) return [];
  if (!["trial", "active", "comped"].includes(merchant.subscriptionStatus || "")) return [];
  return [...(plan.entitlements || [])];
}
export function hasEntitlement(merchant: any, plans: any, key: string): boolean { return merchantEntitlements(merchant, plans).includes(key); }
/** Plan commission override (Catch Max) replaces the platform default when the plan grants it. */
export function effectiveCommissionPercent(merchant: any, plans: any, settingsDefault: number): number {
  const plan = merchant?.subscriptionPlanId ? planById(plans, merchant.subscriptionPlanId) : undefined;
  if (plan && plan.active !== false && ["trial", "active", "comped"].includes(merchant.subscriptionStatus || "") && hasEntitlement(merchant, plans, "commission.reduced") && typeof plan.commissionPercentOverride === "number" && isFinite(plan.commissionPercentOverride)) {
    return Math.min(90, Math.max(0, plan.commissionPercentOverride));
  }
  return settingsDefault;
}
/** Merchant-funded promotion discount in cents, computed SERVER-side only. Scoped subtotal = goods the promo applies to. */
export function promoDiscountCents(kind: "percent" | "fixed", value: number, scopedSubtotalCents: number): number {
  if (scopedSubtotalCents <= 0) return 0;
  if (kind === "percent") return Math.min(scopedSubtotalCents, Math.round(scopedSubtotalCents * Math.min(90, Math.max(0, value)) / 100));
  return Math.min(scopedSubtotalCents, Math.max(0, Math.floor(value)));
}
/** Unique campaign code from a name: uppercase slug, suffixed on collision. */
export function campaignCodeFromName(name: string, existing: string[]): string {
  const base = (name || "campagne").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[^A-Z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 24) || "CAMPAGNE";
  let code = base; let i = 2;
  while (existing.includes(code)) { code = base + "-" + i; i++; }
  return code;
}
export function orderCode() { return "CATCH-" + new Date().getFullYear().toString().slice(2) + "-" + Math.floor(100000 + Math.random() * 900000); }

export const ADMIN_PERMISSIONS = [
  "merchants.review", "merchants.verify", "merchants.suspend", "products.moderate", "products.pricing",
  "orders.manage", "orders.refund", "cod.reconcile", "couriers.manage", "finance.settings",
  "admins.invite", "admins.roles", "admins.suspend", "audit.read", "settings.edit", "analytics.read", "accounts.manage",
  "complaints.manage",
] as const;

export const ADMIN_ROLE_PERMS: Record<string, string[]> = {
  "Boss Admin": [...ADMIN_PERMISSIONS],
  "Super Admin": [...ADMIN_PERMISSIONS],
  "Operations Admin": ["orders.manage", "couriers.manage", "analytics.read", "audit.read"],
  "Merchant Verification Admin": ["merchants.review", "merchants.verify", "merchants.suspend"],
  "Finance Admin": ["cod.reconcile", "orders.refund", "finance.settings", "analytics.read"],
  "Support Admin": ["orders.manage", "complaints.manage", "audit.read"],
  "Product Moderator": ["products.moderate"],
  "Analyst": ["analytics.read"],
};
/** Governance ranks: strictly higher rank may manage lower-ranked admins. Boss > Super > all specialist roles. */
export const ADMIN_RANK: Record<string, number> = {
  "Boss Admin": 100, "Super Admin": 90, "Operations Admin": 50, "Merchant Verification Admin": 50,
  "Finance Admin": 50, "Support Admin": 50, "Product Moderator": 50, "Analyst": 50,
};
export function adminRank(adminRole?: string): number { return ADMIN_RANK[adminRole || ""] ?? 0; }
/** Effective permissions: a non-empty custom list REPLACES the role defaults (single source of truth, mirrored in SQL). */
export function adminEffectivePerms(user: { role?: string; adminRole?: string; permissions?: string[] } | null | undefined): string[] {
  if (!user || user.role !== "admin") return [];
  if (user.permissions?.length) return [...user.permissions];
  return [...(ADMIN_ROLE_PERMS[user.adminRole ?? ""] ?? [])];
}
/**
 * Governance: who may manage (edit perms/role, suspend, remove) a target admin.
 * - Actor must outrank the target (Boss(100) > Super(90) > specialists(50)).
 * - Peer Boss→Boss management is allowed only while more than one Boss exists.
 * - Self-management is never allowed (checked by callers via target.id !== actor.id).
 */
export function canManageAdmin(actor: { role?: string; adminRole?: string } | null | undefined, targetAdminRole: string | undefined, bossCount = 1): boolean {
  if (!actor || actor.role !== "admin") return false;
  const ar = adminRank(actor.adminRole), tr = adminRank(targetAdminRole);
  if (ar > tr) return true;
  return actor.adminRole === "Boss Admin" && targetAdminRole === "Boss Admin" && bossCount > 1;
}
/**
 * Governance: who may GRANT a role (invite / create / promote).
 * Boss and Super roles can only be granted by a Boss; any other role only if
 * every permission of that role is already held by the actor (no amplification).
 */
export function canGrantAdminRole(actor: { role?: string; adminRole?: string; permissions?: string[] } | null | undefined, role: string): boolean {
  if (!actor || actor.role !== "admin") return false;
  if (!ADMIN_ROLE_PERMS[role]) return false;
  if (role === "Boss Admin" || role === "Super Admin") return actor.adminRole === "Boss Admin";
  const mine = new Set(adminEffectivePerms(actor));
  return ADMIN_ROLE_PERMS[role].every((perm) => mine.has(perm));
}
/** Governance: custom permission grants must be known permissions the actor already holds. */
export function canGrantPermissions(actor: { role?: string; adminRole?: string; permissions?: string[] } | null | undefined, perms: string[]): boolean {
  if (!actor || actor.role !== "admin") return false;
  if (!perms.every((x) => (ADMIN_PERMISSIONS as readonly string[]).includes(x))) return false;
  const mine = new Set(adminEffectivePerms(actor));
  return perms.every((x) => mine.has(x));
}
/** True when the target is the platform's only ACTIVE Boss Admin (lockout protection). */
export function isLastActiveBoss(users: { role?: string; adminRole?: string; status?: string }[], targetId: string): boolean {
  const t = users.find((x: any) => x.id === targetId);
  // Only an ACTIVE Boss can be "the last active Boss": removing/demoting a
  // suspended Boss while another Boss is active cannot lock the platform.
  if (!t || t.adminRole !== "Boss Admin" || t.status !== "active") return false;
  return users.filter((x) => x.role === "admin" && x.adminRole === "Boss Admin" && x.status === "active").length <= 1;
}
export const MERCHANT_PERMISSIONS = ["products.manage", "inventory.manage", "orders.manage", "store.edit", "communications.manage", "analytics.view", "team.manage"] as const;
export type MerchantPerm = (typeof MERCHANT_PERMISSIONS)[number];
export const MERCHANT_MANAGER_PERMS: MerchantPerm[] = ["products.manage", "inventory.manage", "orders.manage", "communications.manage", "analytics.view"];
/** Effective merchant-team permissions. Owner = all; manager = role base + custom grants; staff = custom grants only. */
export function merchantPermsFor(user: { merchantRole?: string; merchantPermissions?: string[] } | null | undefined, isOwner: boolean): string[] {
  if (!user) return [];
  if (isOwner) return [...MERCHANT_PERMISSIONS];
  const custom = (user.merchantPermissions || []).filter((x) => (MERCHANT_PERMISSIONS as readonly string[]).includes(x));
  if (user.merchantRole === "manager") return [...new Set<MerchantPerm>([...MERCHANT_MANAGER_PERMS, ...(custom as MerchantPerm[])])];
  if (user.merchantRole === "owner") return [...MERCHANT_PERMISSIONS];
  return custom;
}
export function findDuplicateSku(products: { id: string; merchantId: string; variants: { sku: string }[] }[], merchantId: string, sku: string, excludeProductId?: string): boolean {
  const s = sku.trim().toLowerCase(); if (!s) return false;
  return products.some((pr) => pr.merchantId === merchantId && pr.id !== excludeProductId && pr.variants.some((v) => v.sku.trim().toLowerCase() === s));
}
export interface MerchantSalesSummary { revenueCents: number; grossCents: number; ordersCount: number; cancelledCount: number; unitsSold: number; avgOrderCents: number; byDay: { date: string; revenueCents: number; count: number }[]; topProducts: { productId: string; name: string; units: number; revenueCents: number }[]; }
export function summarizeMerchantSales(orders: { merchantId: string; status: string; subtotalCents: number; createdAt: string; items: { productId: string; name: string; qty: number; unitPriceCents: number }[] }[], merchantId: string, days = 30, now: Date = new Date()): MerchantSalesSummary {
  const dead = ["cancelled", "rejected"];
  const mine = orders.filter((o) => o.merchantId === merchantId);
  const live = mine.filter((o) => !dead.includes(o.status));
  const delivered = mine.filter((o) => o.status === "delivered");
  const revenueCents = delivered.reduce((s, o) => s + o.subtotalCents, 0);
  const grossCents = live.reduce((s, o) => s + o.subtotalCents, 0);
  const unitsSold = live.reduce((s, o) => s + o.items.reduce((a, i) => a + i.qty, 0), 0);
  const byDay: MerchantSalesSummary["byDay"] = [];
  for (let d = days - 1; d >= 0; d--) {
    const day = new Date(now.getTime() - d * 86400000); const key = day.toISOString().slice(0, 10);
    const dayOrders = live.filter((o) => o.createdAt.slice(0, 10) === key);
    byDay.push({ date: key, revenueCents: dayOrders.reduce((s, o) => s + o.subtotalCents, 0), count: dayOrders.length });
  }
  const prod = new Map<string, { productId: string; name: string; units: number; revenueCents: number }>();
  for (const o of live) for (const i of o.items) { const cur = prod.get(i.productId) || { productId: i.productId, name: i.name, units: 0, revenueCents: 0 }; cur.units += i.qty; cur.revenueCents += i.qty * i.unitPriceCents; prod.set(i.productId, cur); }
  return { revenueCents, grossCents, ordersCount: live.length, cancelledCount: mine.length - live.length, unitsSold, avgOrderCents: live.length ? Math.round(grossCents / live.length) : 0, byDay, topProducts: [...prod.values()].sort((a, b) => b.revenueCents - a.revenueCents).slice(0, 8) };
}
const ORDER_FLOW = ["placed", "confirmed", "preparing", "ready_for_pickup", "dispatched", "in_transit", "delivered"];
/** Aggregate customer-facing status of a parent order from its merchant children: earliest still-active stage wins; all-terminal resolves to delivered (if any child delivered) or cancelled. */
export function deriveParentStatus(statuses: string[]): string {
  if (!statuses.length) return "placed";
  const terminalOk = (s: string) => ["delivered", "returned", "cancelled", "rejected"].includes(s);
  if (statuses.every(terminalOk)) return statuses.some((s) => s === "delivered" || s === "returned") ? "delivered" : "cancelled";
  const active = statuses.filter((s) => ORDER_FLOW.includes(s) && s !== "delivered");
  if (!active.length) return "delivered";
  return ORDER_FLOW[Math.min(...active.map((s) => ORDER_FLOW.indexOf(s)))];
}
/** Refund for a return: goods always; delivery fee only when the whole merchant order ends up returned. */
export function computeReturnRefundCents(goodsCents: number, deliveryFeeCents: number, fullOrderReturn: boolean): number {
  return Math.max(0, goodsCents) + (fullOrderReturn ? Math.max(0, deliveryFeeCents) : 0);
}
/** Idempotency lookup: same key + same actor (user or guest) replays the original parent order. */
export function findIdempotentParent<T extends { id: string; idempotencyKey?: string; customerUserId?: string; guestId?: string }>(parents: T[], key: string, userId?: string | null, guestId?: string): T | undefined {
  if (!key) return undefined;
  return parents.find((p) => p.idempotencyKey === key && (userId ? p.customerUserId === userId : p.guestId === guestId));
}
export type DeliveryOp = "picked_up" | "in_transit" | "deliver" | "fail" | "retry" | "return";
/** Single source of truth for delivery status transitions (handlers + tests). Terminal states (delivered/returned/cancelled) accept no further ops. */
export function canDeliveryTransition(status: string, op: string, provider = "courier_manuel"): boolean {
  switch (op) {
    case "picked_up": return status === "courier_assigned";
    case "in_transit": return status === "picked_up";
    case "deliver": return ["picked_up", "in_transit"].includes(status) || (provider === "merchant_fleet" && ["awaiting_merchant", "courier_assigned"].includes(status));
    case "fail": return ["courier_assigned", "picked_up", "in_transit", "awaiting_merchant", "awaiting_courier"].includes(status);
    case "retry": return status === "failed";
    case "return": return ["failed", "picked_up", "in_transit", "courier_assigned"].includes(status);
    default: return false;
  }
}
/** COD cash collected but not yet remitted (reconciliation outstanding). */
export function codOutstandingCents(p: { codCollectedCents?: number; codRemittedCents?: number }): number {
  return Math.max(0, (p.codCollectedCents || 0) - (p.codRemittedCents || 0));
}
export function hasPerm(user: { role: string; adminRole?: string; permissions?: string[] } | null | undefined, perm: string): boolean {
  return adminEffectivePerms(user).includes(perm);
}
const DELIVERY_LABELS: Record<string, Record<string, string>> = {
  pickup: { fr: "Retrait en boutique", en: "Store pickup", ar: "الاستلام من المتجر" },
  courier: { fr: "Livraison coursier", en: "Courier delivery", ar: "التوصيل بعامل" },
  merchant_delivery: { fr: "Livraison par la boutique", en: "Store delivery", ar: "التوصيل من المتجر" },
};
const MERCHANT_CATEGORY_LABELS: Record<string, Record<string, string>> = {
  "électronique": { fr: "Électronique", en: "Electronics", ar: "إلكترونيات" },
  "electronique": { fr: "Électronique", en: "Electronics", ar: "إلكترونيات" },
  "mode": { fr: "Mode", en: "Fashion", ar: "أزياء" },
  "maison & décoration": { fr: "Maison & décoration", en: "Home & décor", ar: "منزل وديكور" },
  "cosmétique": { fr: "Cosmétique", en: "Beauty", ar: "مستحضرات تجميل" },
  "cosmetique": { fr: "Cosmétique", en: "Beauty", ar: "مستحضرات تجميل" },
  "artisanat": { fr: "Artisanat", en: "Crafts", ar: "صناعة تقليدية" },
  "terroir & cosmétique": { fr: "Terroir & cosmétique", en: "Local produce & beauty", ar: "منتجات محلية وتجميل" },
};
export function merchantCategoryLabel(category: string | undefined, lang: string): string {
  if (!category) return "";
  return MERCHANT_CATEGORY_LABELS[category.toLowerCase()]?.[lang] || category;
}

export function deliveryMethodLabel(method: string, lang: string): string {
  return DELIVERY_LABELS[method]?.[lang] || method;
}
export const deliveryMethodLabels = (methods: string[], lang: string): string =>
  (methods || []).map((mm) => deliveryMethodLabel(mm, lang)).join(" · ");
/** Translate the seeded attribute keys (materiau, faitMain, …) into UI labels. */
export function attributeLabel(key: string, lang: string): string {
  const m: Record<string, Record<string, string>> = {
    materiau: { fr: "Matière", en: "Material", ar: "المادة" },
    faitmain: { fr: "Fait main", en: "Handmade", ar: "صناعة يدوية" },
    origine: { fr: "Origine", en: "Origin", ar: "المصدر" },
    taille: { fr: "Taille", en: "Size", ar: "المقاس" },
    couleur: { fr: "Couleur", en: "Colour", ar: "اللون" },
    garantie: { fr: "Garantie", en: "Warranty", ar: "الضمان" },
  };
  return m[key.toLowerCase()]?.[lang] || key;
}

export function sellerTypeLabel(type: string, lang: string): string {
  const m: Record<string, Record<string, string>> = {
    physical_store: { fr: "Boutique physique", en: "Physical store", ar: "متجر فعلي" },
    online_brand: { fr: "Marque en ligne", en: "Online brand", ar: "علامة عبر الإنترنت" },
    manufacturer: { fr: "Fabricant", en: "Manufacturer", ar: "مصنّع" },
    authorized_distributor: { fr: "Distributeur autorisé", en: "Authorized distributor", ar: "موزّع معتمد" },
    producer_creator: { fr: "Producteur / créateur", en: "Producer / creator", ar: "منتج / مبدع" },
  };
  return m[type]?.[lang] || m[type]?.fr || type;
}
export const inputCls = "w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm";
export const SELLER_TYPE_KEYS: Record<string, string> = {
  physical_store: "seller_physical_store", online_brand: "seller_online_brand", manufacturer: "seller_manufacturer",
  authorized_distributor: "seller_distributor", producer_creator: "seller_producer",
};
export function localizedName(name: { fr: string; en: string; ar: string } | undefined, lang: Lang): string {
  if (!name) return "";
  return name[lang] || name.fr;
}
export { isLang };

/* ================= Phase 10: catalog structure, variants, SEO ================= */

/** Slugify a product/category name into a URL slug (lowercase, accent-folded). */
export function slugFromName(name: string): string {
  const s = String(name || "")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
  return s || "produit";
}
/** Return base slug, or base-2/base-3… when taken (case-insensitive set of slugs). */
export function uniqueSlug(base: string, taken: Iterable<string>): string {
  const set = new Set([...taken].map((x) => String(x).toLowerCase()));
  if (!set.has(base)) return base;
  for (let i = 2; i < 999; i++) { const c = `${base}-${i}`; if (!set.has(c)) return c; }
  return base + "-" + uid().slice(0, 4);
}
/** Normalize merchant keywords/tags: split on commas/semicolons, trim, dedupe, cap. */
export function normalizeTerms(input: unknown, maxItems = 20, maxLen = 40): string[] {
  const raw: string[] = Array.isArray(input) ? input.map((x) => String(x)) : String(input || "").split(/[,;]/);
  const seen = new Set<string>(); const out: string[] = [];
  for (const r of raw) {
    const term = r.trim().slice(0, maxLen);
    const key = term.toLowerCase();
    if (term && !seen.has(key)) { seen.add(key); out.push(term); }
    if (out.length >= maxItems) break;
  }
  return out;
}
/** Accent/accent-insensitive fold for search matching (FR/EN text). */
export function foldText(s: string): string {
  return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

export interface CategoryLike { id: string; parentId?: string; active?: boolean }
export function categoryChildren<T extends CategoryLike>(categories: T[], parentId: string | null): T[] {
  return categories.filter((c) => (c.parentId || null) === parentId);
}
export function categoryParentOf<T extends CategoryLike>(categories: T[], cat?: T | null): T | undefined {
  if (!cat?.parentId) return undefined;
  return categories.find((c) => c.id === cat.parentId);
}
/** Category ids targeted by a filter: the category itself + its direct subcategories. */
export function categoryScopeIds<T extends CategoryLike>(categories: T[], categoryId: string): Set<string> {
  const out = new Set<string>([categoryId]);
  for (const c of categories) if (c.parentId === categoryId) out.add(c.id);
  return out;
}

/** Display label for a structured variant: "Rouge · M" / "Noir" / "42" / plain name. */
export function variantLabel(v: { name: string; size?: string; colorName?: string }): string {
  const parts = [v.colorName, v.size].filter(Boolean);
  return parts.length ? parts.join(" · ") : v.name;
}
export function isVariantPurchasable(v: { active?: boolean; stock: number }): boolean {
  return v.active !== false && v.stock > 0;
}
export interface VariantGroups {
  colors: { name: string; hex?: string; variants: VariantLike[] }[];
  sizes: string[];
  plain: VariantLike[];
}
export interface VariantLike { id: string; name: string; size?: string; colorName?: string; colorHex?: string; image?: string; active?: boolean; stock: number; priceDeltaCents: number; sku: string }
/** Group a product's variants by color axis and size axis for the product page selectors. */
export function groupVariants(p: { variants: VariantLike[] }): VariantGroups {
  const colorsMap = new Map<string, { name: string; hex?: string; variants: VariantLike[] }>();
  const sizes = new Set<string>(); const plain: VariantLike[] = [];
  for (const v of p.variants) {
    if (v.colorName) {
      const key = v.colorName.toLowerCase();
      const g = colorsMap.get(key) || { name: v.colorName, hex: v.colorHex, variants: [] };
      if (!g.hex && v.colorHex) g.hex = v.colorHex;
      g.variants.push(v); colorsMap.set(key, g);
    } else if (v.size) plain.push(v);
    else plain.push(v);
    if (v.size) sizes.add(v.size);
  }
  return { colors: [...colorsMap.values()], sizes: [...sizes], plain };
}

/** Preset color palette offered in the merchant editor (name FR libellé + hex). */
export const COLOR_SWATCHES: { name: string; hex: string }[] = [
  { name: "Noir", hex: "#1A1A1A" }, { name: "Blanc", hex: "#FFFFFF" }, { name: "Gris", hex: "#8A8D93" },
  { name: "Rouge", hex: "#C0392B" }, { name: "Bordeaux", hex: "#7B2231" }, { name: "Rose", hex: "#E8A2B4" },
  { name: "Orange", hex: "#E07B39" }, { name: "Jaune", hex: "#E9C46A" }, { name: "Vert", hex: "#1E7A46" },
  { name: "Bleu", hex: "#2456A6" }, { name: "Bleu marine", hex: "#1F2A44" }, { name: "Violet", hex: "#6C4AB0" },
  { name: "Marron", hex: "#7B4B2A" }, { name: "Beige", hex: "#D6C7A8" }, { name: "Doré", hex: "#C9A227" },
  { name: "Argenté", hex: "#C0C4CC" },
];
export const CLOTHING_SIZES = ["XS", "S", "M", "L", "XL", "XXL", "3XL"];
export const SHOE_SIZES_EU = ["36", "37", "38", "39", "40", "41", "42", "43", "44", "45", "46"];
/** Category-driven attribute templates (parent category slug → relevant keys only). */
export const ATTRIBUTE_TEMPLATES: Record<string, { key: string; label: string }[]> = {
  electronique: [{ key: "modele", label: "Modèle" }, { key: "stockage", label: "Stockage / capacité" }, { key: "garantie", label: "Garantie" }, { key: "connectique", label: "Connectique" }],
  mode: [{ key: "matiere", label: "Matière" }, { key: "genre", label: "Genre" }, { key: "coupe", label: "Coupe" }, { key: "entretien", label: "Entretien" }],
  maison: [{ key: "dimensions", label: "Dimensions" }, { key: "materiau", label: "Matériau" }, { key: "montage", label: "Montage" }],
  cosmetique: [{ key: "volume", label: "Volume / contenance" }, { key: "typePeau", label: "Type de peau" }, { key: "ingredients", label: "Ingrédients clés" }],
  terroir: [{ key: "origine", label: "Origine" }, { key: "conditionnement", label: "Conditionnement" }, { key: "conservation", label: "Conservation" }],
  artisanat: [{ key: "materiau", label: "Matériau" }, { key: "dimensions", label: "Dimensions" }, { key: "faitMain", label: "Fait main" }],
};
export function attributeTemplateFor(categories: { id: string; slug: string; parentId?: string }[], categoryId: string): { key: string; label: string }[] {
  const cat = categories.find((c) => c.id === categoryId);
  if (!cat) return [];
  const parent = cat.parentId ? categories.find((c) => c.id === cat.parentId) : cat;
  return ATTRIBUTE_TEMPLATES[parent?.slug || ""] || [];
}
