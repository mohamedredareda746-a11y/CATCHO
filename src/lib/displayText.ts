/**
 * Buyer-facing copy hygiene.
 *
 * The staging catalogue is seeded with demo rows whose names carry a "(démo)"
 * suffix, whose descriptions are placeholders ("Produit de démonstration — fiche
 * de test…") and whose stores are named "Demo — …". None of that should ever reach
 * a buyer: these helpers clean it at render time so the same rules apply to every
 * surface (rows, cards, product page, wall).
 */

/** `Casque (démo)` → `Casque`, wherever the tag sits in the string */
export const stripDemoTag = (value?: string | null): string =>
  String(value ?? "")
    .replace(/\s*\((?:d[ée]mo|demo)\)/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();

/** `Demo — Tech Tangier` → `Tech Tangier` */
export const cleanBrandName = (value?: string | null): string =>
  stripDemoTag(value)
    .replace(/^(?:demo|d[ée]mo)\s*[—–-]\s*/i, "")
    .trim();

/** descriptions that only say "this is demo data" are worse than no description */
const PLACEHOLDER = /^(?:produit de d[ée]monstration|boutique de d[ée]monstration|magasin de d[ée]monstration|fiche de test|demo (?:product|store|shop)|test record)/i;

export const usableDescription = (value?: string | null): string => {
  const text = stripDemoTag(value);
  if (!text || PLACEHOLDER.test(text)) return "";
  return text;
};

/**
 * Buyer-facing product name. The staging catalogue carries Arabic copy in
 * `nameAr`; the French `name` stays the source for the FR/EN switcher, so a
 * missing translation simply falls back instead of showing an empty title.
 */
export const productName = (
  product: { name?: string | null; nameAr?: string | null },
  lang?: string
): string => stripDemoTag(lang === "ar" && product?.nameAr ? product.nameAr : product?.name);

/** Same rule for the two description fields. */
export const productText = (
  product: { shortDescription?: string | null; shortDescriptionAr?: string | null; description?: string | null; descriptionAr?: string | null },
  field: "short" | "long",
  lang?: string
): string => {
  const ar = lang === "ar";
  const value = field === "short"
    ? (ar ? product.shortDescriptionAr || product.shortDescription : product.shortDescription)
    : (ar ? product.descriptionAr || product.description : product.description);
  return usableDescription(value);
};
