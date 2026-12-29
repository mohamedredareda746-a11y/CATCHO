import backgrounds from "./imageBackgrounds.json";

/**
 * Homepage "category wall": 15 big cards laid out 5 per row × 3 rows.
 *
 * Each big card = ONE category title + 4 small cards. A small card is a photo
 * with its text UNDER it (small kicker = brand, big title = product name) — no
 * text is ever drawn on top of a picture.
 *
 * Photo choice: the four photos of a card are picked so that they share the same
 * measured background tone (see scripts/analyze-image-bg.mjs), and every tile is
 * tinted with its own picture background colour, so the four pictures inside one
 * big card read as one palette. Categories and photos are never reused between
 * cards.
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

  const addCategory = (c: any) => {
    if (usedCat.has(c.id)) return;
    // own products ONLY, so no picture is shown twice across cards
    const own = products.filter((p) => p.categoryId === c.id && p.images?.[0] && !usedImg.has(p.images[0]));
    if (own.length < 4) return;
    const candidates: Candidate[] = own.map((p) => ({
      id: p.id,
      img: p.images[0],
      href: "/product/" + (p.slug || p.id),
      kicker: String(p.brand || ""),
      title: short(cleanName(p.name)),
    }));
    const picked = pickSameBackgroundTone(candidates, 4);
    if (picked.length < 4) return;
    for (const p of picked) usedImg.add(p.img);
    usedCat.add(c.id);
    groups.push({ id: c.id, slug: String(c.slug || ""), title: catName(c.name, lang), href: "/shop?category=" + c.id, tiles: picked.map(toTile) });
  };

  // 15 big cards max: one per category (main categories first, then sub-categories)
  const MAX_GROUPS = 15;
  for (const c of [...tops, ...subs]) {
    if (groups.length >= MAX_GROUPS) break;
    addCategory(c);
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
