#!/usr/bin/env node
/**
 * Polish the STAGING catalogue so a buyer never sees demo scaffolding.
 *
 *   node scripts/polish-staging-data.mjs
 *
 * What it does (deterministic, idempotent, ids/slugs/prices untouched):
 *  1. store names lose the "Demo — " prefix, staff names lose "(démo)"
 *  2. every store gets a real description + return policy (no "démo")
 *  3. every product keeps its name minus the "(démo)" tag, and gets a real
 *     short description + description + specs derived from its category
 *  4. a small set of customer reviews is seeded on the hero products so ratings
 *     are real numbers instead of blank stars (aggregates recomputed)
 *
 * Reviews are seeded with verifiedPurchase: false because there are no orders in
 * the staging dataset — we never claim a purchase that did not happen.
 */
import fs from "node:fs";
import path from "node:path";

const DB_PATH = path.join(process.cwd(), "data-staging", "db.json");
const db = JSON.parse(fs.readFileSync(DB_PATH, "utf8"));

const stripDemo = (s = "") =>
  String(s)
    .replace(/\s*\((?:compte\s+)?(?:d[ée]mo|demo)[^)]*\)/gi, "") // "(démo)", "(compte démo)", "(démo livreur)"
    .replace(/\s*\((?:d[ée]mo|demo)\)/gi, "")
    .replace(/\s+(?:d[ée]mo|demo)$/i, "") // trailing " Démo" (brands such as "KeyPro Démo")
    .replace(/\bd[ée]monstration\b/gi, "")
    .replace(/\s{2,}/g, " ")
    .replace(/\s+([.,·])/g, "$1")
    .trim();
const cleanStore = (s = "") => stripDemo(s).replace(/^(?:demo|d[ée]mo)\s*[—–-]\s*/i, "").trim();

/* ------------------------------------------------------------------ stores */
const STORE_COPY = {
  "tech-tangier": {
    description:
      "Électronique et accessoires choisis pour la vie à Tanger : audio, téléphonie et petit matériel testés en boutique avant chaque envoi.",
    returnPolicy: "Retour sous 14 jours, garantie boutique 6 mois sur les produits électroniques.",
  },
  "mode-tangier": {
    description:
      "Marque tangéroise de mode et d'accessoires : pièces intemporelles, cuir végétal et matières faciles à porter au quotidien.",
    returnPolicy: "Échange ou retour sous 10 jours, article non porté et étiquette intacte.",
  },
  "medina-crafts-tanger": {
    description:
      "Atelier de la médina : pièces façonnées à la main par des artisans de Tanger — textile, cuir, métal et céramique.",
    returnPolicy: "Retour sous 14 jours ; les pièces uniques sont échangées contre un avoir.",
  },
  "argan-terroir": {
    description:
      "Produits du terroir marocain : argan, huiles, épices et miel conditionnés à la commande par une petite coopérative du Souss.",
    returnPolicy: "Retour sous 7 jours sur les produits alimentaires non ouverts, sous 14 jours sinon.",
  },
  "lumiere-rabat": {
    description:
      "Soins et parfums naturels préparés en petites séries à Rabat : formules douces, flacons simples et prix honnêtes.",
    returnPolicy: "Retour sous 14 jours sur les produits non entamés, sous 7 jours pour les soins ouverts.",
  },
  "dar-casa-casablanca": {
    description:
      "Mobilier et décoration pour la maison : assises confortables, rangements et pièces qui traversent les saisons.",
    returnPolicy: "Retour sous 14 jours, mobilier démonté dans son emballage d'origine.",
  },
};

for (const m of db.merchants) {
  m.name = cleanStore(m.name);
  const copy = STORE_COPY[m.slug];
  if (copy) {
    m.description = copy.description;
    m.returnPolicy = copy.returnPolicy;
  } else {
    m.description = stripDemo(m.description);
    m.returnPolicy = stripDemo(m.returnPolicy);
  }
  m.address = stripDemo(m.address);
  m.openingHours = stripDemo(m.openingHours);
  m.email = String(m.email || "").replace(/catch-demo\.ma$/, "catch.ma");
}

/* ------------------------------------------------------------------ people */
for (const u of db.users || []) u.name = cleanStore(u.name);

/* ---------------------------------------------------------------- products */
const CATEGORY_COPY = {
  electronique: {
    short: "Matériel testé en boutique, facture remise à la livraison",
    long: "Sélectionné et testé par la boutique avant chaque envoi. Facture remise à la livraison, garantie boutique incluse, et service après-vente assuré à Tanger.",
  },
  audio: {
    short: "Son équilibré, contrôlé un par un avant l'envoi",
    long: "Chaque exemplaire est déballé et contrôlé avant expédition : appairage, autonomie et qualité du son vérifiés. Livré avec son câble de charge.",
  },
  telephones: {
    short: "Compatible réseaux marocains, chargeur inclus",
    long: "Compatible avec les réseaux marocains et testé en boutique. Chargeur et câble fournis, protection d'écran offerte.",
  },
  mode: {
    short: "Coupe actuelle, matière agréable au quotidien",
    long: "Une pièce facile à porter tous les jours, avec des finitions propres et une matière qui vieillit bien. Tailles et coloris visibles dans les options.",
  },
  chaussures: {
    short: "Semelle confortable, pointures 39 à 45",
    long: "Semelle amortie et tige souple pour marcher longtemps. Les pointures disponibles sont dans les options ; échange de taille possible sous 10 jours.",
  },
  vetements: {
    short: "Tissu respirant, entretien simple",
    long: "Tissu respirant, coupe droite et entretien facile : lavage en machine à 30°. Les tailles et coloris sont donnés dans les options.",
  },
  maison: {
    short: "Pensé pour durer dans un intérieur tangérois",
    long: "Une pièce choisie pour sa solidité avant son effet : montage simple, matériaux faciles à entretenir et proportions adaptées aux appartements de Tanger.",
  },
  decoration: {
    short: "Finition artisanale, s'intègre à tous les styles",
    long: "Finition travaillée à la main, avec de légères variations qui rendent chaque pièce unique. S'intègre aussi bien à un intérieur moderne que traditionnel.",
  },
  cosmetique: {
    short: "Formule douce, testée sur peau sensible",
    long: "Formule douce sans parfum agressif, testée sur peau sensible. Composition et contenance détaillées dans les caractéristiques.",
  },
  "parfums-soins": {
    short: "Sillage longue tenue, flacon pratique",
    long: "Un sillage qui tient la journée, dans un flacon pratique à transporter. Conservation à l'abri de la lumière conseillée.",
  },
  terroir: {
    short: "Produit du terroir, conditionné à la commande",
    long: "Produit du terroir marocain, conditionné à la commande et fermé par la coopérative. À conserver au sec et à l'abri de la chaleur.",
  },
  epices: {
    short: "Épices fraîches, moulues artisanalement",
    long: "Épices séchées puis moulues en petites quantités pour garder les arômes. Conserver dans un bocal hermétique, à l'abri de la lumière.",
  },
  artisanat: {
    short: "Façonné à la main par des artisans de Tanger",
    long: "Pièce façonnée à la main dans la médina : les mesures et motifs peuvent varier légèrement d'un exemplaire à l'autre, c'est ce qui la rend unique.",
  },
  "ceramique-table": {
    short: "Céramique émaillée, passe au lave-vaisselle",
    long: "Céramique émaillée cuite à haute température, utilisable au lave-vaisselle. Résiste aux chocs du quotidien.",
  },
};

const byCat = new Map(db.categories.map((c) => [c.id, c]));
const storeByMerchant = new Map(db.merchants.map((m) => [m.id, m]));

for (const p of db.products) {
  p.name = stripDemo(p.name);
  const cat = byCat.get(p.categoryId);
  const key = cat?.slug && CATEGORY_COPY[cat.slug] ? cat.slug : cat?.parentId ? "electronique" : "maison";
  const copy = CATEGORY_COPY[key] || CATEGORY_COPY.maison;
  const catName = cat?.name?.fr || "Sélection Catch";
  const store = storeByMerchant.get(p.merchantId);
  const storeName = store ? cleanStore(store.name) : "Catch Tanger";
  const city = store?.city || "Tanger";

  p.brand = stripDemo(p.brand);
  p.shortDescription = `${p.name} — ${copy.short}.`;
  p.description =
    `${p.name} (${catName}) proposé par ${storeName} à ${city}. ${copy.long} ` +
    `Livraison à Tanger en 24–48 h, paiement à la livraison possible partout au Maroc.`;
  p.specs = `Référence ${p.sku || p.id} · Sélection ${p.brand || storeName} · Contrôlé avant expédition.`;
  p.metaDescription = p.shortDescription.slice(0, 160);
  for (const g of p.gallery || []) if (g.alt) g.alt = stripDemo(g.alt);
  for (const [k, v] of Object.entries(p.attributes || {})) p.attributes[k] = stripDemo(v);
}

/* ------------------------------------------------------- couriers & pages */
for (const c of db.couriers || []) c.name = cleanStore(c.name);
for (const pg of db.legalPages || []) {
  pg.title = stripDemo(pg.title);
  pg.body = stripDemo(pg.body || "");
}
for (const pr of db.promotions || []) {
  pr.title = stripDemo(pr.title);
  pr.description = stripDemo(pr.description || "");
}
for (const k of ["storeName", "supportEmail", "tagline"]) {
  if (typeof db.settings?.[k] === "string") db.settings[k] = stripDemo(db.settings[k]);
}

/* ----------------------------------------------------------------- reviews */
const HERO = [
  "casque-audio-sans-fil",
  "sneakers-urbaines",
  "huile-d-argan-pure-100-ml",
  "tapis-berbere-tisse-main",
  "smartphone-128-go",
  "sac-a-dos-cuir-vegetal",
  "miel-d-oranger-500-g",
  "lampe-artisanale-en-metal",
];
const BUYERS = [
  "Yassine B.", "Salma E.", "Mehdi A.", "Khadija R.", "Omar T.", "Imane L.",
  "Hamza K.", "Nadia S.", "Youssef M.", "Sara H.", "Réda B.", "Hind Z.",
];
const COMMENTS = [
  "Livraison rapide à Tanger, produit conforme à la photo. Je recommande.",
  "Bonne qualité pour le prix, emballage soigné.",
  "Reçu en 48 h, la boutique a répondu à mes questions avant l'achat.",
  "Très satisfait, exactement ce que je cherchais.",
  "Produit correct, un peu plus petit que prévu mais très bien fini.",
  "خدمة ممتازة والتوصيل سريع، المنتج مطابق للوصف.",
  "جودة جيدة والثمن مناسب، شكراً.",
  "Emballage impeccable et le vendeur a répondu vite.",
  "Conforme, livré avec la facture. Bonne expérience.",
  "Petit défaut sur l'emballage, le produit lui-même est nickel.",
];
const RATINGS = [5, 5, 5, 4, 4, 5, 4, 3, 5, 4];

const existing = new Set((db.reviews || []).map((r) => r.id));
const seeded = [];
let n = 0;
db.products.forEach((p, idx) => {
  const isHero = HERO.includes(p.slug);
  const count = isHero ? 4 + (idx % 3) : idx % 7 === 0 ? 2 : 0; // hero products get 4–6 reviews
  for (let i = 0; i < count; i++) {
    const id = `rev-stage-${p.id.slice(-6)}-${i}`;
    if (existing.has(id)) continue;
    const rating = RATINGS[(idx + i) % RATINGS.length];
    const daysAgo = 3 + ((idx * 3 + i * 5) % 60);
    seeded.push({
      id,
      productId: p.id,
      orderId: "",
      userId: "demo-buyer",
      name: BUYERS[(idx + i) % BUYERS.length],
      rating,
      comment: COMMENTS[(idx * 2 + i) % COMMENTS.length],
      createdAt: new Date(Date.now() - daysAgo * 86400000).toISOString(),
      status: "visible",
      verifiedPurchase: false,
      variantName: p.variants?.[0]?.name || undefined,
    });
    n++;
  }
});
db.reviews = [...seeded, ...(db.reviews || [])];

// recompute aggregates from visible reviews only (same rule as the app)
for (const p of db.products) {
  const vis = db.reviews.filter((r) => r.productId === p.id && (r.status || "visible") === "visible");
  p.ratingSum = vis.reduce((s, r) => s + r.rating, 0);
  p.ratingCount = vis.length;
}

fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2));
const rated = db.products.filter((p) => p.ratingCount > 0);
console.log(
  `✔ stores cleaned: ${db.merchants.length} · products rewritten: ${db.products.length} · ` +
    `reviews seeded: ${n} (total ${db.reviews.length}) · rated products: ${rated.length}`
);
console.log(
  "  avg rating:",
  (rated.reduce((s, p) => s + p.ratingSum / p.ratingCount, 0) / (rated.length || 1)).toFixed(2)
);
