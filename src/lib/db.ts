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

const U = (id: string) => (id.startsWith("/") ? id : "https://images.unsplash.com/" + id + "?auto=format&fit=crop&w=900&q=70");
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
    { id: uid(), ownerUserId: "", name: "Demo — Médina Crafts Tanger", slug: "", type: "producer_creator", category: "Artisanat", description: "Boutique de démonstration : céramiques, tapis et artisanat de la médina de Tanger. Données de test pré-lancement.", city: "Tanger", district: "Médina", address: "12, rue de la Kasbah (DEMO)", phone: "0600000010", email: "medina@catch-demo.ma", openingHours: "Lun–Sam 9h–19h", returnPolicy: "Retour sous 7 jours pour tout produit défectueux (démo).", deliveryMethods: ["pickup", "courier", "merchant_delivery"], verificationStatus: "verified", labels: ["store_verified"], status: "active", qrCode: "DEMO-MEDINA", isDemo: true, createdAt: daysAgo(45), cover: U("/img/covers/medina-crafts-tanger.jpg") },
    { id: uid(), ownerUserId: "", name: "Demo — Tech Tangier", slug: "", type: "physical_store", category: "Électronique", description: "Boutique de démonstration : électronique et accessoires à Tanger. Données de test pré-lancement.", city: "Tanger", district: "Centre-ville", address: "45, avenue Pasteur (DEMO)", phone: "0600000011", email: "tech@catch-demo.ma", openingHours: "Tous les jours 9h–21h", returnPolicy: "Retour sous 14 jours, garantie magasin (démo).", deliveryMethods: ["pickup", "courier", "third_party"], verificationStatus: "verified", labels: ["store_verified", "brand_verified"], status: "active", qrCode: "DEMO-TECH", isDemo: true, createdAt: daysAgo(40), cover: U("/img/covers/tech-tangier.jpg") },
    { id: uid(), ownerUserId: "", name: "Demo — Argan & Terroir", slug: "", type: "producer_creator", category: "Terroir & cosmétique", description: "Boutique de démonstration : huile d'argan, miel et produits du terroir marocain. Données de test.", city: "Tanger", district: "Iberia", address: "Rue Ibn Batouta (DEMO)", phone: "0600000012", email: "argan@catch-demo.ma", openingHours: "Lun–Dim 10h–20h", returnPolicy: "Retour sous 7 jours si produit défectueux (démo).", deliveryMethods: ["merchant_delivery", "courier"], verificationStatus: "verified", labels: ["brand_verified"], status: "active", qrCode: "DEMO-ARGAN", isDemo: true, createdAt: daysAgo(30), cover: U("/img/covers/argan-terroir.jpg") },
    { id: uid(), ownerUserId: "", name: "Demo — Mode Tangier", slug: "", type: "online_brand", category: "Mode", description: "Marque de démonstration née sur Instagram : mode et accessoires. Données de test pré-lancement.", city: "Tanger", district: "Centre-ville", address: "Atelier — Tanger (DEMO)", phone: "0600000013", email: "mode@catch-demo.ma", openingHours: "En ligne 24/7", returnPolicy: "Échange sous 10 jours (démo).", deliveryMethods: ["courier", "third_party", "pickup"], verificationStatus: "verified", labels: [], status: "active", qrCode: "DEMO-MODE", isDemo: true, createdAt: daysAgo(5), cover: U("/img/covers/mode-tangier.jpg") },
    { id: uid(), ownerUserId: "", name: "Demo — Dar Casa Casablanca", slug: "", type: "manufacturer", category: "Maison & décoration", description: "Atelier de démonstration : meubles en bois massif et décoration d'intérieur — Casablanca. Données de test pré-lancement.", city: "Casablanca", district: "Maârif", address: "88, boulevard Mohammed V (DEMO)", phone: "0600000014", email: "darcasa@catch-demo.ma", openingHours: "Lun–Sam 9h–19h", returnPolicy: "Retour sous 7 jours si produit défectueux (démo).", deliveryMethods: ["merchant_delivery", "courier", "third_party"], verificationStatus: "verified", labels: ["store_verified"], status: "active", qrCode: "DEMO-DARCASA", isDemo: true, createdAt: daysAgo(20), cover: U("/img/covers/dar-casa-casablanca.jpg") },
    { id: uid(), ownerUserId: "", name: "Demo — Lumière Rabat", slug: "", type: "online_brand", category: "Cosmétique", description: "Marque de démonstration : soins et beauté naturels — Rabat. Données de test pré-lancement.", city: "Rabat", district: "Agdal", address: "Atelier — Rabat (DEMO)", phone: "0600000015", email: "lumiere@catch-demo.ma", openingHours: "En ligne 24/7", returnPolicy: "Échange sous 10 jours (démo).", deliveryMethods: ["courier", "third_party", "pickup"], verificationStatus: "verified", labels: ["brand_verified"], status: "active", qrCode: "DEMO-LUMIERE", isDemo: true, createdAt: daysAgo(12), cover: U("/img/covers/lumiere-rabat.jpg") },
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
  const catImages: Record<string, string> = { "cat-electronics": "/img/categories/electronique.jpg", "cat-fashion": "/img/categories/mode.jpg", "cat-home": "/img/categories/maison.jpg", "cat-beauty": "/img/categories/cosmetique.jpg", "cat-grocery": "/img/categories/terroir.jpg", "cat-crafts": "/img/categories/artisanat.jpg", "cat-electronics-audio": "/img/categories/audio.jpg", "cat-electronics-phones": "/img/categories/telephones.jpg", "cat-fashion-shoes": "/img/categories/chaussures.jpg", "cat-fashion-clothing": "/img/categories/vetements.jpg", "cat-home-deco": "/img/categories/decoration.jpg", "cat-beauty-parfum": "/img/categories/parfums-soins.jpg", "cat-grocery-epices": "/img/categories/epices.jpg", "cat-crafts-ceramique": "/img/categories/ceramique-table.jpg" };
  categories.forEach((c) => { const im = catImages[c.id]; if (im) c.image = U(im); });
  const P = (merchantId: string, name: string, cat: string, brand: string, priceDh: number, img: string, opts: Partial<Product> = {}, variants: Product["variants"] = [{ id: uid(), name: "Standard", sku: "", priceDeltaCents: 0, stock: 20 }]): Product => ({
    id: uid(), merchantId, name, description: opts.description || "Produit de démonstration — fiche de test pré-lancement Catch.", categoryId: cat, brand,
    priceCents: Math.round(priceDh * 100), compareAtCents: opts.compareAtCents, images: [U(img)], variants: variants.map((v, i) => ({ ...v, sku: v.sku || ("SKU-" + uid().slice(0, 6) + "-" + i) })),
    sku: "SKU-" + name.slice(0, 3).toUpperCase(), status: "active", isDemo: true, specs: "Démonstration — spécifications de test.", views: 0, salesCount: 0, ratingSum: 0, ratingCount: 0, createdAt: daysAgo(3), ...opts,
  });
  const [medina, tech, argan, mode] = merchants;
  const darCasa = merchants[4];
  const lumiere = merchants[5];
  const products: Product[] = [
    P(tech.id, "Casque audio sans fil (démo)", "cat-electronics-audio", "TechTangier", 349, "/img/products/casque-audio-sans-fil.jpg", { compareAtCents: 44900, featured: true, slug: "casque-audio-sans-fil", shortDescription: "Casque Bluetooth à réduction de bruit, 30 h d'autonomie (démo).", keywords: ["casque", "bluetooth", "audio", "sans fil"], tags: ["audio", "musique"], lowStockThreshold: 5, gallery: [{ url: U("/img/products/casque-audio-sans-fil.jpg"), alt: "Casque audio sans fil — vue principale (démo)", colorName: "Noir" }, { url: U("/img/products/casque-audio-sans-fil.jpg"), alt: "Casque audio sans fil — autre angle (démo)", colorName: "Blanc" }], attributes: { garantie: "1 an magasin (démo)" } }, [{ id: uid(), name: "Noir", sku: "", priceDeltaCents: 0, stock: 14, colorName: "Noir", colorHex: "#1A1A1A" }, { id: uid(), name: "Blanc", sku: "", priceDeltaCents: 0, stock: 3, colorName: "Blanc", colorHex: "#FFFFFF" }]),
    P(tech.id, "Smartphone 128 Go (démo)", "cat-electronics", "TechTangier", 2499, "/img/products/p49z8zvnmy4r4e2h.jpg", { featured: true }),
    P(tech.id, "Clavier mécanique (démo)", "cat-electronics", "KeyPro Démo", 429, "/img/products/j0hwglm1my4r4e2h.jpg"),
    P(mode.id, "Sneakers urbaines (démo)", "cat-fashion-shoes", "ModeTangier", 599, "/img/products/sneakers-urbaines.jpg", { featured: true, merchantId: mode.id, slug: "sneakers-urbaines", shortDescription: "Sneakers urbaines en cuir, semelle confort (démo).", keywords: ["sneakers", "chaussures", "urbain"], lowStockThreshold: 3, attributes: { matiere: "Cuir (démo)" } }, [{ id: uid(), name: "Rouge · 41", sku: "", priceDeltaCents: 0, stock: 6, size: "41", colorName: "Rouge", colorHex: "#C0392B" }, { id: uid(), name: "Rouge · 42", sku: "", priceDeltaCents: 0, stock: 4, size: "42", colorName: "Rouge", colorHex: "#C0392B" }, { id: uid(), name: "Rouge · 43", sku: "", priceDeltaCents: 0, stock: 0, size: "43", colorName: "Rouge", colorHex: "#C0392B" }]),
    P(mode.id, "Sac à dos cuir végétal (démo)", "cat-fashion", "ModeTangier", 479, "/img/products/12bc2qfnmy4r4e2i.jpg"),
    P(mode.id, "Montre classique (démo)", "cat-fashion", "ModeTangier", 899, "/img/products/yssgxfdemy4r4e2i.jpg"),
    P(mode.id, "Lunettes de soleil (démo)", "cat-fashion", "ModeTangier", 199, "/img/products/guhv13khmy4r4e2i.jpg"),
    P(medina.id, "Plat en céramique de Tanger (démo)", "cat-crafts-ceramique", "Médina Crafts", 180, "/img/products/plat-ceramique-tanger.jpg", { featured: true, slug: "plat-ceramique-tanger", keywords: ["céramique", "artisanal", "tanger", "plat"], attributes: { materiau: "Argile émaillée (démo)", faitMain: "Oui (démo)" } }),
    P(medina.id, "Tapis berbère tissé main (démo)", "cat-crafts", "Médina Crafts", 1250, "/img/products/f3sy68qmmy4r4e2i.jpg"),
    P(medina.id, "Lampe artisanale en métal (démo)", "cat-home", "Médina Crafts", 320, "/img/products/7wdzagyfmy4r4e2i.jpg"),
    P(medina.id, "Fauteuil lounge (démo)", "cat-home", "Médina Crafts", 1450, "/img/products/ufn9i108my4r4e2i.jpg"),
    P(argan.id, "Huile d'argan pure 100 ml (démo)", "cat-beauty", "Argan Terroir", 149, "/img/products/scmzlbsbmy4r4e2i.jpg", { featured: true }),
    P(argan.id, "Miel d'oranger 500 g (démo)", "cat-grocery", "Argan Terroir", 95, "/img/products/q8b771p0my4r4e2i.jpg"),
    P(argan.id, "Café arabica moulu 250 g (démo)", "cat-grocery", "Argan Terroir", 85, "/img/products/pi564abomy4r4e2i.jpg"),
    P(argan.id, "Huile d'olive extra vierge 1 L (démo)", "cat-grocery", "Argan Terroir", 120, "/img/products/d1l0ve2dmy4r4e2i.jpg"),
    P(argan.id, "Parfum boisé 50 ml (démo)", "cat-beauty-parfum", "Argan Terroir", 260, "/img/products/parfum-boise-50ml.jpg", { slug: "parfum-boise-50ml", keywords: ["parfum", "boisé", "50 ml"], attributes: { volume: "50 ml" } }),
    P(tech.id, "Casque Bluetooth réduction de bruit", "cat-electronics-audio", "TechTangier", 319, "/img/products/casque-bluetooth-reduction-de-bruit.jpg", { featured: true, slug: "casque-bluetooth-reduction-de-bruit", shortDescription: "Casque Bluetooth réduction de bruit — chez Tech Tangier, livraison rapide (démo).", keywords: ["electronique", "audio", "catch", "maroc"], salesCount: 100, views: 682, createdAt: daysAgo(25) }),
    P(tech.id, "Écouteurs True Wireless sans fil", "cat-electronics-audio", "TechTangier", 259, "/img/products/ecouteurs-true-wireless-sans-fil.jpg", { slug: "ecouteurs-true-wireless-sans-fil", shortDescription: "Écouteurs True Wireless sans fil — chez Tech Tangier, livraison rapide (démo).", keywords: ["electronique", "audio", "catch", "maroc"], salesCount: 121, views: 820, ratingSum: 59, ratingCount: 12, createdAt: daysAgo(2) }),
    P(tech.id, "Enceinte Bluetooth portable", "cat-electronics-audio", "TechTangier", 579, "/img/products/enceinte-bluetooth-portable.jpg", { slug: "enceinte-bluetooth-portable", shortDescription: "Enceinte Bluetooth portable — chez Tech Tangier, livraison rapide (démo).", keywords: ["electronique", "audio", "catch", "maroc"], salesCount: 71, views: 126, ratingSum: 76, ratingCount: 20, createdAt: daysAgo(50) }),
    P(tech.id, "Barre de son TV 2.1", "cat-electronics-audio", "TechTangier", 729, "/img/products/barre-de-son-tv-2-1.jpg", { slug: "barre-de-son-tv-2-1", shortDescription: "Barre de son TV 2.1 — chez Tech Tangier, livraison rapide (démo).", keywords: ["electronique", "audio", "catch", "maroc"], salesCount: 56, views: 565, ratingSum: 8, ratingCount: 2, createdAt: daysAgo(33) }),
    P(tech.id, "Casque gaming filaire RGB", "cat-electronics-audio", "TechTangier", 699, "/img/products/casque-gaming-filaire-rgb.jpg", { compareAtCents: 87900, slug: "casque-gaming-filaire-rgb", shortDescription: "Casque gaming filaire RGB — chez Tech Tangier, livraison rapide (démo).", keywords: ["electronique", "audio", "catch", "maroc"], salesCount: 2, views: 715, ratingSum: 9, ratingCount: 2, createdAt: daysAgo(18) }),
    P(tech.id, "Smartphone 256 Go AMOLED", "cat-electronics-phones", "TechTangier", 129, "/img/products/smartphone-256-go-amoled.jpg", { slug: "smartphone-256-go-amoled", shortDescription: "Smartphone 256 Go AMOLED — chez Tech Tangier, livraison rapide (démo).", keywords: ["electronique", "telephones", "catch", "maroc"], salesCount: 92, views: 250, createdAt: daysAgo(9) }),
    P(tech.id, "Chargeur rapide 65 W USB-C", "cat-electronics-phones", "TechTangier", 3009, "/img/products/chargeur-rapide-65-w-usb-c.jpg", { slug: "chargeur-rapide-65-w-usb-c", shortDescription: "Chargeur rapide 65 W USB-C — chez Tech Tangier, livraison rapide (démo).", keywords: ["electronique", "telephones", "catch", "maroc"], salesCount: 76, views: 665, createdAt: daysAgo(37) }),
    P(tech.id, "Batterie externe 20000 mAh", "cat-electronics-phones", "TechTangier", 2489, "/img/products/batterie-externe-20000-mah.jpg", { slug: "batterie-externe-20000-mah", shortDescription: "Batterie externe 20000 mAh — chez Tech Tangier, livraison rapide (démo).", keywords: ["electronique", "telephones", "catch", "maroc"], salesCount: 7, views: 884, ratingSum: 9, ratingCount: 2, createdAt: daysAgo(44) }),
    P(tech.id, "Coque antichoc transparente", "cat-electronics-phones", "TechTangier", 2359, "/img/products/coque-antichoc-transparente.jpg", { compareAtCents: 295900, slug: "coque-antichoc-transparente", shortDescription: "Coque antichoc transparente — chez Tech Tangier, livraison rapide (démo).", keywords: ["electronique", "telephones", "catch", "maroc"], salesCount: 113, views: 148, ratingSum: 20, ratingCount: 5, createdAt: daysAgo(14) }),
    P(tech.id, "Protection écran verre trempé", "cat-electronics-phones", "TechTangier", 1349, "/img/products/protection-ecran-verre-trempe.jpg", { slug: "protection-ecran-verre-trempe", shortDescription: "Protection écran verre trempé — chez Tech Tangier, livraison rapide (démo).", keywords: ["electronique", "telephones", "catch", "maroc"], salesCount: 95, views: 382, createdAt: daysAgo(47) }),
    P(tech.id, "Câble USB-C tressé 2 m", "cat-electronics-phones", "TechTangier", 2719, "/img/products/cable-usb-c-tresse-2-m.jpg", { compareAtCents: 340900, slug: "cable-usb-c-tresse-2-m", shortDescription: "Câble USB-C tressé 2 m — chez Tech Tangier, livraison rapide (démo).", keywords: ["electronique", "telephones", "catch", "maroc"], salesCount: 88, views: 156, ratingSum: 30, ratingCount: 8, createdAt: daysAgo(31) }),
    P(tech.id, "Ordinateur portable 15,6 pouces", "cat-electronics", "TechTangier", 379, "/img/products/ordinateur-portable-15-6-pouces.jpg", { slug: "ordinateur-portable-15-6-pouces", shortDescription: "Ordinateur portable 15,6 pouces — chez Tech Tangier, livraison rapide (démo).", keywords: ["electronique", "electronique", "catch", "maroc"], salesCount: 55, views: 508, ratingSum: 20, ratingCount: 5, createdAt: daysAgo(12) }),
    P(tech.id, "Montre connectée GPS sport", "cat-electronics", "TechTangier", 899, "/img/products/montre-connectee-gps-sport.jpg", { slug: "montre-connectee-gps-sport", shortDescription: "Montre connectée GPS sport — chez Tech Tangier, livraison rapide (démo).", keywords: ["electronique", "electronique", "catch", "maroc"], salesCount: 19, views: 259, createdAt: daysAgo(44) }),
    P(tech.id, "Appareil photo instantané rétro", "cat-electronics", "TechTangier", 4549, "/img/products/appareil-photo-instantane-retro.jpg", { compareAtCents: 569900, slug: "appareil-photo-instantane-retro", shortDescription: "Appareil photo instantané rétro — chez Tech Tangier, livraison rapide (démo).", keywords: ["electronique", "electronique", "catch", "maroc"], salesCount: 4, views: 359, ratingSum: 9, ratingCount: 2, createdAt: daysAgo(29) }),
    P(mode.id, "Baskets running légères", "cat-fashion-shoes", "ModeTangier", 379, "/img/products/baskets-running-legeres.jpg", { slug: "baskets-running-legeres", shortDescription: "Baskets running légères — chez Mode Tangier, livraison rapide (démo).", keywords: ["mode", "chaussures", "catch", "maroc"], salesCount: 40, views: 123, ratingSum: 38, ratingCount: 8, createdAt: daysAgo(21) }),
    P(mode.id, "Sneakers cuir premium", "cat-fashion-shoes", "ModeTangier", 729, "/img/products/sneakers-cuir-premium.jpg", { slug: "sneakers-cuir-premium", shortDescription: "Sneakers cuir premium — chez Mode Tangier, livraison rapide (démo).", keywords: ["mode", "chaussures", "catch", "maroc"], salesCount: 2, views: 147, createdAt: daysAgo(36) }),
    P(mode.id, "Chaussures de ville élégantes", "cat-fashion-shoes", "ModeTangier", 1249, "/img/products/chaussures-de-ville-elegantes.jpg", { compareAtCents: 156900, slug: "chaussures-de-ville-elegantes", shortDescription: "Chaussures de ville élégantes — chez Mode Tangier, livraison rapide (démo).", keywords: ["mode", "chaussures", "catch", "maroc"], salesCount: 70, views: 437, ratingSum: 20, ratingCount: 5, createdAt: daysAgo(2) }),
    P(mode.id, "Sandales été confort", "cat-fashion-shoes", "ModeTangier", 389, "/img/products/sandales-ete-confort.jpg", { slug: "sandales-ete-confort", shortDescription: "Sandales été confort — chez Mode Tangier, livraison rapide (démo).", keywords: ["mode", "chaussures", "catch", "maroc"], salesCount: 115, views: 449, ratingSum: 37, ratingCount: 8, createdAt: daysAgo(49) }),
    P(mode.id, "Bottines cuir véritable", "cat-fashion-shoes", "ModeTangier", 639, "/img/products/bottines-cuir-veritable.jpg", { compareAtCents: 80900, slug: "bottines-cuir-veritable", shortDescription: "Bottines cuir véritable — chez Mode Tangier, livraison rapide (démo).", keywords: ["mode", "chaussures", "catch", "maroc"], salesCount: 20, views: 272, createdAt: daysAgo(25) }),
    P(mode.id, "T-shirt coton biologique", "cat-fashion-clothing", "ModeTangier", 349, "/img/products/t-shirt-coton-biologique.jpg", { slug: "t-shirt-coton-biologique", shortDescription: "T-shirt coton biologique — chez Mode Tangier, livraison rapide (démo).", keywords: ["mode", "vetements", "catch", "maroc"], salesCount: 0, views: 156, ratingSum: 34, ratingCount: 8, createdAt: daysAgo(16) }),
    P(mode.id, "Veste en jean stretch", "cat-fashion-clothing", "ModeTangier", 659, "/img/products/veste-en-jean-stretch.jpg", { slug: "veste-en-jean-stretch", shortDescription: "Veste en jean stretch — chez Mode Tangier, livraison rapide (démo).", keywords: ["mode", "vetements", "catch", "maroc"], salesCount: 64, views: 581, ratingSum: 23, ratingCount: 5, createdAt: daysAgo(15) }),
    P(mode.id, "Robe d'été fluide", "cat-fashion-clothing", "ModeTangier", 609, "/img/products/robe-d-ete-fluide.jpg", { slug: "robe-d-ete-fluide", shortDescription: "Robe d'été fluide — chez Mode Tangier, livraison rapide (démo).", keywords: ["mode", "vetements", "catch", "maroc"], salesCount: 17, views: 215, createdAt: daysAgo(21) }),
    P(mode.id, "Pantalon chino slim", "cat-fashion-clothing", "ModeTangier", 689, "/img/products/pantalon-chino-slim.jpg", { slug: "pantalon-chino-slim", shortDescription: "Pantalon chino slim — chez Mode Tangier, livraison rapide (démo).", keywords: ["mode", "vetements", "catch", "maroc"], salesCount: 0, views: 506, ratingSum: 86, ratingCount: 20, createdAt: daysAgo(3) }),
    P(mode.id, "Pull maille fine col rond", "cat-fashion-clothing", "ModeTangier", 629, "/img/products/pull-maille-fine-col-rond.jpg", { compareAtCents: 79900, slug: "pull-maille-fine-col-rond", shortDescription: "Pull maille fine col rond — chez Mode Tangier, livraison rapide (démo).", keywords: ["mode", "vetements", "catch", "maroc"], salesCount: 58, views: 543, ratingSum: 9, ratingCount: 2, createdAt: daysAgo(44) }),
    P(mode.id, "Chemise lin manches longues", "cat-fashion-clothing", "ModeTangier", 189, "/img/products/chemise-lin-manches-longues.jpg", { slug: "chemise-lin-manches-longues", shortDescription: "Chemise lin manches longues — chez Mode Tangier, livraison rapide (démo).", keywords: ["mode", "vetements", "catch", "maroc"], salesCount: 0, views: 856, ratingSum: 8, ratingCount: 2, createdAt: daysAgo(9) }),
    P(mode.id, "Sac bandoulière cuir", "cat-fashion", "ModeTangier", 719, "/img/products/sac-bandouliere-cuir.jpg", { slug: "sac-bandouliere-cuir", shortDescription: "Sac bandoulière cuir — chez Mode Tangier, livraison rapide (démo).", keywords: ["mode", "mode", "catch", "maroc"], salesCount: 15, views: 104, ratingSum: 55, ratingCount: 12, createdAt: daysAgo(55) }),
    P(mode.id, "Montre minimaliste quartz", "cat-fashion", "ModeTangier", 1449, "/img/products/montre-minimaliste-quartz.jpg", { compareAtCents: 181900, featured: true, slug: "montre-minimaliste-quartz", shortDescription: "Montre minimaliste quartz — chez Mode Tangier, livraison rapide (démo).", keywords: ["mode", "mode", "catch", "maroc"], salesCount: 74, views: 174, ratingSum: 34, ratingCount: 8, createdAt: daysAgo(6) }),
    P(darCasa.id, "Vase céramique artisanale", "cat-home-deco", "Dar Casa", 1819, "/img/products/vase-ceramique-artisanale.jpg", { compareAtCents: 227900, slug: "vase-ceramique-artisanale", shortDescription: "Vase céramique artisanale — chez Dar Casa, livraison rapide (démo).", keywords: ["maison", "decoration", "catch", "maroc"], salesCount: 43, views: 882, ratingSum: 47, ratingCount: 12, createdAt: daysAgo(27) }),
    P(medina.id, "Lampe de chevet tactile", "cat-home-deco", "Médina Crafts", 1469, "/img/products/lampe-de-chevet-tactile.jpg", { compareAtCents: 184900, slug: "lampe-de-chevet-tactile", shortDescription: "Lampe de chevet tactile — chez Médina Crafts, livraison rapide (démo).", keywords: ["maison", "decoration", "catch", "maroc"], salesCount: 16, views: 279, ratingSum: 20, ratingCount: 5, createdAt: daysAgo(30) }),
    P(darCasa.id, "Miroir mural doré rond", "cat-home-deco", "Dar Casa", 1079, "/img/products/miroir-mural-dore-rond.jpg", { compareAtCents: 135900, slug: "miroir-mural-dore-rond", shortDescription: "Miroir mural doré rond — chez Dar Casa, livraison rapide (démo).", keywords: ["maison", "decoration", "catch", "maroc"], salesCount: 57, views: 533, ratingSum: 78, ratingCount: 20, createdAt: daysAgo(41) }),
    P(medina.id, "Tapis berbère tissé main", "cat-home-deco", "Médina Crafts", 429, "/img/products/tapis-berbere-tisse-main.jpg", { slug: "tapis-berbere-tisse-main", shortDescription: "Tapis berbère tissé main — chez Médina Crafts, livraison rapide (démo).", keywords: ["maison", "decoration", "catch", "maroc"], salesCount: 79, views: 444, ratingSum: 54, ratingCount: 12, createdAt: daysAgo(45) }),
    P(darCasa.id, "Coussins lin lavé (lot de 2)", "cat-home-deco", "Dar Casa", 499, "/img/products/coussins-lin-lave-lot-de-2.jpg", { compareAtCents: 62900, slug: "coussins-lin-lave-lot-de-2", shortDescription: "Coussins lin lavé (lot de 2) — chez Dar Casa, livraison rapide (démo).", keywords: ["maison", "decoration", "catch", "maroc"], salesCount: 63, views: 440, ratingSum: 49, ratingCount: 12, createdAt: daysAgo(49) }),
    P(medina.id, "Bougie parfumée artisanale", "cat-home-deco", "Médina Crafts", 1889, "/img/products/bougie-parfumee-artisanale.jpg", { slug: "bougie-parfumee-artisanale", shortDescription: "Bougie parfumée artisanale — chez Médina Crafts, livraison rapide (démo).", keywords: ["maison", "decoration", "catch", "maroc"], salesCount: 20, views: 622, ratingSum: 88, ratingCount: 20, createdAt: daysAgo(20) }),
    P(darCasa.id, "Fauteuil relax en tissu", "cat-home", "Dar Casa", 2449, "/img/products/fauteuil-relax-en-tissu.jpg", { slug: "fauteuil-relax-en-tissu", shortDescription: "Fauteuil relax en tissu — chez Dar Casa, livraison rapide (démo).", keywords: ["maison", "maison", "catch", "maroc"], salesCount: 29, views: 853, createdAt: daysAgo(40) }),
    P(darCasa.id, "Table basse bois massif", "cat-home", "Dar Casa", 3669, "/img/products/table-basse-bois-massif.jpg", { slug: "table-basse-bois-massif", shortDescription: "Table basse bois massif — chez Dar Casa, livraison rapide (démo).", keywords: ["maison", "maison", "catch", "maroc"], salesCount: 95, views: 696, createdAt: daysAgo(21) }),
    P(darCasa.id, "Étagère murale modulable", "cat-home", "Dar Casa", 5699, "/img/products/etagere-murale-modulable.jpg", { compareAtCents: 712900, slug: "etagere-murale-modulable", shortDescription: "Étagère murale modulable — chez Dar Casa, livraison rapide (démo).", keywords: ["maison", "maison", "catch", "maroc"], salesCount: 71, views: 699, ratingSum: 52, ratingCount: 12, createdAt: daysAgo(2) }),
    P(argan.id, "Parfum oriental 100 ml", "cat-beauty-parfum", "Argan Terroir", 1139, "/img/products/parfum-oriental-100-ml.jpg", { compareAtCents: 142900, slug: "parfum-oriental-100-ml", shortDescription: "Parfum oriental 100 ml — chez Argan & Terroir, livraison rapide (démo).", keywords: ["cosmetique", "parfums-soins", "catch", "maroc"], salesCount: 78, views: 777, ratingSum: 8, ratingCount: 2, createdAt: daysAgo(6) }),
    P(lumiere.id, "Huile d'argan pure bio", "cat-beauty-parfum", "Lumière Rabat", 689, "/img/products/huile-d-argan-pure-bio.jpg", { compareAtCents: 86900, featured: true, slug: "huile-d-argan-pure-bio", shortDescription: "Huile d'argan pure bio — chez Lumière Rabat, livraison rapide (démo).", keywords: ["cosmetique", "parfums-soins", "catch", "maroc"], salesCount: 39, views: 351, ratingSum: 98, ratingCount: 20, createdAt: daysAgo(6) }),
    P(argan.id, "Crème hydratante visage", "cat-beauty-parfum", "Argan Terroir", 319, "/img/products/creme-hydratante-visage.jpg", { slug: "creme-hydratante-visage", shortDescription: "Crème hydratante visage — chez Argan & Terroir, livraison rapide (démo).", keywords: ["cosmetique", "parfums-soins", "catch", "maroc"], salesCount: 131, views: 111, ratingSum: 12, ratingCount: 3, createdAt: daysAgo(54) }),
    P(lumiere.id, "Sérum vitamine C éclat", "cat-beauty-parfum", "Lumière Rabat", 1029, "/img/products/serum-vitamine-c-eclat.jpg", { featured: true, slug: "serum-vitamine-c-eclat", shortDescription: "Sérum vitamine C éclat — chez Lumière Rabat, livraison rapide (démo).", keywords: ["cosmetique", "parfums-soins", "catch", "maroc"], salesCount: 0, views: 304, ratingSum: 32, ratingCount: 8, createdAt: daysAgo(3) }),
    P(argan.id, "Masque capillaire nourrissant", "cat-beauty-parfum", "Argan Terroir", 499, "/img/products/masque-capillaire-nourrissant.jpg", { featured: true, slug: "masque-capillaire-nourrissant", shortDescription: "Masque capillaire nourrissant — chez Argan & Terroir, livraison rapide (démo).", keywords: ["cosmetique", "parfums-soins", "catch", "maroc"], salesCount: 82, views: 549, ratingSum: 55, ratingCount: 12, createdAt: daysAgo(38) }),
    P(lumiere.id, "Palette maquillage professionnelle", "cat-beauty", "Lumière Rabat", 589, "/img/products/palette-maquillage-professionnelle.jpg", { compareAtCents: 74900, slug: "palette-maquillage-professionnelle", shortDescription: "Palette maquillage professionnelle — chez Lumière Rabat, livraison rapide (démo).", keywords: ["cosmetique", "cosmetique", "catch", "maroc"], salesCount: 138, views: 697, createdAt: daysAgo(3) }),
    P(argan.id, "Rouge à lèvres longue tenue", "cat-beauty", "Argan Terroir", 189, "/img/products/rouge-a-levres-longue-tenue.jpg", { compareAtCents: 24900, slug: "rouge-a-levres-longue-tenue", shortDescription: "Rouge à lèvres longue tenue — chez Argan & Terroir, livraison rapide (démo).", keywords: ["cosmetique", "cosmetique", "catch", "maroc"], salesCount: 42, views: 598, createdAt: daysAgo(4) }),
    P(lumiere.id, "Fond de teint fini naturel", "cat-beauty", "Lumière Rabat", 469, "/img/products/fond-de-teint-fini-naturel.jpg", { slug: "fond-de-teint-fini-naturel", shortDescription: "Fond de teint fini naturel — chez Lumière Rabat, livraison rapide (démo).", keywords: ["cosmetique", "cosmetique", "catch", "maroc"], salesCount: 85, views: 403, ratingSum: 13, ratingCount: 3, createdAt: daysAgo(25) }),
    P(argan.id, "Kit 12 pinceaux maquillage", "cat-beauty", "Argan Terroir", 569, "/img/products/kit-12-pinceaux-maquillage.jpg", { featured: true, slug: "kit-12-pinceaux-maquillage", shortDescription: "Kit 12 pinceaux maquillage — chez Argan & Terroir, livraison rapide (démo).", keywords: ["cosmetique", "cosmetique", "catch", "maroc"], salesCount: 41, views: 815, ratingSum: 14, ratingCount: 3, createdAt: daysAgo(40) }),
    P(argan.id, "Safran pur 5 g", "cat-grocery-epices", "Argan Terroir", 279, "/img/products/safran-pur-5-g.jpg", { slug: "safran-pur-5-g", shortDescription: "Safran pur 5 g — chez Argan & Terroir, livraison rapide (démo).", keywords: ["terroir", "epices", "catch", "maroc"], salesCount: 28, views: 204, ratingSum: 37, ratingCount: 8, createdAt: daysAgo(29) }),
    P(argan.id, "Cumin moulu artisanal", "cat-grocery-epices", "Argan Terroir", 289, "/img/products/cumin-moulu-artisanal.jpg", { featured: true, slug: "cumin-moulu-artisanal", shortDescription: "Cumin moulu artisanal — chez Argan & Terroir, livraison rapide (démo).", keywords: ["terroir", "epices", "catch", "maroc"], salesCount: 17, views: 514, ratingSum: 39, ratingCount: 8, createdAt: daysAgo(54) }),
    P(argan.id, "Ras el-hanout traditionnel", "cat-grocery-epices", "Argan Terroir", 189, "/img/products/ras-el-hanout-traditionnel.jpg", { slug: "ras-el-hanout-traditionnel", shortDescription: "Ras el-hanout traditionnel — chez Argan & Terroir, livraison rapide (démo).", keywords: ["terroir", "epices", "catch", "maroc"], salesCount: 117, views: 46, ratingSum: 20, ratingCount: 5, createdAt: daysAgo(26) }),
    P(argan.id, "Curcuma bio en poudre", "cat-grocery-epices", "Argan Terroir", 39, "/img/products/curcuma-bio-en-poudre.jpg", { slug: "curcuma-bio-en-poudre", shortDescription: "Curcuma bio en poudre — chez Argan & Terroir, livraison rapide (démo).", keywords: ["terroir", "epices", "catch", "maroc"], salesCount: 3, views: 327, ratingSum: 12, ratingCount: 3, createdAt: daysAgo(38) }),
    P(argan.id, "Paprika fumé premium", "cat-grocery-epices", "Argan Terroir", 209, "/img/products/paprika-fume-premium.jpg", { slug: "paprika-fume-premium", shortDescription: "Paprika fumé premium — chez Argan & Terroir, livraison rapide (démo).", keywords: ["terroir", "epices", "catch", "maroc"], salesCount: 30, views: 781, createdAt: daysAgo(0) }),
    P(argan.id, "Cannelle de Ceylan", "cat-grocery-epices", "Argan Terroir", 99, "/img/products/cannelle-de-ceylan.jpg", { compareAtCents: 12900, slug: "cannelle-de-ceylan", shortDescription: "Cannelle de Ceylan — chez Argan & Terroir, livraison rapide (démo).", keywords: ["terroir", "epices", "catch", "maroc"], salesCount: 73, views: 189, createdAt: daysAgo(11) }),
    P(argan.id, "Huile d'argan alimentaire 250 ml", "cat-grocery", "Argan Terroir", 179, "/img/products/huile-d-argan-alimentaire-250-ml.jpg", { compareAtCents: 22900, slug: "huile-d-argan-alimentaire-250-ml", shortDescription: "Huile d'argan alimentaire 250 ml — chez Argan & Terroir, livraison rapide (démo).", keywords: ["terroir", "terroir", "catch", "maroc"], salesCount: 4, views: 353, createdAt: daysAgo(35) }),
    P(argan.id, "Amlou traditionnel amandes 500 g", "cat-grocery", "Argan Terroir", 149, "/img/products/amlou-traditionnel-amandes-500-g.jpg", { slug: "amlou-traditionnel-amandes-500-g", shortDescription: "Amlou traditionnel amandes 500 g — chez Argan & Terroir, livraison rapide (démo).", keywords: ["terroir", "terroir", "catch", "maroc"], salesCount: 3, views: 258, ratingSum: 20, ratingCount: 5, createdAt: daysAgo(54) }),
    P(medina.id, "Assiettes grès émaillé (lot de 4)", "cat-crafts-ceramique", "Médina Crafts", 239, "/img/products/assiettes-gres-emaille-lot-de-4.jpg", { compareAtCents: 30900, slug: "assiettes-gres-emaille-lot-de-4", shortDescription: "Assiettes grès émaillé (lot de 4) — chez Médina Crafts, livraison rapide (démo).", keywords: ["artisanat", "ceramique-table", "catch", "maroc"], salesCount: 77, views: 22, ratingSum: 94, ratingCount: 20, createdAt: daysAgo(50) }),
    P(medina.id, "Bols céramique peints main", "cat-crafts-ceramique", "Médina Crafts", 769, "/img/products/bols-ceramique-peints-main.jpg", { featured: true, slug: "bols-ceramique-peints-main", shortDescription: "Bols céramique peints main — chez Médina Crafts, livraison rapide (démo).", keywords: ["artisanat", "ceramique-table", "catch", "maroc"], salesCount: 52, views: 839, ratingSum: 98, ratingCount: 20, createdAt: daysAgo(24) }),
    P(medina.id, "Service à thé marocain 12 pièces", "cat-crafts-ceramique", "Médina Crafts", 219, "/img/products/service-a-the-marocain-12-pieces.jpg", { compareAtCents: 27900, featured: true, slug: "service-a-the-marocain-12-pieces", shortDescription: "Service à thé marocain 12 pièces — chez Médina Crafts, livraison rapide (démo).", keywords: ["artisanat", "ceramique-table", "catch", "maroc"], salesCount: 79, views: 591, ratingSum: 78, ratingCount: 20, createdAt: daysAgo(9) }),
    P(medina.id, "Plat à tajine terre cuite", "cat-crafts-ceramique", "Médina Crafts", 149, "/img/products/plat-a-tajine-terre-cuite.jpg", { slug: "plat-a-tajine-terre-cuite", shortDescription: "Plat à tajine terre cuite — chez Médina Crafts, livraison rapide (démo).", keywords: ["artisanat", "ceramique-table", "catch", "maroc"], salesCount: 0, views: 281, ratingSum: 23, ratingCount: 5, createdAt: daysAgo(42) }),
    P(medina.id, "Tasses porcelaine fines", "cat-crafts-ceramique", "Médina Crafts", 169, "/img/products/tasses-porcelaine-fines.jpg", { slug: "tasses-porcelaine-fines", shortDescription: "Tasses porcelaine fines — chez Médina Crafts, livraison rapide (démo).", keywords: ["artisanat", "ceramique-table", "catch", "maroc"], salesCount: 137, views: 354, ratingSum: 56, ratingCount: 12, createdAt: daysAgo(20) }),
    P(medina.id, "Pouf en cuir brodé", "cat-crafts", "Médina Crafts", 489, "/img/products/pouf-en-cuir-brode.jpg", { compareAtCents: 61900, slug: "pouf-en-cuir-brode", shortDescription: "Pouf en cuir brodé — chez Médina Crafts, livraison rapide (démo).", keywords: ["artisanat", "artisanat", "catch", "maroc"], salesCount: 12, views: 280, createdAt: daysAgo(21) }),
    P(medina.id, "Plateau métal gravé main", "cat-crafts", "Médina Crafts", 239, "/img/products/plateau-metal-grave-main.jpg", { slug: "plateau-metal-grave-main", shortDescription: "Plateau métal gravé main — chez Médina Crafts, livraison rapide (démo).", keywords: ["artisanat", "artisanat", "catch", "maroc"], salesCount: 13, views: 24, ratingSum: 88, ratingCount: 20, createdAt: daysAgo(55) }),
    P(medina.id, "Panier paille tressée", "cat-crafts", "Médina Crafts", 1189, "/img/products/panier-paille-tressee.jpg", { slug: "panier-paille-tressee", shortDescription: "Panier paille tressée — chez Médina Crafts, livraison rapide (démo).", keywords: ["artisanat", "artisanat", "catch", "maroc"], salesCount: 97, views: 433, ratingSum: 53, ratingCount: 12, createdAt: daysAgo(31) }),
    P(medina.id, "Lampe cuivre martelé", "cat-crafts", "Médina Crafts", 1469, "/img/products/lampe-cuivre-martele.jpg", { slug: "lampe-cuivre-martele", shortDescription: "Lampe cuivre martelé — chez Médina Crafts, livraison rapide (démo).", keywords: ["artisanat", "artisanat", "catch", "maroc"], salesCount: 45, views: 142, ratingSum: 56, ratingCount: 12, createdAt: daysAgo(37) }),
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
