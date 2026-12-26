import { describe, expect, it } from "vitest";
import { hasPerm, rankScore, slugify, validMoroccanPhone } from "./logic";
import type { Product } from "./types";

const product = (over: Partial<Product>): Product =>
  ({
    id: "p1", merchantId: "m1", name: "Casque", description: "", categoryId: "c1", brand: "B",
    priceCents: 34900, images: [], variants: [{ id: "v1", name: "Std", sku: "S1", priceDeltaCents: 0, stock: 20 }],
    sku: "S1", status: "active", specs: "", views: 10, salesCount: 2, ratingSum: 0, ratingCount: 0,
    createdAt: new Date().toISOString(), ...over,
  }) as Product;

describe("validMoroccanPhone", () => {
  it.each(["0612345678", "+212612345678", "0712345678", "06 12 34 56 78"])("accepts %s", (p) => {
    expect(validMoroccanPhone(p)).toBe(true);
  });
  it.each(["123", "0512345678", "061234567", "abc"])("rejects %s", (p) => {
    expect(validMoroccanPhone(p)).toBe(false);
  });
});

describe("slugify", () => {
  it("strips accents and dashes", () => {
    expect(slugify("Médina Crafts Tanger")).toBe("medina-crafts-tanger");
    expect(slugify("  Café — Démo!! ")).toBe("cafe-demo");
  });
});

describe("rankScore", () => {
  it("rewards availability + verified merchants, punishes cancellations", () => {
    const base = rankScore(product({}));
    const outOfStock = rankScore(product({ variants: [{ id: "v1", name: "Std", sku: "S1", priceDeltaCents: 0, stock: 0 }] }));
    expect(base).toBeGreaterThan(outOfStock);
    const cancelled = rankScore(product({}), undefined, { completed: 1, cancelled: 9, total: 10 });
    const reliable = rankScore(product({}), undefined, { completed: 10, cancelled: 0, total: 10 });
    expect(reliable).toBeGreaterThan(cancelled);
  });
});

describe("hasPerm (RBAC)", () => {
  it("Super Admin has everything; Analyst only analytics.read", () => {
    const superAdmin = { role: "admin", adminRole: "Super Admin" };
    const analyst = { role: "admin", adminRole: "Analyst" };
    expect(hasPerm(superAdmin, "cod.reconcile")).toBe(true);
    expect(hasPerm(analyst, "analytics.read")).toBe(true);
    expect(hasPerm(analyst, "cod.reconcile")).toBe(false);
    expect(hasPerm({ role: "customer" }, "analytics.read")).toBe(false);
    expect(hasPerm(null, "analytics.read")).toBe(false);
  });
  it("explicit permission overrides win over role defaults", () => {
    const u = { role: "admin", adminRole: "Analyst", permissions: ["orders.manage"] };
    expect(hasPerm(u, "orders.manage")).toBe(true);
    expect(hasPerm(u, "analytics.read")).toBe(false);
  });
});
