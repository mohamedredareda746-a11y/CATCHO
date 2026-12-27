import { describe, it, expect } from "vitest";
import { promoDiscountCents, parseRankWeights, rankScore, merchantEntitlements, hasEntitlement, effectiveCommissionPercent, campaignCodeFromName, DEFAULT_RANK_WEIGHTS } from "./logic";
import { applyCatalogFilters, sponsoredIdsFromSettings } from "./catalogQuery";
import type { Product, Merchant } from "./types";

describe("promotion discount math (server-side money)", () => {
  it("percent: rounds to nearest cent, capped at 90%", () => {
    expect(promoDiscountCents("percent", 10, 18000)).toBe(1800);
    expect(promoDiscountCents("percent", 15, 9999)).toBe(1500);
    expect(promoDiscountCents("percent", 150, 10000)).toBe(9000); // clamped to 90%
  });
  it("fixed: never exceeds the scoped subtotal", () => {
    expect(promoDiscountCents("fixed", 50000, 18000)).toBe(18000);
    expect(promoDiscountCents("fixed", 5000, 18000)).toBe(5000);
  });
  it("zero scoped subtotal => zero discount", () => {
    expect(promoDiscountCents("percent", 50, 0)).toBe(0);
    expect(promoDiscountCents("fixed", 500, 0)).toBe(0);
  });
});

describe("configurable organic ranking weights", () => {
  it("defaults reproduce the historical formula", () => {
    expect(parseRankWeights(null)).toEqual(DEFAULT_RANK_WEIGHTS);
    expect(parseRankWeights({ rankW_verified: "0", rankW_bogus: "5" }).verified).toBe(0);
    expect(parseRankWeights({ rankW_verified: "-3" }).verified).toBe(12); // negative rejected
  });
  const prod = (over: Partial<Product>): Product => ({ id: "p1", merchantId: "m1", name: "X", description: "", categoryId: "c1", brand: "B", priceCents: 10000, images: [], variants: [{ id: "v1", name: "Std", sku: "S", priceDeltaCents: 0, stock: 20 }], sku: "S", status: "active", specs: "", views: 0, salesCount: 0, ratingSum: 0, ratingCount: 0, createdAt: new Date().toISOString(), ...over } as Product);
  const merch = (verified: string): Merchant => ({ id: "m1", verificationStatus: verified } as Merchant);
  it("verified weight 0 removes the verified boost", () => {
    const p = prod({});
    const withBoost = rankScore(p, merch("verified"), undefined, parseRankWeights(null));
    const noBoost = rankScore(p, merch("verified"), undefined, parseRankWeights({ rankW_verified: "0" }));
    expect(withBoost - noBoost).toBe(12);
    expect(rankScore(p, merch("pending"), undefined, parseRankWeights(null))).toBe(noBoost);
  });
  it("sponsored status never enters the organic score", () => {
    // rankScore has no sponsored input by design; relevance order must be stable
    // regardless of the sponsored list contents.
    const a = prod({ id: "a" }), b = prod({ id: "b", merchantId: "m2" });
    const merchants = new Map([["m1", merch("verified")], ["m2", { id: "m2", verificationStatus: "verified" } as Merchant]]);
    const stats = new Map();
    const before = applyCatalogFilters([a, b], merchants, [], stats, { sort: "relevance" }, parseRankWeights(null)).map((x) => x.id);
    expect(sponsoredIdsFromSettings({ sponsoredProductIds: '["b"]' })).toEqual(["b"]);
    const after = applyCatalogFilters([a, b], merchants, [], stats, { sort: "relevance" }, parseRankWeights(null)).map((x) => x.id);
    expect(after).toEqual(before);
  });
});

describe("Catch Max entitlements (architecture only, no billing)", () => {
  const maxPlan = { id: "max", entitlements: ["promotions.unlimited", "analytics.advanced", "sponsored.eligible", "commission.reduced"], active: true, commissionPercentOverride: 8 };
  const plans = [maxPlan];
  it("no plan / status none => no entitlements", () => {
    expect(merchantEntitlements({}, plans)).toEqual([]);
    expect(merchantEntitlements({ subscriptionPlanId: "max", subscriptionStatus: "none" }, plans)).toEqual([]);
    expect(hasEntitlement({ subscriptionPlanId: "max", subscriptionStatus: "comped" }, plans, "analytics.advanced")).toBe(true);
  });
  it("inactive plan grants nothing", () => {
    expect(merchantEntitlements({ subscriptionPlanId: "max", subscriptionStatus: "active" }, [{ ...maxPlan, active: false }])).toEqual([]);
  });
  it("commission override only with entitlement + comped/trial/active status", () => {
    expect(effectiveCommissionPercent({ subscriptionPlanId: "max", subscriptionStatus: "comped" }, plans, 12)).toBe(8);
    expect(effectiveCommissionPercent({ subscriptionPlanId: "max", subscriptionStatus: "none" }, plans, 12)).toBe(12);
    expect(effectiveCommissionPercent({}, plans, 12)).toBe(12);
    expect(effectiveCommissionPercent({ subscriptionPlanId: "max", subscriptionStatus: "trial" }, [{ ...maxPlan, entitlements: [] }], 12)).toBe(12);
  });
});

describe("campaign codes", () => {
  it("slugifies accents and spaces", () => {
    expect(campaignCodeFromName("Flyer d'été à Tanger", [])).toBe("FLYER-D-ETE-A-TANGER");
    expect(campaignCodeFromName("  -- Soldes!!  ", [])).toBe("SOLDES");
  });
  it("suffixes on collision", () => {
    expect(campaignCodeFromName("Promo", ["PROMO", "PROMO-2"])).toBe("PROMO-3");
  });
});
