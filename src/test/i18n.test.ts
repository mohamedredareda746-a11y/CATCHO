import { describe, expect, it } from "vitest";
import { DICTS, LANGS, isLang } from "@/lib/i18n";

describe("i18n — Arabic is the default language", () => {
  it("lists Arabic first in the switcher", () => {
    expect(LANGS[0].code).toBe("ar");
    expect(LANGS.map((l) => l.code)).toEqual(["ar", "fr", "en"]);
  });

  it("falls back to Arabic when no (or an unknown) language is set", () => {
    expect(isLang(undefined)).toBe("ar");
    expect(isLang(null)).toBe("ar");
    expect(isLang("")).toBe("ar");
    expect(isLang("de")).toBe("ar");
    expect(isLang("fr")).toBe("fr");
    expect(isLang("en")).toBe("en");
    expect(isLang("ar")).toBe("ar");
  });
});

describe("i18n — every word is translated in every language", () => {
  const fr = Object.keys(DICTS.fr).sort();
  const en = Object.keys(DICTS.en).sort();
  const ar = Object.keys(DICTS.ar).sort();

  it("keeps the three dictionaries in sync", () => {
    expect(en).toEqual(fr);
    expect(ar).toEqual(fr);
  });

  it("has no blank strings", () => {
    for (const lang of ["fr", "en", "ar"] as const) {
      for (const [k, v] of Object.entries(DICTS[lang])) {
        expect(typeof v, `${lang}.${k}`).toBe("string");
        expect(v.trim().length, `${lang}.${k} is empty`).toBeGreaterThan(0);
      }
    }
  });

  it("really writes Arabic in the Arabic dictionary (not French leftovers)", () => {
    const arabic = /[\u0600-\u06FF]/;
    const core = ["home", "shop", "stores", "cart", "orders", "search", "login", "register", "logout",
      "checkout", "delivery", "filters", "allCategories", "addToCart", "placeOrder", "brandTagline", "footerMeta"] as const;
    for (const key of core) {
      expect(arabic.test(DICTS.ar[key]), `ar.${key} = ${DICTS.ar[key]}`).toBe(true);
      expect(DICTS.ar[key]).not.toBe(DICTS.fr[key]);
      expect(DICTS.ar[key]).not.toBe(DICTS.en[key]);
    }
  });

  it("translates the strings added for the logo, filters, delivery and demo login", () => {
    expect(DICTS.ar.brandTagline).toContain("طنجة");
    expect(DICTS.fr.brandTagline).toContain("Tanger");
    expect(DICTS.en.brandTagline).toContain("Tangier");
    expect(DICTS.ar.demoAccountsHint).toMatch(/[\u0600-\u06FF]/);
    expect(DICTS.ar.reportSent).toMatch(/[\u0600-\u06FF]/);
    expect(DICTS.ar.pickupLabel).toMatch(/[\u0600-\u06FF]/);
  });
});
