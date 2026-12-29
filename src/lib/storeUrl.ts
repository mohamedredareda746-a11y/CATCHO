/**
 * Store URLs: `/{city}/shops/{handle}` — the city says where the shop trades, the
 * handle is the shop's unique username. Everything that links to a store goes
 * through `storeHref()` so the canonical shape lives in exactly one place.
 */

/** "Tanger" → "tanger", "Casablanca-Settat" → "casablanca-settat", "Tétouan" → "tetouan" */
export const slugify = (value?: string | null): string =>
  String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // strip accents (é → e)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

export const citySlug = (city?: string | null): string => slugify(city) || "tanger";

/** The city of a store, preferring the stored slug over free-text. */
export const storeCitySlug = (m: { citySlug?: string; city?: string }): string =>
  slugify(m.citySlug) || citySlug(m.city);

/** The shop's username: explicit handle → legacy slug → derived from the name. */
export const storeHandle = (m: { handle?: string; slug?: string; name?: string }): string =>
  slugify(m.handle) || slugify(m.slug) || slugify(m.name);

export interface StoreUrlLike {
  handle?: string;
  slug?: string;
  name?: string;
  city?: string;
}

/** Canonical public URL of a store. */
export const storeHref = (m: StoreUrlLike & { citySlug?: string }): string =>
  `/${storeCitySlug(m)}/shops/${storeHandle(m)}`;

/** Live (non-expired) alias for a handle, if the shop renamed itself. */
export const activeAlias = (
  m: { handle?: string; handleHistory?: { handle: string; until: string }[] },
  requested: string,
  now: Date = new Date()
): boolean => {
  const wanted = slugify(requested);
  if (!wanted || wanted === storeHandle(m)) return false;
  return (m.handleHistory || []).some((h) => slugify(h.handle) === wanted && new Date(h.until) > now);
};

/** City landing page: `/{city}/shops` */
export const cityShopsHref = (city?: string | null): string => `/${citySlug(city)}/shops`;

/** Words a shop handle may never take (they collide with real routes). */
export const RESERVED_HANDLES = new Set([
  "admin", "api", "cart", "checkout", "login", "register", "logout", "merchant",
  "shops", "shop", "store", "stores", "product", "products", "sell", "orders",
  "account", "legal", "support", "courier", "uploads", "s", "new", "edit", "me",
]);

/** True when the handle is usable as a public username. */
export const isValidHandle = (handle: string): boolean => {
  const h = slugify(handle);
  if (h !== handle) return false; // must already be normalised
  if (h.length < 3 || h.length > 30) return false;
  return !RESERVED_HANDLES.has(h);
};
