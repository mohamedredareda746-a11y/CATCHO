import { loadDB } from "./db";
import { rankScore, productStock, parseRankWeights, foldText, categoryScopeIds, applyRealSignals, type RankWeights } from "./logic";
import type { Product, Merchant, Category } from "./types";
import { isSupabaseConfigured } from "./supabase/client";
import { createServerClientInstance } from "./supabase/server";

/**
 * Server-side catalogue queries (the single read path for discovery).
 * Local MVP: reads the adapter DB. Supabase mode: real PostgREST queries
 * (merchants/products/variants/images/reviews), then the SAME pure filter
 * pipeline runs over database rows — no static product arrays anywhere.
 */
export interface CatalogQuery {
  q?: string;
  categoryId?: string;
  brand?: string;
  storeId?: string;
  sellerType?: string;
  city?: string;
  district?: string;
  minCents?: number;
  maxCents?: number;
  onlyAvailable?: boolean;
  /** Minimum average rating (1-5); unrated products excluded. */
  minRating?: number;
  sort?: "relevance" | "priceAsc" | "priceDesc" | "newest" | "best";
  page?: number;
  pageSize?: number;
  /** Location-aware discovery: merchants in this city are boosted in relevance sort. */
  nearbyCity?: string;
}

export interface CatalogResult {
  products: Product[];
  /** PAID placements in admin-configured order — labelled "Sponsorisé", never fed into organic ranking. */
  sponsored: Product[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  merchants: Map<string, Merchant>;
  categories: Category[];
  allBrands: string[];
  allCities: string[];
  districts: string[];
  stores: Merchant[];
}

interface Stats { completed: number; cancelled: number; total: number }

/** Pure filter+sort pipeline (unit-tested). Input = database rows only. */
export function applyCatalogFilters(
  products: Product[],
  merchants: Map<string, Merchant>,
  categories: Category[],
  stats: Map<string, Stats>,
  query: CatalogQuery,
  weights?: RankWeights,
): Product[] {
  const w = weights || parseRankWeights(loadSettingsSafe());
  const q = foldText((query.q || "").trim());
  const catById = new Map(categories.map((c) => [c.id, c]));
  const catNames = new Map(categories.map((c) => [c.id, foldText(`${c.name.fr} ${c.name.en} ${c.name.ar} ${c.parentId ? (catById.get(c.parentId)?.name.fr || "") : ""}`)]));
  const catScope = query.categoryId ? categoryScopeIds(categories as any, query.categoryId) : null;
  const filtered = products.filter((p) => {
    const m = merchants.get(p.merchantId);
    if (!m) return false;
    if (q) {
      // Searchable corpus: name, brand, descriptions, keywords, tags, SKU,
      // variant names/SKUs, attribute keys+values, merchant and category names.
      const hay = foldText([
        p.name, p.brand, p.description, p.shortDescription, p.sku, m.name,
        catNames.get(p.categoryId) || "",
        (p.keywords || []).join(" "), (p.tags || []).join(" "),
        p.variants.map((v) => `${v.name} ${v.sku} ${v.size || ""} ${v.colorName || ""}`).join(" "),
        p.attributes ? Object.entries(p.attributes).map(([k, v]) => `${k} ${v}`).join(" ") : "",
      ].join(" "));
      if (!hay.includes(q)) return false;
    }
    if (catScope && !catScope.has(p.categoryId)) return false;
    if (query.brand && p.brand !== query.brand) return false;
    if (query.storeId && p.merchantId !== query.storeId) return false;
    if (query.sellerType && m.type !== query.sellerType) return false;
    if (query.city && m.city.toLowerCase() !== query.city.toLowerCase()) return false;
    if (query.district && m.district.toLowerCase() !== query.district.toLowerCase()) return false;
    if (query.minCents != null && p.priceCents < query.minCents) return false;
    if (query.maxCents != null && p.priceCents > query.maxCents) return false;
    if (query.onlyAvailable && productStock(p) === 0) return false;
    if (query.minRating && !(p.ratingCount > 0 && p.ratingSum / p.ratingCount >= query.minRating)) return false;
    return true;
  });

  const sort = query.sort || "relevance";
  const nearbyBoost = (p: Product) =>
    query.nearbyCity && merchants.get(p.merchantId)?.city.toLowerCase() === query.nearbyCity.toLowerCase() ? 10 : 0;
  const byRelevance = (a: Product, b: Product) =>
    rankScore(b, merchants.get(b.merchantId), stats.get(b.merchantId), w) + nearbyBoost(b) -
    (rankScore(a, merchants.get(a.merchantId), stats.get(a.merchantId), w) + nearbyBoost(a));

  switch (sort) {
    case "priceAsc": return [...filtered].sort((a, b) => a.priceCents - b.priceCents);
    case "priceDesc": return [...filtered].sort((a, b) => b.priceCents - a.priceCents);
    case "newest": return [...filtered].sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
    // AUD-02: "best" = real units sold (non-cancelled orders), then real average
    // rating, then name — deterministic even when every signal is still zero.
    case "best": return [...filtered].sort((a, b) =>
      b.salesCount - a.salesCount ||
      (b.ratingCount ? b.ratingSum / b.ratingCount : 0) - (a.ratingCount ? a.ratingSum / a.ratingCount : 0) ||
      a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
    default: return [...filtered].sort(byRelevance);
  }
}

export function paginate<T>(list: T[], page = 1, pageSize = 12): { slice: T[]; totalPages: number; page: number } {
  const totalPages = Math.max(1, Math.ceil(list.length / Math.max(1, pageSize)));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = (safePage - 1) * pageSize;
  return { slice: list.slice(start, start + pageSize), totalPages, page: safePage };
}

function statsFromOrders(orders: { merchantId: string; status: string }[]): Map<string, Stats> {
  const map = new Map<string, Stats>();
  for (const o of orders) {
    const s = map.get(o.merchantId) || { completed: 0, cancelled: 0, total: 0 };
    s.total++; if (o.status === "delivered") s.completed++; if (["cancelled", "rejected"].includes(o.status)) s.cancelled++;
    map.set(o.merchantId, s);
  }
  return map;
}

async function queryLocal(query: CatalogQuery): Promise<CatalogResult> {
  const db = loadDB();
  const merchants = new Map(db.merchants.map((m) => [m.id, m]));
  const verifiedActive = new Set(db.merchants.filter((m) => m.status === "active" && m.verificationStatus === "verified").map((m) => m.id));
  // AUD-02: popularity signals are derived from real orders/views/reviews only.
  const products = applyRealSignals(db.products.filter((p) => p.status === "active" && verifiedActive.has(p.merchantId)), db);
  const stores = db.merchants.filter((m) => verifiedActive.has(m.id));
  return finish(products, merchants, db.categories, statsFromOrders(db.orders), stores, query);
}

async function querySupabase(query: CatalogQuery): Promise<CatalogResult> {
  const supabase = createServerClientInstance();
  if (!supabase) throw new Error("Supabase server client unavailable");
  const [{ data: merchantRows, error: mErr }, { data: productRows, error: pErr }] = await Promise.all([
    supabase.from("merchants").select("*").eq("status", "active").eq("verification_status", "verified"),
    supabase.from("products").select("*, product_variants(*), product_images(*), brands(name)").eq("status", "active"),
  ]);
  if (mErr || pErr) throw mErr || pErr;
  const merchants = new Map<string, Merchant>();
  for (const m of merchantRows || []) {
    merchants.set(m.id, {
      id: m.id, ownerUserId: m.owner_user_id, name: m.business_name, slug: "", type: m.seller_type,
      category: m.category || "", description: m.description || "", city: "", district: "", address: "",
      phone: "", email: "", openingHours: "", returnPolicy: "", deliveryMethods: [],
      verificationStatus: m.verification_status, labels: m.labels || [], status: m.status,
      qrCode: "", createdAt: m.created_at,
    });
  }
  // Store details (slug/city/district) live in the stores table — join them in.
  const { data: storeRows } = await supabase.from("stores").select("*");
  for (const s of storeRows || []) {
    const m = merchants.get(s.merchant_id);
    if (m) Object.assign(m, { slug: s.slug, name: s.name || m.name, description: s.description || m.description, phone: s.phone || "", email: s.email || "", openingHours: s.opening_hours || "", returnPolicy: s.return_policy || "", deliveryMethods: s.delivery_methods || [], qrCode: s.qr_code, logo: s.logo_url || undefined, cover: s.cover_url || undefined });
  }
  const { data: locRows } = await supabase.from("store_locations").select("*");
  const storesById = new Map((storeRows || []).map((s: any) => [s.id, s]));
  for (const l of locRows || []) {
    const s = storesById.get(l.store_id); const m = s && merchants.get(s.merchant_id);
    if (m) Object.assign(m, { city: l.city, district: l.district || "", address: l.address || "" });
  }
  const { data: reviewRows } = await supabase.from("reviews").select("product_id, rating");
  const ratings = new Map<string, { sum: number; count: number }>();
  for (const r of reviewRows || []) { const cur = ratings.get(r.product_id) || { sum: 0, count: 0 }; cur.sum += r.rating; cur.count++; ratings.set(r.product_id, cur); }

  const products: Product[] = (productRows || []).filter((p: any) => merchants.has(p.merchant_id)).map((p: any) => {
    const variants = (p.product_variants || []).map((v: any) => ({ id: v.id, name: v.name, sku: v.sku, priceDeltaCents: 0, stock: 0 }));
    const base = Math.min(0, ...(p.product_variants || []).map((v: any) => v.price_cents));
    variants.forEach((v: any, i: number) => { v.priceDeltaCents = (p.product_variants[i].price_cents || 0) - base; });
    const images = [...(p.product_images || [])].sort((a: any, b: any) => (a.sort_order || 0) - (b.sort_order || 0)).map((im: any) => im.url);
    const rt = ratings.get(p.id);
    return {
      id: p.id, merchantId: p.merchant_id, name: p.name, description: p.description || "", categoryId: p.category_id || "",
      brand: p.brands?.name || "", priceCents: base, images, variants, sku: variants[0]?.sku || "",
      status: p.status, specs: "", views: p.views || 0, salesCount: p.sales_count || 0,
      ratingSum: rt?.sum || 0, ratingCount: rt?.count || 0, createdAt: p.created_at,
    } as Product;
  });
  const { data: catRows } = await supabase.from("categories").select("*");
  const categories: Category[] = (catRows || []).map((c: any) => ({ id: c.id, slug: c.slug, icon: c.icon || "", name: { fr: c.name_fr, en: c.name_en || c.name_fr, ar: c.name_ar || c.name_fr } }));
  const { data: orderRows } = await supabase.from("orders").select("merchant_id, status");
  return finish(products, merchants, categories, statsFromOrders((orderRows || []) as any), [...merchants.values()], query);
}

function loadSettingsSafe(): Record<string, string> | null { try { return loadDB().settings; } catch { return null; } }
/** Sponsored product ids from admin settings (ordered). Paid placement only — organic ranking ignores this list. */
export function sponsoredIdsFromSettings(settings?: Record<string, string> | null): string[] {
  try { const v = JSON.parse((settings || loadSettingsSafe())?.sponsoredProductIds || "[]"); return Array.isArray(v) ? v.filter((x) => typeof x === "string") : []; } catch { return []; }
}
function finish(products: Product[], merchants: Map<string, Merchant>, categories: Category[], stats: Map<string, Stats>, stores: Merchant[], query: CatalogQuery): CatalogResult {
  const filtered = applyCatalogFilters(products, merchants, categories, stats, query);
  const pageSize = Math.min(60, Math.max(1, query.pageSize || 12));
  const { slice, totalPages, page } = paginate(filtered, query.page || 1, pageSize);
  const allBrands = [...new Set(products.map((p) => p.brand).filter(Boolean))].sort();
  const allCities = [...new Set(stores.map((m) => m.city).filter(Boolean))].sort();
  const districts = [...new Set(stores.filter((m) => !query.city || m.city.toLowerCase() === query.city.toLowerCase()).map((m) => m.district).filter(Boolean))].sort();
  const byId = new Map(products.map((p) => [p.id, p]));
  const sponsored = sponsoredIdsFromSettings().map((id) => byId.get(id)).filter((p): p is Product => !!p && productStock(p) > 0).slice(0, 24);
  return { products: slice, sponsored, total: filtered.length, page, pageSize, totalPages, merchants, categories, allBrands, allCities, districts, stores };
}

export async function queryCatalog(query: CatalogQuery): Promise<CatalogResult> {
  if (isSupabaseConfigured()) {
    try { return await querySupabase(query); } catch (e) { console.error("[catalog] Supabase query failed", e); }
  }
  return queryLocal(query);
}

/** Full (unpaginated) active catalogue — used by home/related/sitemap. */
export async function allActiveProducts(): Promise<{ products: Product[]; merchants: Map<string, Merchant>; categories: Category[] }> {
  const r = await queryCatalog({ pageSize: 60 });
  // pageSize is capped for listing; for related/sitemap we need everything:
  if (isSupabaseConfigured()) return { products: r.products, merchants: r.merchants, categories: r.categories };
  const db = loadDB();
  const merchants = new Map(db.merchants.map((m) => [m.id, m]));
  const verifiedActive = new Set(db.merchants.filter((m) => m.status === "active" && m.verificationStatus === "verified").map((m) => m.id));
  return { products: applyRealSignals(db.products.filter((p) => p.status === "active" && verifiedActive.has(p.merchantId)), db), merchants, categories: db.categories };
}

export async function getProductById(id: string): Promise<Product | null> {
  if (isSupabaseConfigured()) {
    try {
      const supabase = createServerClientInstance();
      if (supabase) {
        const { data } = await supabase.from("products").select("*, product_variants(*), product_images(*), brands(name)").eq("id", id).maybeSingle();
        if (data) {
          const base = Math.min(0, ...(data.product_variants || []).map((v: any) => v.price_cents));
          return {
            id: data.id, merchantId: data.merchant_id, name: data.name, description: data.description || "", categoryId: data.category_id || "",
            brand: data.brands?.name || "", priceCents: base,
            images: [...(data.product_images || [])].sort((a: any, b: any) => a.sort_order - b.sort_order).map((i: any) => i.url),
            variants: (data.product_variants || []).map((v: any) => ({ id: v.id, name: v.name, sku: v.sku, priceDeltaCents: v.price_cents - base, stock: 0 })),
            sku: data.product_variants?.[0]?.sku || "", status: data.status, specs: "", views: data.views || 0, salesCount: data.sales_count || 0, ratingSum: 0, ratingCount: 0, createdAt: data.created_at,
          } as Product;
        }
      }
    } catch (e) { console.error("[catalog] getProductById failed", e); }
  }
  const db = loadDB();
  const found = db.products.find((p) => (p.id === id || p.slug === id) && p.status === "active");
  return found ? applyRealSignals([found], db)[0] : null;
}

export async function getStoreBySlug(slug: string): Promise<Merchant | null> {
  if (isSupabaseConfigured()) {
    try {
      const supabase = createServerClientInstance();
      if (supabase) {
        const { data } = await supabase.from("stores").select("*, merchants(*)").eq("slug", slug).maybeSingle();
        if (data?.merchants) {
          const m = data.merchants;
          return {
            id: m.id, ownerUserId: m.owner_user_id, name: data.name || m.business_name, slug: data.slug, type: m.seller_type,
            category: m.category || "", description: data.description || m.description || "", logo: data.logo_url || undefined, cover: data.cover_url || undefined,
            city: "", district: "", address: "", phone: data.phone || "", email: data.email || "", openingHours: data.opening_hours || "", returnPolicy: data.return_policy || "",
            deliveryMethods: data.delivery_methods || [], verificationStatus: m.verification_status, labels: m.labels || [], status: m.status, qrCode: data.qr_code, createdAt: m.created_at,
          } as Merchant;
        }
      }
    } catch (e) { console.error("[catalog] getStoreBySlug failed", e); }
  }
  return loadDB().merchants.find((m) => m.slug === slug && m.status === "active") || null;
}
