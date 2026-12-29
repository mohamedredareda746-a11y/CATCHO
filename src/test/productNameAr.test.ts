import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { productName, productText } from "@/lib/displayText";

const db = JSON.parse(fs.readFileSync(path.join(process.cwd(), "data-staging", "db.json"), "utf8"));
const products: any[] = db.products;
const ARABIC = /[\u0600-\u06FF]/;

describe("Arabic catalogue copy", () => {
  it("gives every active product an Arabic name, short description and description", () => {
    for (const p of products.filter((x) => x.status === "active")) {
      expect(p.nameAr, p.name).toBeTruthy();
      expect(ARABIC.test(p.nameAr), p.name).toBe(true);
      expect(ARABIC.test(p.shortDescriptionAr || ""), p.name).toBe(true);
      expect(ARABIC.test(p.descriptionAr || ""), p.name).toBe(true);
    }
  });

  it("keeps the French copy intact for the FR/EN switcher", () => {
    for (const p of products.slice(0, 10)) {
      expect(p.name).toBeTruthy();
      expect(ARABIC.test(p.name)).toBe(false);
    }
  });

  it("never leaks demo wording or unreplaced French clauses into the Arabic copy", () => {
    for (const p of products) {
      for (const value of [p.nameAr, p.shortDescriptionAr, p.descriptionAr]) {
        expect(String(value)).not.toMatch(/d[ée]mo|proposé par|Livraison à Tanger en/i);
      }
    }
  });

  it("picks the copy that matches the visitor's language", () => {
    const p = products[0];
    expect(productName(p, "ar")).toBe(p.nameAr);
    expect(productName(p, "fr")).toBe(p.name);
    expect(productName(p, "en")).toBe(p.name);
    expect(productText(p, "short", "ar")).toContain(p.nameAr);
    expect(productText(p, "short", "fr")).toBe(p.shortDescription);
  });

  it("falls back to French when a product has no translation yet", () => {
    const legacy = { name: "Produit sans traduction" };
    expect(productName(legacy, "ar")).toBe("Produit sans traduction");
  });
});
