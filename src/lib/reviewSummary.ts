import type { Lang } from "./i18n";

/**
 * "Customers say" — a small, honest extractive summary of the reviews we actually
 * have. No AI prose, no invented claims: we count which topics the reviewers
 * mention and show those topics with their real counts (Amazon-style chips).
 */

type Aspect = {
  key: string;
  label: Record<Lang, string>;
  words: RegExp;
};

const ASPECTS: Aspect[] = [
  {
    key: "quality",
    label: { fr: "Qualité", en: "Quality", ar: "الجودة" },
    words: /qualit|finition|bien fini|solide|جودة|متين/i,
  },
  {
    key: "delivery",
    label: { fr: "Livraison", en: "Delivery", ar: "التوصيل" },
    words: /livrai|reçu|rapide|délai|توصيل|سريع|وصل/i,
  },
  {
    key: "price",
    label: { fr: "Rapport qualité-prix", en: "Value for money", ar: "الثمن مقابل الجودة" },
    words: /prix|pas cher|cher|rapport|ثمن|سعر|مناسب/i,
  },
  {
    key: "packaging",
    label: { fr: "Emballage", en: "Packaging", ar: "التغليف" },
    words: /emballag|colis|emballé|تغليف|تعبئة/i,
  },
  {
    key: "size",
    label: { fr: "Taille", en: "Size", ar: "المقاس" },
    words: /taille|mesure|plus petit|plus grand|مقاس|قياس|حجم/i,
  },
  {
    key: "service",
    label: { fr: "Service vendeur", en: "Seller service", ar: "خدمة البائع" },
    words: /vendeur|boutique|répondu|service|اتصال|خدمة|بائع/i,
  },
];

export type ReviewSummary = {
  total: number;
  average: number;
  aspects: { key: string; label: string; count: number }[];
};

export function summarizeReviews(
  reviews: { rating: number; comment?: string; status?: string }[],
  lang: Lang
): ReviewSummary {
  const visible = reviews.filter((r) => (r.status || "visible") === "visible");
  if (!visible.length) return { total: 0, average: 0, aspects: [] };

  const counts = new Map<string, number>();
  for (const r of visible) {
    const text = String(r.comment || "");
    for (const a of ASPECTS) if (a.words.test(text)) counts.set(a.key, (counts.get(a.key) || 0) + 1);
  }
  const aspects = [...counts.entries()]
    .map(([key, count]) => ({ key, count, label: ASPECTS.find((a) => a.key === key)!.label[lang] }))
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key))
    .map(({ key, label, count }) => ({ key, label, count }));

  const average = visible.reduce((s, r) => s + r.rating, 0) / visible.length;
  return { total: visible.length, average, aspects };
}

/** "Quality, Delivery and Value for money" — the lead-in of the summary line */
export function joinAspects(labels: string[], lang: Lang): string {
  const and = lang === "ar" ? " و" : lang === "en" ? " and " : " et ";
  if (labels.length <= 1) return labels.join("");
  return labels.slice(0, -1).join(", ") + and + labels[labels.length - 1];
}
