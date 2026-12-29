import backgrounds from "./imageBackgrounds.json";

/**
 * Homepage "category wall": 15 big cards laid out 5 per row × 3 rows.
 *
 * Each big card = ONE headline + 4 small CATEGORY cards. Every small card stands
 * for a whole category (not a single product): its name under its picture, and it
 * links to that category. The picture is a representative photo of the category
 * (the first product photo of that category, or of one of its sub-categories).
 *
 * The four pictures of a card are picked so that they share the same measured
 * background tone (see scripts/analyze-image-bg.mjs) and each tile is tinted with
 * its own picture background colour, so the four pictures read as one palette.
 */

export type GalleryTile = {
  href: string;
  img: string;
  bg: string;
  tone: string;
  kicker: string;
  title: string;
};

export type GalleryGroup = { id: string; slug: string; title: string; href: string; tiles: GalleryTile[] };

type BgMap = Record<string, { bg: string; tone: string }>;
const BG: BgMap = backgrounds as BgMap;
const UNKNOWN = { bg: "#f1ece3", tone: "neutral" };

const bgOf = (img: string | undefined) => (img && BG[img]) || UNKNOWN;

/** order tones from most-versatile to least so unrelated photos blend sensibly */
const TONE_FALLBACK: Record<string, string[]> = {
  light: ["light", "neutral", "warm", "rose", "dark"],
  neutral: ["neutral", "light", "warm", "rose", "dark"],
  warm: ["warm", "gold", "rose", "neutral", "light", "dark"],
  gold: ["gold", "warm", "neutral", "light", "rose", "dark"],
  rose: ["rose", "warm", "neutral", "light", "violet", "dark"],
  green: ["green", "neutral", "light", "warm", "dark"],
  blue: ["blue", "neutral", "light", "dark", "violet"],
  violet: ["violet", "rose", "neutral", "light", "dark"],
  dark: ["dark", "neutral", "warm", "rose", "light"],
};

type Candidate = { id: string; img: string; href: string; kicker: string; title: string };

/**
 * Pick `count` candidates whose picture backgrounds share one tone as much as
 * possible: take the biggest tone bucket first, then the neighbouring tones.
 */
export function pickSameBackgroundTone(list: Candidate[], count = 4): Candidate[] {
  if (list.length <= count) return list.slice(0, count);
  const byTone = new Map<string, Candidate[]>();
  for (const c of list) {
    const tone = bgOf(c.img).tone;
    const arr = byTone.get(tone) || [];
    arr.push(c);
    byTone.set(tone, arr);
  }
  // dominant tone = bucket with the most photos (ties broken by the first seen)
  let dominant = "";
  let best = -1;
  for (const [tone, arr] of byTone) {
    if (arr.length > best) { best = arr.length; dominant = tone; }
  }
  const order = TONE_FALLBACK[dominant] || [dominant, "neutral", "light", "dark"];
  const picked: Candidate[] = [];
  const seen = new Set<string>();
  for (const tone of order) {
    for (const c of byTone.get(tone) || []) {
      if (picked.length >= count) break;
      if (seen.has(c.id)) continue;
      seen.add(c.id);
      picked.push(c);
    }
    if (picked.length >= count) break;
  }
  for (const c of list) {
    if (picked.length >= count) break;
    if (seen.has(c.id)) continue;
    seen.add(c.id);
    picked.push(c);
  }
  return picked;
}

export function toTile(c: Candidate): GalleryTile {
  const { bg, tone } = bgOf(c.img);
  return { href: c.href, img: c.img, bg, tone, kicker: c.kicker, title: c.title };
}

/** clicking a category card opens its products AND puts the clicked name in the search field */
export const catShopHref = (id: string, label: string) =>
  "/shop?category=" + encodeURIComponent(id) + "&q=" + encodeURIComponent(label) + "&src=cat";

const short = (s: string, n = 34) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);
/** demo catalogue names carry a "(démo)" suffix — not for display */
const cleanName = (s: string) => String(s).replace(/\s*\((?:d[ée]mo|demo)\)\s*$/i, "").trim();

export function buildGallery(opts: {
  categories: any[];
  products: any[];
  merchants: any[];
  lang: string;
  catName: (name: any, lang: any) => string;
}): GalleryGroup[] {
  const { categories, products, merchants, lang, catName } = opts;
  const active = categories.filter((c) => c.active !== false);
  const tops = active.filter((c) => !c.parentId);
  const subs = active.filter((c) => !!c.parentId);
  const groups: GalleryGroup[] = [];
  const usedImg = new Set<string>();
  const usedCat = new Set<string>();

  const live = (p: any) => !!p.images?.[0];

  /** every photo that can illustrate a category (its own, else one of its sub-categories) */
  const photosOfCategory = (c: any): string[] => {
    const own = products.filter((p) => p.categoryId === c.id && live(p)).map((p) => p.images[0]);
    if (own.length) return own;
    return subs
      .filter((k) => k.parentId === c.id)
      .flatMap((k) => products.filter((p) => p.categoryId === k.id && live(p)).map((p) => p.images[0]));
  };

  /** the photo of a category closest to `tone` — a category is illustrated, never a product */
  const imageFor = (c: any, tone: string): string | undefined => {
    const photos = photosOfCategory(c);
    if (!photos.length) return undefined;
    const order = TONE_FALLBACK[tone] || [tone];
    const withTone = (t: string) => photos.find((img) => BG[img]?.tone === t);
    for (const t of order) {
      const hit = withTone(t);
      if (hit) return hit;
    }
    const known = photos.find((img) => BG[img]);
    return known || photos[0];
  };

  /** the palette a card aims for = the dominant tone of its own photos */
  const dominantTone = (c: any): string => {
    const counts = new Map<string, number>();
    for (const img of photosOfCategory(c)) {
      const tone = BG[img]?.tone;
      if (tone) counts.set(tone, (counts.get(tone) || 0) + 1);
    }
    let best = "neutral";
    let max = 0;
    for (const [tone, n] of counts) if (n > max) { max = n; best = tone; }
    return best;
  };

  /** leaves = the most specific categories, used to fill a card when it has few sub-categories */
  const leaves = subs.filter((k) => photosOfCategory(k).length > 0);

  /** 4 categories to show in a card: its sub-categories first, then a rotating window of the leaves */
  const relatedCategories = (c: any, offset: number): any[] => {
    const own = subs.filter((k) => k.parentId === c.id);
    const rest = leaves.filter((k) => k.id !== c.id && !own.some((o) => o.id === k.id));
    const rotated = rest.length ? [...rest.slice(offset % rest.length), ...rest.slice(0, offset % rest.length)] : [];
    const seen = new Set<string>();
    const out: any[] = [];
    for (const k of [...own, ...rotated]) {
      if (out.length === 4) break;
      if (seen.has(k.id) || k.id === c.id) continue;
      seen.add(k.id);
      if (!photosOfCategory(k).length) continue;
      out.push(k);
    }
    return out;
  };

  /** the tone that fits the most of the four chosen categories (a card stays one palette) */
  const sharedTone = (cats: any[], preferred: string): string => {
    const order = TONE_FALLBACK[preferred] || [preferred];
    let best = preferred;
    let bestCount = -1;
    for (const tone of order) {
      const count = cats.filter((k) => photosOfCategory(k).some((img) => BG[img]?.tone === tone)).length;
      if (count > bestCount) { bestCount = count; best = tone; }
      if (bestCount === cats.length) break;
    }
    return best;
  };

  const addCategory = (c: any, index: number) => {
    if (usedCat.has(c.id)) return;
    const related = relatedCategories(c, index);
    if (related.length < 4) return;
    const tone = sharedTone(related, dominantTone(c));
    const tiles: GalleryTile[] = [];
    for (const k of related) {
      const img = imageFor(k, tone);
      if (!img) continue;
      const { tone: tTone } = bgOf(img);
      const label = String(catName(k.name, lang)).trim();
      // &q=<category name>&src=cat -> the clicked word appears in the search field
      tiles.push({ href: catShopHref(k.id, label), img, bg: "", tone: tTone, kicker: "", title: label });
    }
    if (tiles.length < 4) return;
    // one background colour for the four pictures of a card
    const cardBg = bgOf(tiles[0].img).bg;
    for (const t of tiles) t.bg = cardBg;
    usedCat.add(c.id);
    groups.push({ id: c.id, slug: String(c.slug || ""), title: catName(c.name, lang), href: catShopHref(c.id, catName(c.name, lang)), tiles });
  };

  // 15 big cards max: one per category (main categories first, then sub-categories)
  const MAX_GROUPS = 15;
  let index = 0;
  for (const c of [...tops, ...subs]) {
    if (groups.length >= MAX_GROUPS) break;
    addCategory(c, index++);
  }

  // last card: the local shops themselves (different photos, kept only if a slot is free)
  const shops = merchants
    .filter((m) => m.status === "active" && m.cover && !usedImg.has(m.cover))
    .slice(0, 4);
  if (shops.length === 4 && groups.length < MAX_GROUPS) {
    const candidates: Candidate[] = shops.map((m) => ({
      id: m.id,
      img: m.cover,
      href: "/store/" + m.slug,
      kicker: m.city || "",
      title: short(cleanName(String(m.name).replace(/^Demo\s*—\s*/, ""))),
    }));
    const picked = pickSameBackgroundTone(candidates, 4);
    for (const p of picked) usedImg.add(p.img);
    groups.push({ id: "local-shops", slug: "local-shops", title: "localStores", href: "/stores", tiles: picked.map(toTile) });
  }

  return groups;
}
