import { describe, expect, it } from "vitest";
import { cleanBrandName, stripDemoTag, usableDescription } from "@/lib/displayText";

describe("buyer-facing copy hygiene (no demo leftovers)", () => {
  it("removes the (démo) tag wherever it sits in a name", () => {
    expect(stripDemoTag("Sneakers urbaines (démo)")).toBe("Sneakers urbaines");
    expect(stripDemoTag("Casque (demo) Bluetooth")).toBe("Casque Bluetooth");
    expect(stripDemoTag("Smartphone 128 Go")).toBe("Smartphone 128 Go");
    expect(stripDemoTag(undefined)).toBe("");
  });

  it("drops the 'Demo — ' prefix from store names, in every spelling", () => {
    expect(cleanBrandName("Demo — Tech Tangier")).toBe("Tech Tangier");
    expect(cleanBrandName("Démo - Argan Terroir")).toBe("Argan Terroir");
    expect(cleanBrandName("Médina Crafts Tanger")).toBe("Médina Crafts Tanger");
  });

  it("never shows a placeholder description as if it were real copy", () => {
    expect(usableDescription("Produit de démonstration — fiche de test pré-lancement Catch.")).toBe("");
    expect(usableDescription("Casque Bluetooth à réduction de bruit, 30 h d'autonomie (démo).")).toBe(
      "Casque Bluetooth à réduction de bruit, 30 h d'autonomie."
    );
    expect(usableDescription("")).toBe("");
  });

  it("keeps a real description untouched", () => {
    expect(usableDescription("Sac en cuir végétal cousu main à Tanger.")).toBe("Sac en cuir végétal cousu main à Tanger.");
  });
});

describe("staging catalogue polish (data-level copy)", () => {
  it("keeps the seeded catalogue free of demo wording", async () => {
    const fs = await import("node:fs/promises");
    const raw = await fs.readFile("data-staging/db.json", "utf8");
    const db = JSON.parse(raw);
    const productText = db.products.flatMap((p: any) => [p.name, p.shortDescription, p.description, p.specs, p.brand]).join(" ");
    const storeText = db.merchants.map((m: any) => m.name + " " + m.description + " " + m.returnPolicy).join(" ");
    for (const text of [productText, storeText]) {
      expect(text).not.toMatch(/\(d[ée]mo\)/i);
      expect(text).not.toMatch(/de démonstration/i);
      expect(text).not.toMatch(/Demo\s*—/);
    }
  });

  it("ships real review aggregates on the hero products", async () => {
    const fs = await import("node:fs/promises");
    const db = JSON.parse(await fs.readFile("data-staging/db.json", "utf8"));
    const rated = db.products.filter((p: any) => p.ratingCount > 0);
    expect(rated.length).toBeGreaterThanOrEqual(10);
    for (const p of rated) {
      const avg = p.ratingSum / p.ratingCount;
      expect(avg).toBeGreaterThanOrEqual(1);
      expect(avg).toBeLessThanOrEqual(5);
    }
    expect(db.reviews.length).toBeGreaterThanOrEqual(30);
    // aggregates must match the visible reviews (same rule as the app)
    for (const p of rated) {
      const vis = db.reviews.filter((r: any) => r.productId === p.id && (r.status || "visible") === "visible");
      expect(p.ratingCount).toBe(vis.length);
      expect(p.ratingSum).toBe(vis.reduce((s: number, r: any) => s + r.rating, 0));
      expect(p.ratingCount).not.toBe(1); // one review swings an average too hard
    }
  });
});
