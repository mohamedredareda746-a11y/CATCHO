import { cookies } from "next/headers";
import { loadDB } from "./db";
import { isLang, type Lang } from "./i18n";
import { rankScore, localizedName, productStock, parseRankWeights, applyRealSignals } from "./logic";
import { sponsoredIdsFromSettings } from "./catalogQuery";
import type { Product, Merchant } from "./types";

export function langOf(): Lang { return isLang(cookies().get("catch_lang")?.value); }
export function catalog() {
  const db = loadDB();
  const merchants = new Map(db.merchants.map((m) => [m.id, m]));
  const activeMerchants = new Set(db.merchants.filter((m) => m.status === "active" && m.verificationStatus === "verified").map((m) => m.id));
  // AUD-02: sales/views/ratings come from real orders, view events and reviews.
  const products = applyRealSignals(db.products.filter((p) => p.status === "active" && activeMerchants.has(p.merchantId)), db);
  const stats = new Map<string, { completed: number; cancelled: number; total: number }>();
  for (const o of db.orders) { const s = stats.get(o.merchantId) || { completed: 0, cancelled: 0, total: 0 }; s.total++; if (o.status === "delivered") s.completed++; if (["cancelled", "rejected"].includes(o.status)) s.cancelled++; stats.set(o.merchantId, s); }
  const weights = parseRankWeights(db.settings);
  const ranked = [...products].sort((a, b) => rankScore(b, merchants.get(b.merchantId), stats.get(b.merchantId), weights) - rankScore(a, merchants.get(a.merchantId), stats.get(a.merchantId), weights));
  // Paid placements (admin-configured order) — kept OUT of `ranked` entirely.
  const byId = new Map(products.map((p) => [p.id, p]));
  const sponsored = sponsoredIdsFromSettings(db.settings).map((id) => byId.get(id)).filter((p): p is Product => !!p && productStock(p) > 0).slice(0, 24);
  return { db, merchants, products, ranked, sponsored, lang: langOf(), stats };
}
export const catName = localizedName;
export function merchantOf(merchants: Map<string, Merchant>, id: string) { return merchants.get(id); }
export function reviewsFor(productId: string) { return loadDB().reviews.filter((r) => r.productId === productId && (r.status || "visible") === "visible"); }
export function ratingOf(p: Product) { return p.ratingCount ? p.ratingSum / p.ratingCount : 0; }
export { productStock };
