import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { citySlug, storeHref, storeHandle, isValidHandle, RESERVED_HANDLES } from "@/lib/storeUrl";

const db = JSON.parse(fs.readFileSync(path.join(process.cwd(), "data-staging", "db.json"), "utf8"));

describe("store URLs", () => {
  it("normalises cities and handles", () => {
    expect(citySlug("Tanger")).toBe("tanger");
    expect(citySlug("Tétouan")).toBe("tetouan");
    expect(citySlug("Casablanca-Settat")).toBe("casablanca-settat");
    expect(citySlug(undefined)).toBe("tanger");
    expect(storeHandle({ name: "Argan & Terroir" })).toBe("argan-terroir");
    expect(storeHandle({ handle: "ArganTerroir", name: "x" })).toBe("arganterroir");
  });

  it("builds /{city}/shops/{handle}", () => {
    expect(storeHref({ handle: "argan-terroir", city: "Tanger" })).toBe("/tanger/shops/argan-terroir");
    expect(storeHref({ slug: "tech-tangier", city: "Casablanca" })).toBe("/casablanca/shops/tech-tangier");
  });

  it("rejects handles that collide with real routes or are malformed", () => {
    for (const reserved of RESERVED_HANDLES) expect(isValidHandle(reserved)).toBe(false);
    expect(isValidHandle("ab")).toBe(false);
    expect(isValidHandle("Argan Terroir")).toBe(false); // not normalised
    expect(isValidHandle("argan-terroir")).toBe(true);
  });

  it("every store in the catalogue has a unique, valid handle", () => {
    const handles = db.merchants.map((m: any) => m.handle);
    expect(handles.every(Boolean)).toBe(true);
    expect(new Set(handles).size).toBe(handles.length);
    for (const h of handles) expect(isValidHandle(h), h).toBe(true);
  });

  it("gives every store a distinct canonical URL", () => {
    const urls: string[] = db.merchants.map((m: any) => storeHref(m));
    expect(new Set(urls).size).toBe(urls.length);
    expect(urls.every((u: string) => /^\/[a-z0-9-]+\/shops\/[a-z0-9-]+$/.test(u))).toBe(true);
  });
});

describe("store handles: aliases and city slugs", () => {
  const in6Months = new Date(Date.now() + 180 * 24 * 3600 * 1000).toISOString();
  const longGone = new Date(Date.now() - 1000).toISOString();

  it("resolves an old handle while its alias is alive", async () => {
    const { activeAlias } = await import("@/lib/storeUrl");
    const m = { handle: "argan-terroir", handleHistory: [{ handle: "argan", until: in6Months }] };
    expect(activeAlias(m, "argan")).toBe(true);
    expect(activeAlias(m, "ARGA N")).toBe(false);
    expect(activeAlias(m, "argan-terroir")).toBe(false); // the live handle is not an alias
  });

  it("stops resolving once the 12-month window has passed", async () => {
    const { activeAlias } = await import("@/lib/storeUrl");
    expect(activeAlias({ handle: "new", handleHistory: [{ handle: "old", until: longGone }] }, "old")).toBe(false);
  });

  it("prefers the stored city slug over free-text", async () => {
    const { storeHref, storeCitySlug } = await import("@/lib/storeUrl");
    expect(storeCitySlug({ citySlug: "casablanca", city: "Casablanca-Settat" })).toBe("casablanca");
    expect(storeHref({ handle: "x-store", city: "Tétouan" })).toBe("/tetouan/shops/x-store");
  });

  it("keeps every alias in staging inside the reserved/format rules", async () => {
    const { isValidHandle } = await import("@/lib/storeUrl");
    for (const m of db.merchants) {
      for (const h of m.handleHistory || []) expect(isValidHandle(h.handle), h.handle).toBe(true);
      expect(m.citySlug, m.name).toBeTruthy();
    }
  });
});
