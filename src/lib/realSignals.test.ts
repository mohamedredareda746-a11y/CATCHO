import { describe, expect, it } from "vitest";
import {
  applyRealSignals, bestSellerList, ratingsByProduct, unitsSoldByProduct, viewsByProduct,
} from "./logic";
import { applyCatalogFilters } from "./catalogQuery";
import { deliveryFee } from "./actions";
import { DICTS } from "./i18n";
import type { Category, DB, Merchant, Product } from "./types";

/** AUD-02 — a product as it can still look in a seeded / legacy database:
 *  fake sales, views and ratings stored on the row itself. */
const fakeProduct = (over: Partial<Product> = {}): Product => ({
  id: "p1", merchantId: "m1", name: "Casque audio", description: "", categoryId: "cat-e",
  brand: "SoundCo", priceCents: 34900, images: [],
  variants: [{ id: "v1", name: "Std", sku: "S1", priceDeltaCents: 0, stock: 10 }],
  sku: "S1", status: "active", specs: "",
  salesCount: 121, views: 820, ratingSum: 59, ratingCount: 12, // <- fake, must be ignored
  createdAt: "2026-01-01T00:00:00Z", ...over,
} as Product);

const order = (status: string, items: { productId: string; qty: number }[]) => ({ status, items });

describe("unitsSoldByProduct (real orders only)", () => {
  it("sums quantities across live orders", () => {
    const m = unitsSoldByProduct([order("placed", [{ productId: "p1", qty: 2 }]), order("delivered", [{ productId: "p1", qty: 3 }])]);
    expect(m.get("p1")).toBe(5);
  });
  it("ignores cancelled and rejected orders", () => {
    const m = unitsSoldByProduct([
      order("cancelled", [{ productId: "p1", qty: 9 }]),
      order("rejected", [{ productId: "p1", qty: 4 }]),
      order("confirmed", [{ productId: "p1", qty: 1 }]),
    ]);
    expect(m.get("p1")).toBe(1);
  });
  it("returns an empty map when there are no orders", () => {
    expect(unitsSoldByProduct([]).size).toBe(0);
    expect(unitsSoldByProduct(undefined).size).toBe(0);
  });
});

describe("viewsByProduct / ratingsByProduct (real events only)", () => {
  it("counts only recorded product-view events", () => {
    const m = viewsByProduct([
      { type: "product_view", productId: "p1" },
      { type: "product_view", productId: "p1" },
      { type: "qr_scan", productId: "p1" },
    ]);
    expect(m.get("p1")).toBe(2);
  });
  it("aggregates published reviews only", () => {
    const m = ratingsByProduct([
      { productId: "p1", rating: 5 },
      { productId: "p1", rating: 4, status: "visible" },
      { productId: "p1", rating: 1, status: "hidden" },
      { productId: "p1", rating: 1, status: "removed" },
    ]);
    expect(m.get("p1")).toEqual({ sum: 9, count: 2 });
  });
});

describe("applyRealSignals (AUD-02)", () => {
  it("overwrites fake stored counters with the real signals", () => {
    const [p] = applyRealSignals([fakeProduct()], {
      orders: [order("delivered", [{ productId: "p1", qty: 2 }])],
      analytics: [{ type: "product_view", productId: "p1" }],
      reviews: [{ productId: "p1", rating: 4 }],
    });
    expect(p).toMatchObject({ salesCount: 2, views: 1, ratingSum: 4, ratingCount: 1 });
  });
  it("shows zero (clean empty state) when the database only holds fake numbers", () => {
    const [p] = applyRealSignals([fakeProduct()], { orders: [], analytics: [], reviews: [] });
    expect(p).toMatchObject({ salesCount: 0, views: 0, ratingSum: 0, ratingCount: 0 });
  });
  it("does not mutate the source product rows", () => {
    const src = fakeProduct();
    applyRealSignals([src], { orders: [], analytics: [], reviews: [] });
    expect(src.salesCount).toBe(121);
  });
});

describe("bestSellerList", () => {
  it("keeps only products with a real sale, best first, with deterministic ties", () => {
    const list = bestSellerList([
      fakeProduct({ id: "a", name: "Alpha", salesCount: 0 }),
      fakeProduct({ id: "b", name: "Bravo", salesCount: 4 }),
      fakeProduct({ id: "c", name: "Charlie", salesCount: 9 }),
      fakeProduct({ id: "d", name: "Delta", salesCount: 4 }),
    ]);
    expect(list.map((p) => p.id)).toEqual(["c", "b", "d"]);
  });
  it("is empty when nothing has sold", () => {
    expect(bestSellerList([fakeProduct({ salesCount: 0 })])).toEqual([]);
  });
});

const merchants = new Map<string, Merchant>([
  ["m1", { id: "m1", name: "Tech Tanger", type: "physical_store", city: "Tanger", district: "Centre", status: "active", verificationStatus: "verified", labels: [], deliveryMethods: [] } as unknown as Merchant],
]);
const categories: Category[] = [{ id: "cat-e", slug: "electronique", icon: "📱", name: { fr: "Électronique", en: "Electronics", ar: "إلكترونيات" } }];

describe("sorting still works when every signal is zero", () => {
  const zeroed = [
    fakeProduct({ id: "p1", name: "Casque audio", salesCount: 0, views: 0, ratingSum: 0, ratingCount: 0 }),
    fakeProduct({ id: "p2", name: "Sneakers urbaines", salesCount: 0, views: 0, ratingSum: 0, ratingCount: 0 }),
    fakeProduct({ id: "p3", name: "Clavier mécanique", salesCount: 0, views: 0, ratingSum: 0, ratingCount: 0 }),
  ];
  it("sort=best falls back to a stable name order (no NaN, no crash)", () => {
    const ids = applyCatalogFilters(zeroed, merchants, categories, new Map(), { sort: "best" }).map((p) => p.id);
    expect(ids).toEqual(["p1", "p3", "p2"]);
    expect(applyCatalogFilters(zeroed, merchants, categories, new Map(), { sort: "best" })).toHaveLength(3);
  });
  it("sort=best orders by real sales once orders exist", () => {
    const withSales = zeroed.map((p) =>
      applyRealSignals([p], { orders: p.id === "p2" ? [order("placed", [{ productId: "p2", qty: 5 }])] : [] })[0]);
    expect(applyCatalogFilters(withSales, merchants, categories, new Map(), { sort: "best" }).map((p) => p.id)).toEqual(["p2", "p1", "p3"]);
  });
  it("sort=relevance stays finite with zero sales/views/ratings", () => {
    const ranked = applyCatalogFilters(zeroed, merchants, categories, new Map(), { sort: "relevance" });
    expect(ranked).toHaveLength(3);
    expect(ranked.every((p) => Number.isFinite(p.salesCount + p.views + p.ratingCount))).toBe(true);
  });
  it("the minimum-rating filter excludes unrated products instead of inventing a rating", () => {
    expect(applyCatalogFilters(zeroed, merchants, categories, new Map(), { minRating: 4 })).toEqual([]);
  });
});

describe("deliveryFee reads the free-delivery threshold from admin settings (AUD-07)", () => {
  const dbWith = (freeDeliveryAboveCents: string) => ({
    settings: { freeDeliveryAboveCents, deliveryFeeTangierCents: "2000", deliveryFeeOtherCents: "3500" },
  } as unknown as DB);
  it("waives the fee at the configured threshold", () => {
    expect(deliveryFee(dbWith("50000"), "Tanger", 50000, "courier")).toBe(0);
    expect(deliveryFee(dbWith("50000"), "Tanger", 49999, "courier")).toBe(2000);
  });
  it("honours a different admin value instead of any hardcoded 500 MAD", () => {
    expect(deliveryFee(dbWith("100000"), "Tanger", 60000, "courier")).toBe(2000);
    expect(deliveryFee(dbWith("100000"), "Tanger", 100000, "courier")).toBe(0);
  });
});

describe("i18n (new copy in FR/EN/AR, Gift Cards removed — AUD-17)", () => {
  it("ships the empty-state strings in all three languages", () => {
    for (const lang of ["fr", "en", "ar"] as const) {
      expect(DICTS[lang].noSalesYet.length).toBeGreaterThan(10);
      expect(DICTS[lang].noReviewsYet.length).toBeGreaterThan(10);
    }
  });
  it("no longer labels a Gift Cards menu entry", () => {
    for (const lang of ["fr", "en", "ar"] as const) expect(Object.prototype.hasOwnProperty.call(DICTS[lang], "navGiftCards")).toBe(false);
  });
});
