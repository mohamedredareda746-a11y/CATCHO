import { describe, expect, it } from "vitest";
import { applyCatalogFilters, paginate } from "./catalogQuery";
import type { Category, Merchant, Product } from "./types";

const merchants = new Map<string, Merchant>([
  ["mA", { id: "mA", name: "Tech Tanger", type: "physical_store", city: "Tanger", district: "Centre-ville", status: "active", verificationStatus: "verified", labels: [], deliveryMethods: [] } as unknown as Merchant],
  ["mB", { id: "mB", name: "Mode Instagram", type: "online_brand", city: "Tétouan", district: "Centre", status: "active", verificationStatus: "verified", labels: [], deliveryMethods: [] } as unknown as Merchant],
]);
const categories: Category[] = [
  { id: "cat-e", slug: "electronique", icon: "📱", name: { fr: "Électronique", en: "Electronics", ar: "إلكترونيات" } },
  { id: "cat-f", slug: "mode", icon: "👗", name: { fr: "Mode", en: "Fashion", ar: "أزياء" } },
];
const prod = (over: Partial<Product>): Product =>
  ({
    id: "p1", merchantId: "mA", name: "Casque audio", description: "Son immersif", categoryId: "cat-e", brand: "SoundCo",
    priceCents: 34900, images: [], variants: [{ id: "v1", name: "Std", sku: "S1", priceDeltaCents: 0, stock: 10 }],
    sku: "S1", status: "active", specs: "", views: 0, salesCount: 0, ratingSum: 0, ratingCount: 0,
    createdAt: "2026-01-01T00:00:00Z", ...over,
  }) as Product;
const products: Product[] = [
  prod({ id: "p1", name: "Casque audio sans fil", priceCents: 34900 }),
  prod({ id: "p2", name: "Sneakers urbaines", categoryId: "cat-f", merchantId: "mB", brand: "ModeIG", priceCents: 59900, variants: [{ id: "v2", name: "42", sku: "S2", priceDeltaCents: 0, stock: 0 }] }),
  prod({ id: "p3", name: "Clavier mécanique", priceCents: 42900, createdAt: "2026-06-01T00:00:00Z" }),
];
const noStats = new Map();

describe("applyCatalogFilters (real query pipeline)", () => {
  it("searches name, brand, store and category names (FR/EN/AR)", () => {
    expect(applyCatalogFilters(products, merchants, categories, noStats, { q: "casque" }).map((p) => p.id)).toEqual(["p1"]);
    expect(applyCatalogFilters(products, merchants, categories, noStats, { q: "ModeIG" }).map((p) => p.id)).toEqual(["p2"]);
    expect(applyCatalogFilters(products, merchants, categories, noStats, { q: "electronics" }).map((p) => p.id).sort()).toEqual(["p1", "p3"]);
    expect(applyCatalogFilters(products, merchants, categories, noStats, { q: "أزياء" }).map((p) => p.id)).toEqual(["p2"]);
    expect(applyCatalogFilters(products, merchants, categories, noStats, { q: "tech tanger" }).map((p) => p.id).sort()).toEqual(["p1", "p3"]);
  });
  it("filters by category, brand, store, seller type, city and district", () => {
    expect(applyCatalogFilters(products, merchants, categories, noStats, { categoryId: "cat-f" }).map((p) => p.id)).toEqual(["p2"]);
    expect(applyCatalogFilters(products, merchants, categories, noStats, { brand: "SoundCo" }).length).toBe(2);
    expect(applyCatalogFilters(products, merchants, categories, noStats, { storeId: "mB" }).map((p) => p.id)).toEqual(["p2"]);
    expect(applyCatalogFilters(products, merchants, categories, noStats, { sellerType: "online_brand" }).map((p) => p.id)).toEqual(["p2"]);
    expect(applyCatalogFilters(products, merchants, categories, noStats, { city: "tétouan" }).map((p) => p.id)).toEqual(["p2"]);
    expect(applyCatalogFilters(products, merchants, categories, noStats, { district: "Centre-ville" }).length).toBe(2);
  });
  it("filters by price range and availability", () => {
    expect(applyCatalogFilters(products, merchants, categories, noStats, { maxCents: 40000 }).map((p) => p.id)).toEqual(["p1"]);
    expect(applyCatalogFilters(products, merchants, categories, noStats, { minCents: 50000 }).map((p) => p.id)).toEqual(["p2"]);
    expect(applyCatalogFilters(products, merchants, categories, noStats, { onlyAvailable: true }).map((p) => p.id).sort()).toEqual(["p1", "p3"]);
  });
  it("sorts by price, newest and relevance (nearby city boosted)", () => {
    expect(applyCatalogFilters(products, merchants, categories, noStats, { sort: "priceAsc" }).map((p) => p.id)).toEqual(["p1", "p3", "p2"]);
    expect(applyCatalogFilters(products, merchants, categories, noStats, { sort: "priceDesc" }).map((p) => p.id)).toEqual(["p2", "p3", "p1"]);
    expect(applyCatalogFilters(products, merchants, categories, noStats, { sort: "newest" })[0].id).toBe("p3");
    const nearTanger = applyCatalogFilters(products, merchants, categories, noStats, { sort: "relevance", nearbyCity: "Tanger" });
    expect(nearTanger[nearTanger.length - 1].id).toBe("p2"); // Tétouan product deprioritized for a Tanger shopper
  });
});

describe("paginate", () => {
  it("slices pages and clamps out-of-range page numbers", () => {
    const list = Array.from({ length: 30 }, (_, i) => i);
    expect(paginate(list, 1, 12)).toMatchObject({ totalPages: 3, page: 1 });
    expect(paginate(list, 2, 12).slice).toEqual([12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23]);
    expect(paginate(list, 99, 12)).toMatchObject({ page: 3 });
    expect(paginate(list, 3, 12).slice).toEqual([24, 25, 26, 27, 28, 29]);
    expect(paginate([], 1, 12)).toMatchObject({ totalPages: 1, slice: [] });
  });
});
