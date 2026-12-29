import type { MetadataRoute } from "next";
import { loadDB } from "@/lib/db";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import { createServerClientInstance } from "@/lib/supabase/server";

const base = () => (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");

/** Sitemap generated from real database rows (active products + active stores only). */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const b = base();
  const staticRoutes = ["", "/shop", "/categories", "/stores", "/sell"].map((p) => ({
    url: b + p,
    lastModified: new Date(),
    changeFrequency: "daily" as const,
    priority: p === "" ? 1 : 0.8,
  }));

  let productUrls: MetadataRoute.Sitemap = [];
  let storeUrls: MetadataRoute.Sitemap = [];
  if (isSupabaseConfigured()) {
    try {
      const supabase = createServerClientInstance();
      if (supabase) {
        const [{ data: products }, { data: stores }] = await Promise.all([
          supabase.from("products").select("id, updated_at").eq("status", "active").limit(5000),
          supabase.from("stores").select("slug").limit(1000),
        ]);
        productUrls = (products || []).map((p: any) => ({ url: `${b}/product/${p.id}`, lastModified: p.updated_at ? new Date(p.updated_at) : new Date(), changeFrequency: "weekly" as const, priority: 0.7 }));
        storeUrls = (stores || []).map((s: any) => ({ url: `${b}/${(s.city||"tanger").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"")}/shops/${s.handle || s.slug}`, lastModified: new Date(), changeFrequency: "weekly" as const, priority: 0.6 }));
      }
    } catch (e) { console.error("[sitemap] Supabase query failed", e); }
  } else {
    const db = loadDB();
    const activeMerchants = new Set(db.merchants.filter((m) => m.status === "active" && m.verificationStatus === "verified").map((m) => m.id));
    productUrls = db.products
      .filter((p) => p.status === "active" && activeMerchants.has(p.merchantId))
      .map((p) => ({ url: `${b}/product/${p.id}`, lastModified: new Date(p.createdAt), changeFrequency: "weekly" as const, priority: 0.7 }));
    storeUrls = db.merchants
      .filter((m) => m.status === "active" && m.verificationStatus === "verified")
      .map((m) => ({ url: `${b}/${(m.city||"tanger").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"")}/shops/${m.handle || m.slug}`, lastModified: new Date(m.createdAt), changeFrequency: "weekly" as const, priority: 0.6 }));
  }
  return [...staticRoutes, ...productUrls, ...storeUrls];
}
