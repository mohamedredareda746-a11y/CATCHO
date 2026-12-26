import fs from "fs";
import path from "path";
import crypto from "crypto";
import type { DB, User, Merchant, Product, Category } from "./types";
import { uid, slugify } from "./logic";
import { seedLegalPages } from "./legalSeed";

/**
 * MVP persistence adapter.
 * Production target: Supabase Postgres (see supabase/migrations/0001_init.sql).
 * This adapter exposes the same collections; swapping it for Supabase only
 * changes this file — business logic in src/lib/actions.ts stays untouched.
 */
const FILE = process.env.CATCH_DATA_FILE || path.join(process.cwd(), "data", "db.json");
let cache: DB | null = null;

export function hashPassword(pw: string) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(pw, salt, 64).toString("hex");
  return { hash, salt };
}
export function verifyPassword(pw: string, hash: string, salt: string) {
  try {
    const h = crypto.scryptSync(pw, salt, 64).toString("hex");
    const a = Buffer.from(h), b = Buffer.from(hash || "");
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch { return false; }
}
/** Constant-time dummy verify for unknown accounts (no user-enumeration timing). */
export function dummyVerify(pw: string) {
  try { const h = crypto.scryptSync(pw || "", "catch-dummy-salt-0000", 64).toString("hex"); crypto.timingSafeEqual(Buffer.from(h), Buffer.alloc(128)); } catch { /* noop */ }
}

export function loadDB(): DB {
  if (cache) return cache;
  try {
    if (fs.existsSync(FILE)) { cache = JSON.parse(fs.readFileSync(FILE, "utf8")) as DB; for (const k of ["messages", "inventoryMovements", "notifications", "orders", "products", "users", "merchants", "sessions", "parentOrders", "returns", "idempotency", "adminInvitations", "qrCampaigns", "merchantPromotions", "subscriptionPlans", "legalPages"] as const) if (!Array.isArray(cache[k])) (cache as any)[k] = []; return cache; }
  } catch { /* reseed */ }
  cache = seed();
  saveDB();
  return cache;
}
export function saveDB() {
  if (!cache) return;
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  const tmp = FILE + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(cache));
  fs.renameSync(tmp, FILE); // atomic-ish write
}
export function mutate<T>(fn: (db: DB) => T): T { const db = loadDB(); const r = fn(db); saveDB(); return r; }
/**
 * All-or-nothing transaction for the local adapter: fn runs on a deep clone;
 * if isError(result) is true the clone is discarded (no stock moved, no order
 * written, nothing persisted). On success the clone becomes the live state in
 * a single atomic file write. Supabase equivalent: one Postgres transaction
 * (RPC) — see migration 0004.
 */
export function transact<T>(fn: (draft: DB) => T, isError: (r: T) => boolean): T {
  const draft = structuredClone(loadDB());
  const r = fn(draft);
  if (!isError(r)) { cache = draft; saveDB(); }
  return r;
}

const U = (id: string) => "https://images.unsplash.com/" + id + "?auto=format&fit=crop&w=900&q=70";
// Environment-specific credentials: the demo seed password comes from the
// environment (dev/staging defaults only) and demo accounts are NEVER seeded
// when APP_ENV=production (see seed()).
const DEMO_PW = process.env.CATCH_DEMO_PASSWORD || "catch1234";
const IS_PROD_SEED = process.env.APP_ENV === "production";

function seed(): DB {
  const daysAgo = (d: number) => new Date(Date.now() - d * 86400000).toISOString();
  const mkUser = (name: string, email: string, role: User["role"], extra: Partial<User> = {}): User => {
    const { hash, salt } = hashPassword(DEMO_PW);
    return { id: uid(), name, email, passwordHash: hash, passwordSalt: salt, role, status: "active", createdAt: daysAgo(60), ...extra };
  };
  const admin = mkUser("Catch Admin (Super Admin)", "admin@catch.ma", "admin", { adminRole: "Super Admin" });
  const boss = mkUser("Catch Boss Admin (démo)", "boss@catch.ma", "admin", { adminRole: "Boss Admin" });
  const finance = mkUser("Finance Admin (démo)", "finance@catch-demo.ma", "admin", { adminRole: "Finance Admin" });
  const support = mkUser("Support Admin (démo)", "support@catch-demo.ma", "admin", { adminRole: "Support Admin" });
  const analyst = mkUser("Analyst (démo)", "analyst@catch-demo.ma", "admin", { adminRole: "Analyst" });
  const client = mkUser("Cliente Démo", "client@catch-demo.ma", "customer", { phone: "0600000001", city: "Tanger" });
  // Demo merchants are EXPLICITLY labelled demo — they are not real businesses.
  const mOwner = (n: string) => mkUser(n, n + "@catch-demo.ma", "merchant");
  const merchants: Merchant[] = [
    { id: uid(), ownerUserId: "", name: "Demo — Médina Crafts Tanger", slug: "", type: "producer_creator", category: "Artisanat", description: "Boutique de démonstration : céramiques, tapis et artisanat de la médina de Tanger. Données de test pré-lancement.", city: "Tanger", district: "Médina", address: "12, rue de la Kasbah (DEMO)", phone: "0600000010", email: "medina@catch-demo.ma", openingHours: "Lun–Sam 9h–19h", returnPolicy: "Retour sous 7 jours pour tout produit défectueux (démo).", deliveryMethods: ["pickup", "courier", "merchant_delivery"], verificationStatus: "verified", labels: ["store_verified"], status: "active", qrCode: "DEMO-MEDINA", isDemo: true, createdAt: daysAgo(45) },
    { id: uid(), ownerUserId: "", name: "Demo — Tech Tangier", slug: "", type: "physical_store", category: "Électronique", description: "Boutique de démonstration : électronique et accessoires à Tanger. Données de test pré-lancement.", city: "Tanger", district: "Centre-ville", address: "45, avenue Pasteur (DEMO)", phone: "0600000011", email: "tech@catch-demo.ma", openingHours: "Tous les jours 9h–21h", returnPolicy: "Retour sous 14 jours, garantie magasin (démo).", deliveryMethods: ["pickup", "courier", "third_party"], verificationStatus: "verified", labels: ["store_verified", "brand_verified"], status: "active", qrCode: "DEMO-TECH", isDemo: true, createdAt: daysAgo(40) },
    { id: uid(), ownerUserId: "", name: "Demo — Argan & Terroir", slug: "", type: "producer_creator", category: "Terroir & cosmétique", description: "Boutique de démonstration : huile d'argan, miel et produits du terroir marocain. Données de test.", city: "Tanger", district: "Iberia", address: "Rue Ibn Batouta (DEMO)", phone: "0600000012", email: "argan@catch-demo.ma", openingHours: "Lun–Dim 10h–20h", returnPolicy: "Retour sous 7 jours si produit défectueux (démo).", deliveryMethods: ["merchant_delivery", "courier"], verificationStatus: "verified", labels: ["brand_verified"], status: "active", qrCode: "DEMO-ARGAN", isDemo: true, createdAt: daysAgo(30) },
    { id: uid(), ownerUserId: "", name: "Demo — Mode Tangier", slug: "", type: "online_brand", category: "Mode", description: "Marque de démonstration née sur Instagram : mode et accessoires. Données de test pré-lancement.", city: "Tanger", district: "Centre-ville", address: "Atelier — Tanger (DEMO)", phone: "0600000013", email: "mode@catch-demo.ma", openingHours: "En ligne 24/7", returnPolicy: "Échange sous 10 jours (démo).", deliveryMethods: ["courier", "third_party", "pickup"], verificationStatus: "pending", labels: [], status: "active", qrCode: "DEMO-MODE", isDemo: true, createdAt: daysAgo(5) },
  ];
  merchants.forEach((m, i) => {
    m.slug = slugify(m.name.replace(/^Demo\s—\s/, ""));
    const owner = mOwner("owner" + i);
    owner.merchantId = m.id; owner.merchantRole = "owner"; owner.merchantPermissions = []; owner.name = m.name + " (compte démo)";
    m.ownerUserId = owner.id;
    (seedUsers as User[]).push(owner);
  });
  const categories: Category[] = [
    { id: "cat-electronics", slug: "electronique", icon: "📱", name: { fr: "Électronique", en: "Electronics", ar: "إلكترونيات" } },
    { id: "cat-fashion", slug: "mode", icon: "👗", name: { fr: "Mode", en: "Fashion", ar: "أزياء" } },
    { id: "cat-home", slug: "maison", icon: "🏠", name: { fr: "Maison", en: "Home", ar: "المنزل" } },
    { id: "cat-beauty", slug: "cosmetique", icon: "✨", name: { fr: "Cosmétique", en: "Beauty", ar: "الجمال" } },
    { id: "cat-grocery", slug: "terroir", icon: "🧺", name: { fr: "Épicerie fine & terroir", en: "Fine grocery & terroir", ar: "منتجات محلية" } },
    { id: "cat-crafts", slug: "artisanat", icon: "🏺", name: { fr: "Artisanat", en: "Crafts", ar: "صناعة تقليدية" } },
  ];
  // Subcategories (parentId -> top-level categories). Products may point here.
  const subcat = (id: string, slug: string, parent: string, fr: string, en: string, ar: string, icon: string) => ({ id, slug, parentId: parent, icon, active: true, name: { fr, en, ar } });
  categories.push(
    subcat("cat-electronics-audio", "audio", "cat-electronics", "Audio & casques", "Audio & headphones", "الصوتيات والسماعات", "🎧"),
    subcat("cat-electronics-phones", "telephones", "cat-electronics", "Téléphones & accessoires", "Phones & accessories", "الهواتف وإكسسواراتها", "📱"),
    subcat("cat-fashion-shoes", "chaussures", "cat-fashion", "Chaussures", "Shoes", "الأحذية", "👟"),
    subcat("cat-fashion-clothing", "vetements", "cat-fashion", "Vêtements", "Clothing", "الملابس", "👕"),
    subcat("cat-home-deco", "decoration", "cat-home", "Décoration", "Décor", "الديكور", "🛋️"),
    subcat("cat-beauty-parfum", "parfums-soins", "cat-beauty", "Parfums & soins", "Fragrance & care", "العطور والعناية", "🧴"),
    subcat("cat-grocery-epices", "epices", "cat-grocery", "Épices & condiments", "Spices & condiments", "التوابل والبهارات", "🌶️"),
    subcat("cat-crafts-ceramique", "ceramique-table", "cat-crafts", "Céramique & table", "Ceramics & tableware", "الخزف والمائدة", "🏺"),
  );
  const P = (merchantId: string, name: string, cat: string, brand: string, priceDh: number, img: string, opts: Partial<Product> = {}, variants: Product["variants"] = [{ id: uid(), name: "Standard", sku: "", priceDeltaCents: 0, stock: 20 }]): Product => ({
    id: uid(), merchantId, name, description: opts.description || "Produit de démonstration — fiche de test pré-lancement Catch.", categoryId: cat, brand,
    priceCents: Math.round(priceDh * 100), compareAtCents: opts.compareAtCents, images: [U(img)], variants: variants.map((v, i) => ({ ...v, sku: v.sku || ("SKU-" + uid().slice(0, 6) + "-" + i) })),
    sku: "SKU-" + name.slice(0, 3).toUpperCase(), status: "active", isDemo: true, specs: "Démonstration — spécifications de test.", views: 0, salesCount: 0, ratingSum: 0, ratingCount: 0, createdAt: daysAgo(3), ...opts,
  });
  const [medina, tech, argan, mode] = merchants;
  const products: Product[] = [
    P(tech.id, "Casque audio sans fil (démo)", "cat-electronics-audio", "TechTangier", 349, "photo-1505740420928-5e560c06d30e", { compareAtCents: 44900, featured: true, slug: "casque-audio-sans-fil", shortDescription: "Casque Bluetooth à réduction de bruit, 30 h d'autonomie (démo).", keywords: ["casque", "bluetooth", "audio", "sans fil"], tags: ["audio", "musique"], lowStockThreshold: 5, gallery: [{ url: U("photo-1505740420928-5e560c06d30e"), alt: "Casque audio sans fil — vue principale (démo)", colorName: "Noir" }, { url: U("photo-1505740420928-5e560c06d30e"), alt: "Casque audio sans fil — autre angle (démo)", colorName: "Blanc" }], attributes: { garantie: "1 an magasin (démo)" } }, [{ id: uid(), name: "Noir", sku: "", priceDeltaCents: 0, stock: 14, colorName: "Noir", colorHex: "#1A1A1A" }, { id: uid(), name: "Blanc", sku: "", priceDeltaCents: 0, stock: 3, colorName: "Blanc", colorHex: "#FFFFFF" }]),
    P(tech.id, "Smartphone 128 Go (démo)", "cat-electronics", "TechTangier", 2499, "photo-1511707171634-5f897ff02aa9", { featured: true }),
    P(tech.id, "Clavier mécanique (démo)", "cat-electronics", "KeyPro Démo", 429, "photo-1587829741301-dc798b83add3"),
    P(mode.id, "Sneakers urbaines (démo)", "cat-fashion-shoes", "ModeTangier", 599, "photo-1542291026-7eec264c27ff", { featured: true, merchantId: mode.id, slug: "sneakers-urbaines", shortDescription: "Sneakers urbaines en cuir, semelle confort (démo).", keywords: ["sneakers", "chaussures", "urbain"], lowStockThreshold: 3, attributes: { matiere: "Cuir (démo)" } }, [{ id: uid(), name: "Rouge · 41", sku: "", priceDeltaCents: 0, stock: 6, size: "41", colorName: "Rouge", colorHex: "#C0392B" }, { id: uid(), name: "Rouge · 42", sku: "", priceDeltaCents: 0, stock: 4, size: "42", colorName: "Rouge", colorHex: "#C0392B" }, { id: uid(), name: "Rouge · 43", sku: "", priceDeltaCents: 0, stock: 0, size: "43", colorName: "Rouge", colorHex: "#C0392B" }]),
    P(mode.id, "Sac à dos cuir végétal (démo)", "cat-fashion", "ModeTangier", 479, "photo-1553062407-98eeb64c6a62"),
    P(mode.id, "Montre classique (démo)", "cat-fashion", "ModeTangier", 899, "photo-1523275335684-37898b6baf30"),
    P(mode.id, "Lunettes de soleil (démo)", "cat-fashion", "ModeTangier", 199, "photo-1572635196237-14b3f281503f"),
    P(medina.id, "Plat en céramique de Tanger (démo)", "cat-crafts-ceramique", "Médina Crafts", 180, "photo-1610701596007-11502861dcfa", { featured: true, slug: "plat-ceramique-tanger", keywords: ["céramique", "artisanal", "tanger", "plat"], attributes: { materiau: "Argile émaillée (démo)", faitMain: "Oui (démo)" } }),
    P(medina.id, "Tapis berbère tissé main (démo)", "cat-crafts", "Médina Crafts", 1250, "photo-1600166898405-da9535204843"),
    P(medina.id, "Lampe artisanale en métal (démo)", "cat-home", "Médina Crafts", 320, "photo-1507473885765-e6ed057f782c"),
    P(medina.id, "Fauteuil lounge (démo)", "cat-home", "Médina Crafts", 1450, "photo-1592078615290-033ee584e267"),
    P(argan.id, "Huile d'argan pure 100 ml (démo)", "cat-beauty", "Argan Terroir", 149, "photo-1526947425960-945c6e72858f", { featured: true }),
    P(argan.id, "Miel d'oranger 500 g (démo)", "cat-grocery", "Argan Terroir", 95, "photo-1587049352846-4a222e784d38"),
    P(argan.id, "Café arabica moulu 250 g (démo)", "cat-grocery", "Argan Terroir", 85, "photo-1447933601403-0c6688de566e"),
    P(argan.id, "Huile d'olive extra vierge 1 L (démo)", "cat-grocery", "Argan Terroir", 120, "photo-1474979266404-7eaacbcd87c5"),
    P(argan.id, "Parfum boisé 50 ml (démo)", "cat-beauty-parfum", "Argan Terroir", 260, "photo-1541643600914-78b084683601", { slug: "parfum-boise-50ml", keywords: ["parfum", "boisé", "50 ml"], attributes: { volume: "50 ml" } }),
  ];
  const demoCourierUser = mkUser("Youssef El Amrani (démo livreur)", "courier@catch-demo.ma", "courier" as User["role"], { phone: "0600000021", city: "Tanger" });
  (seedUsers as User[]).push(demoCourierUser);
  let users: User[] = [admin, boss, finance, support, analyst, client, ...(seedUsers as User[])].filter(Boolean) as User[];
  if (IS_PROD_SEED) {
    // PRODUCTION PILOT SAFEGUARD: no demo accounts (known-pattern passwords)
    // are ever created. Only an env-provided bootstrap Boss may exist.
    const bootEmail = process.env.CATCH_BOOTSTRAP_ADMIN_EMAIL || "";
    const bootPw = process.env.CATCH_BOOTSTRAP_ADMIN_PASSWORD || "";
    users = [];
    if (bootEmail && bootPw.length >= 12) {
      const { hash, salt } = hashPassword(bootPw);
      users = [{ id: uid(), name: "Catch Boss Admin", email: bootEmail, passwordHash: hash, passwordSalt: salt, role: "admin", adminRole: "Boss Admin", status: "active", createdAt: daysAgo(0) }];
      console.warn("[catch] production seed: bootstrap Boss created for " + bootEmail + " (change the password after first login).");
    } else {
      console.warn("[catch] production seed: NO users seeded — set CATCH_BOOTSTRAP_ADMIN_EMAIL/PASSWORD (>=12 chars) or create the first Boss via Supabase Auth.");
    }
  }
  return {
    users, merchants, categories, products,
    inventoryMovements: [], messages: [], parentOrders: [], returns: [], idempotency: [], carts: [], orders: [], deliveries: [],
    couriers: [
      { id: uid(), name: "Youssef El Amrani (démo)", phone: "0600000021", city: "Tanger", serviceArea: "Centre-ville, Iberia, Marshan", vehicle: "Moto", active: true, kind: "independent", companyName: "", email: "courier@catch-demo.ma", zones: ["Tanger"], courierUserId: demoCourierUser.id, createdAt: daysAgo(20) },
      { id: uid(), name: "Sara Bennani (démo)", phone: "0600000022", city: "Tanger", serviceArea: "Médina, Kasbah, Vieille ville", vehicle: "Voiture", active: true, kind: "independent", companyName: "", email: "", zones: ["Tanger"], createdAt: daysAgo(15) },
    ],
    payments: [], settlements: [], notifications: [], reports: [], questions: [], reviews: [], analytics: [], auditLogs: [], adminInvitations: [],
    qrCampaigns: [], merchantPromotions: [], legalPages: seedLegalPages(daysAgo(2)),
    subscriptionPlans: [
      { id: uid(), name: "Starter", slug: "starter", priceCentsMonthly: 0, billingEnabled: false as const, entitlements: [], commissionPercentOverride: null, active: true, createdAt: daysAgo(60) },
      { id: uid(), name: "Catch Max", slug: "catch-max", priceCentsMonthly: 14900, billingEnabled: false as const, entitlements: ["promotions.unlimited", "analytics.advanced", "sponsored.eligible", "commission.reduced"], commissionPercentOverride: 8, active: true, createdAt: daysAgo(60) },
    ],
    promotions: [{ id: uid(), title: "Lancement Catch à Tanger", description: "Paiement à la livraison disponible partout à Tanger. Livraison offerte dès 500 MAD sur les boutiques participantes (démo).", percent: 0, active: true, createdAt: daysAgo(2) }],
    sessions: [],
    settings: {
      commissionPercent: "12", codSettlementModel: "B",
      deliveryFeeTangierCents: "2000", deliveryFeeOtherCents: "3500", freeDeliveryAboveCents: "50000",
      lowStockThreshold: "5", moderationEnabled: "false", currency: "MAD", timezone: "Africa/Casablanca",
      // Organic ranking weights (admin-configurable; defaults reproduce the historical formula). Sponsored placements NEVER feed these.
      rankW_stock: "1", rankW_sales: "0.8", rankW_views: "0.02", rankW_rating: "6", rankW_freshness: "0.5",
      rankW_verified: "12", rankW_topSeller: "8", rankW_fulfilment: "12", rankW_cancellation: "20",
      sponsoredProductIds: "[]",
    },
  };
}
const seedUsers: User[] = [];
