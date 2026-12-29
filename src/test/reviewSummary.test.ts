import { describe, expect, it } from "vitest";
import { summarizeReviews, joinAspects } from "@/lib/reviewSummary";

const reviews = [
  { rating: 5, comment: "Très bonne qualité, livraison rapide à Tanger.", status: "visible" },
  { rating: 4, comment: "Bon rapport qualité prix, emballage soigné.", status: "visible" },
  { rating: 5, comment: "جودة جيدة والثمن مناسب، التوصيل سريع.", status: "visible" },
  { rating: 3, comment: "Correct mais plus petit que prévu (taille).", status: "visible" },
  { rating: 1, comment: "hidden review about quality", status: "hidden" },
];

describe("customers-say summary", () => {
  it("counts the topics reviewers actually mention", () => {
    const s = summarizeReviews(reviews, "fr");
    expect(s.total).toBe(4); // hidden review ignored
    expect(s.average).toBeCloseTo(4.25, 2);
    const byKey = Object.fromEntries(s.aspects.map((a) => [a.key, a.count]));
    expect(byKey.quality).toBe(3);
    expect(byKey.delivery).toBe(2);
    expect(byKey.price).toBe(2);
    expect(byKey.packaging).toBe(1);
    expect(byKey.size).toBe(1);
  });

  it("translates the aspect labels and sorts by count", () => {
    const fr = summarizeReviews(reviews, "fr");
    const ar = summarizeReviews(reviews, "ar");
    expect(fr.aspects[0].key).toBe("quality");
    expect(fr.aspects[0].label).toBe("Qualité");
    expect(ar.aspects[0].label).toBe("الجودة");
    for (let i = 1; i < fr.aspects.length; i++) expect(fr.aspects[i - 1].count).toBeGreaterThanOrEqual(fr.aspects[i].count);
  });

  it("returns an empty summary when nobody reviewed yet", () => {
    const s = summarizeReviews([], "en");
    expect(s.total).toBe(0);
    expect(s.aspects).toEqual([]);
  });

  it("joins aspect labels in the right language", () => {
    expect(joinAspects(["Qualité", "Livraison", "Prix"], "fr")).toBe("Qualité, Livraison et Prix");
    expect(joinAspects(["Quality", "Delivery"], "en")).toBe("Quality and Delivery");
    expect(joinAspects(["الجودة"], "ar")).toBe("الجودة");
  });
});
