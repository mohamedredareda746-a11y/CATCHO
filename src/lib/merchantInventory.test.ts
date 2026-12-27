import { describe, it, expect } from "vitest";
import { merchantPermsFor, findDuplicateSku, summarizeMerchantSales, MERCHANT_PERMISSIONS } from "./logic";
import { applyStockDelta } from "./actions";
import type { DB, Product } from "./types";

function makeDb(): DB {
  return {
    users: [], merchants: [{ id: "m1", ownerUserId: "owner1" } as DB["merchants"][number]],
    categories: [], products: [], inventoryMovements: [], messages: [], parentOrders: [], returns: [], idempotency: [], carts: [], orders: [],
    deliveries: [], couriers: [], payments: [], settlements: [], notifications: [], reports: [],
    questions: [], reviews: [], analytics: [], auditLogs: [], adminInvitations: [], qrCampaigns: [], merchantPromotions: [], subscriptionPlans: [], legalPages: [], promotions: [], sessions: [],
    settings: { lowStockThreshold: "5" },
  } as DB;
}
function makeProduct(stock = 10): Product {
  return {
    id: "p1", merchantId: "m1", name: "Casque test", description: "", categoryId: "cat-electronics", brand: "Test",
    priceCents: 34900, images: [], variants: [{ id: "v1", name: "Standard", sku: "CAS-1", priceDeltaCents: 0, stock }],
    sku: "CAS-1", status: "active", specs: "", views: 0, salesCount: 0, ratingSum: 0, ratingCount: 0, createdAt: new Date().toISOString(),
  };
}

describe("applyStockDelta (inventory ledger)", () => {
  it("records every change with actor, timestamp, quantities and reason", () => {
    const db = makeDb(); const p = makeProduct(10);
    const r = applyStockDelta(db, p, "v1", 5, "Réassort fournisseur", "owner1");
    expect(r.error).toBeUndefined();
    expect(p.variants[0].stock).toBe(15);
    expect(db.inventoryMovements).toHaveLength(1);
    const m = db.inventoryMovements[0];
    expect(m).toMatchObject({ productId: "p1", variantId: "v1", delta: 5, before: 10, after: 15, reason: "Réassort fournisseur", byUserId: "owner1" });
    expect(() => new Date(m.createdAt).toISOString()).not.toThrow();
  });

  it("refuses to drive stock negative and writes no movement", () => {
    const db = makeDb(); const p = makeProduct(3);
    const r = applyStockDelta(db, p, "v1", -4, "Vente — commande TEST", "owner1");
    expect(r.error).toMatch(/insuffisant/i);
    expect(p.variants[0].stock).toBe(3);
    expect(db.inventoryMovements).toHaveLength(0);
    expect(db.notifications).toHaveLength(0);
  });

  it("rejects zero deltas and unknown variants", () => {
    const db = makeDb(); const p = makeProduct(3);
    expect(applyStockDelta(db, p, "v1", 0, "x", "owner1").error).toMatch(/nulle/i);
    const empty = { ...makeProduct(1), variants: [] } as Product;
    expect(applyStockDelta(db, empty, "v1", 1, "x", "owner1").error).toMatch(/introuvable/i);
  });

  it("alerts the merchant when stock crosses the low-stock threshold", () => {
    const db = makeDb(); const p = makeProduct(10);
    applyStockDelta(db, p, "v1", -7, "Vente — commande TEST", "owner1"); // 10 -> 3 (threshold 5)
    const note = db.notifications.find((n) => n.type === "low_stock");
    expect(note).toBeTruthy();
    expect(note!.merchantId).toBe("m1");
    expect(note!.userId).toBe("owner1");
    expect(note!.title).toMatch(/stock faible/i);
  });

  it("records initial stock (creation) and low initial stock also alerts", () => {
    const db = makeDb(); const p = makeProduct(0);
    const r = applyStockDelta(db, p, "v1", 2, "Stock initial — création du produit", "owner1");
    expect(r.error).toBeUndefined();
    expect(db.inventoryMovements[0]).toMatchObject({ delta: 2, before: 0, after: 2 });
    expect(db.notifications.some((n) => n.type === "low_stock")).toBe(true);
  });
});

describe("merchantPermsFor (team permissions)", () => {
  it("owner gets every permission", () => {
    expect(merchantPermsFor({ merchantRole: "owner" }, true)).toEqual([...MERCHANT_PERMISSIONS]);
    expect(merchantPermsFor(null, true)).toEqual([]);
  });
  it("manager gets the operational base but not team management", () => {
    const perms = merchantPermsFor({ merchantRole: "manager" }, false);
    expect(perms).toContain("inventory.manage");
    expect(perms).toContain("orders.manage");
    expect(perms).toContain("analytics.view");
    expect(perms).not.toContain("team.manage");
    expect(perms).not.toContain("store.edit");
  });
  it("staff gets only explicit valid grants", () => {
    expect(merchantPermsFor({ merchantRole: "staff" }, false)).toEqual([]);
    expect(merchantPermsFor({ merchantRole: "staff", merchantPermissions: ["inventory.manage", "bogus.perm"] }, false)).toEqual(["inventory.manage"]);
  });
  it("manager keeps base rights plus custom grants", () => {
    const perms = merchantPermsFor({ merchantRole: "manager", merchantPermissions: ["store.edit"] }, false);
    expect(perms).toContain("store.edit");
    expect(perms).toContain("products.manage");
  });
});

describe("findDuplicateSku", () => {
  const products = [
    { id: "p1", merchantId: "m1", variants: [{ sku: "CAS-1" }] },
    { id: "p2", merchantId: "m2", variants: [{ sku: "CAS-1" }] },
  ];
  it("detects duplicates within the same merchant (case-insensitive)", () => {
    expect(findDuplicateSku(products, "m1", "cas-1")).toBe(true);
    expect(findDuplicateSku(products, "m1", "CAS-1", "p1")).toBe(false); // editing itself
  });
  it("allows the same SKU at another merchant", () => {
    expect(findDuplicateSku(products, "m3", "CAS-1")).toBe(false);
  });
});

describe("summarizeMerchantSales", () => {
  it("separates delivered revenue from gross and ignores other merchants", () => {
    const now = new Date();
    const orders = [
      { merchantId: "m1", status: "delivered", subtotalCents: 10000, createdAt: now.toISOString(), items: [{ productId: "p1", name: "A", qty: 2, unitPriceCents: 5000 }] },
      { merchantId: "m1", status: "placed", subtotalCents: 5000, createdAt: now.toISOString(), items: [{ productId: "p1", name: "A", qty: 1, unitPriceCents: 5000 }] },
      { merchantId: "m1", status: "cancelled", subtotalCents: 7000, createdAt: now.toISOString(), items: [{ productId: "p2", name: "B", qty: 1, unitPriceCents: 7000 }] },
      { merchantId: "m2", status: "delivered", subtotalCents: 99999, createdAt: now.toISOString(), items: [] },
    ];
    const s = summarizeMerchantSales(orders, "m1", 30, now);
    expect(s.revenueCents).toBe(10000);
    expect(s.grossCents).toBe(15000);
    expect(s.ordersCount).toBe(2);
    expect(s.cancelledCount).toBe(1);
    expect(s.unitsSold).toBe(3);
    expect(s.avgOrderCents).toBe(7500);
    expect(s.topProducts).toEqual([{ productId: "p1", name: "A", units: 3, revenueCents: 15000 }]);
    expect(s.byDay).toHaveLength(30);
    expect(s.byDay[29].revenueCents).toBe(15000);
  });
});
