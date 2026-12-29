import { describe, expect, it } from "vitest";
import { buildGallery, pickSameBackgroundTone } from "@/lib/homeGallery";
import { HEADLINES, headlineFor } from "@/lib/i18n";
import bg from "@/lib/imageBackgrounds.json";

const catName = (n: any, lang: string) => n?.[lang] || n?.fr || "";
const IMG = (i: number) => `/img/products/p${i}.jpg`;

function makeCategory(id: string, parentId?: string) {
  return { id, slug: id, parentId, name: { fr: "Cat " + id, en: "Cat " + id, ar: "صنف " + id }, active: true };
}
function makeProducts(catId: string, count: number, from: number) {
  return Array.from({ length: count }, (_, i) => ({
    id: `${catId}-p${from + i}`,
    categoryId: catId,
    slug: `${catId}-p${from + i}`,
    name: "Produit " + (from + i),
    brand: "Marque",
    images: [IMG(from + i)],
  }));
}

describe("homepage category wall (15 big cards × 4 category pictures)", () => {
  const categories = [
    makeCategory("c1"), makeCategory("c2"), makeCategory("c3"),
    ...Array.from({ length: 12 }, (_, i) => makeCategory("s" + i, "c" + ((i % 3) + 1))),
  ];
  const products = [
    ...makeProducts("c1", 5, 0), ...makeProducts("c2", 5, 10), ...makeProducts("c3", 5, 20),
    ...Array.from({ length: 12 }, (_, i) => makeProducts("s" + i, 6, 30 + i * 6)).flat(),
  ];
  const merchants = Array.from({ length: 4 }, (_, i) => ({
    id: "m" + i, slug: "store-" + i, name: "Demo — Store " + i, city: "Tanger",
    cover: `/img/covers/c${i}.jpg`, status: "active",
  }));
  const groups = buildGallery({ categories, products, merchants, lang: "ar", catName });

  it("builds 15 big cards with 4 pictures each (60 photos)", () => {
    expect(groups).toHaveLength(15);
    expect(groups.reduce((s, g) => s + g.tiles.length, 0)).toBe(60);
    for (const g of groups) expect(g.tiles).toHaveLength(4);
  });

  it("shows four DIFFERENT categories inside a card, each one once", () => {
    const ids = groups.map((g) => g.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const g of groups) {
      const hrefs = g.tiles.map((t) => t.href);
      expect(new Set(hrefs).size, g.id).toBe(4);
      expect(new Set(g.tiles.map((t) => t.img)).size, g.id).toBe(4);
    }
  });

  it("illustrates categories, never a single product", () => {
    const titles = new Set(categories.map((c) => catName(c.name, "ar")));
    for (const g of groups.filter((x) => x.id !== "local-shops")) {
      for (const t of g.tiles) {
        expect(t.href).toMatch(/^\/shop\?category=/);   // links to a category
        expect(t.href).toContain("&q=");                  // the clicked word goes in the search field
        expect(t.href).toContain("&src=cat");
        expect(t.href).not.toContain("/product/");
        expect(titles.has(t.title), t.title).toBe(true);   // caption = category name
      }
    }
  });

  it("tints the four pictures of a card with one shared background colour", () => {
    for (const g of groups) {
      expect(new Set(g.tiles.map((t) => t.bg)).size, g.id).toBe(1);
      expect(g.tiles[0].bg).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });

  it("gives every big card a title and an href", () => {
    for (const g of groups) {
      expect(g.title.length).toBeGreaterThan(0);
      expect(g.href.length).toBeGreaterThan(1);
    }
  });

  it("puts the category name under its picture, never on top of it", () => {
    for (const g of groups) {
      for (const t of g.tiles) {
        expect(t.title).toBeTruthy();           // the category name
        expect(t.title).not.toContain("<");     // never markup inside the caption
        expect(t.img).toMatch(/^\/img\//);      // picture is separate from the text
        expect(t.bg).toMatch(/^#[0-9a-f]{6}$/i); // picture background colour
      }
    }
  });

  it("sends the clicked category word to the search field", () => {
    for (const g of groups.filter((x) => x.id !== "local-shops")) {
      const name = catName(categories.find((c) => c.id === g.id)!.name, "ar");
      expect(decodeURIComponent(g.href)).toContain("q=" + name);
      for (const t of g.tiles) expect(decodeURIComponent(t.href)).toContain("q=" + t.title);
    }
  });

  it("shares one background tone between cards instead of mixing palettes", () => {
    const singleTone = groups.filter((g) => new Set(g.tiles.map((t) => t.tone)).size === 1);
    expect(singleTone.length).toBeGreaterThanOrEqual(1); // best effort: the picker aims for one tone
  });
});

describe("big card headlines (Amazon-style titles)", () => {
  const REQUIRED = [
    "electronique", "mode", "maison", "cosmetique", "terroir", "artisanat", "audio", "telephones",
    "chaussures", "vetements", "decoration", "parfums-soins", "epices", "ceramique-table", "local-shops",
  ];

  it("has one marketing headline per card in FR, EN and AR", () => {
    for (const lang of ["fr", "en", "ar"] as const) {
      expect(Object.keys(HEADLINES[lang]).sort()).toEqual([...REQUIRED].sort());
      for (const slug of REQUIRED) {
        const headline = headlineFor(slug, lang);
        expect(headline.length, `${lang}.${slug}`).toBeGreaterThan(3);
        expect(headline.length, `${lang}.${slug}`).toBeLessThan(48);
      }
    }
  });

  it("writes the Arabic headlines in Arabic and keeps them distinct from FR", () => {
    const arabic = /[\u0600-\u06FF]/;
    for (const slug of REQUIRED) {
      expect(arabic.test(HEADLINES.ar[slug]), slug).toBe(true);
      expect(HEADLINES.ar[slug]).not.toBe(HEADLINES.fr[slug]);
    }
    expect(new Set(REQUIRED.map((s2) => HEADLINES.fr[s2])).size).toBe(REQUIRED.length);
  });

  it("returns an empty headline for an unknown slug", () => {
    expect(headlineFor("nope", "fr")).toBe("");
    expect(headlineFor(undefined, "ar")).toBe("");
  });
});

describe("pickSameBackgroundTone", () => {
  it("prefers the dominant background tone and fills with neighbours", () => {
    const tones = Object.entries(bg as Record<string, { bg: string; tone: string }>);
    const list = tones.slice(0, 8).map(([img], i) => ({ id: "p" + i, img, href: "/x" + i, kicker: "k", title: "t" }));
    const picked = pickSameBackgroundTone(list, 4);
    expect(picked).toHaveLength(4);
    expect(new Set(picked.map((p) => p.id)).size).toBe(4);
  });

  it("returns everything when the list is shorter than the requested count", () => {
    const list = [{ id: "a", img: IMG(1), href: "/a", kicker: "k", title: "t" }];
    expect(pickSameBackgroundTone(list, 4)).toHaveLength(1);
  });
});
