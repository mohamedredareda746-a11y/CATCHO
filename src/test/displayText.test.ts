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
