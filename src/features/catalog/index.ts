/** Product discovery: filter/sort vocabulary shared by UI and API. */
export const PRODUCT_SORTS = ["relevance", "priceAsc", "priceDesc", "newest", "best"] as const;
export type ProductSort = (typeof PRODUCT_SORTS)[number];

export interface CatalogFilters {
  q?: string;
  category?: string;
  brand?: string;
  store?: string;
  type?: string;
  city?: string;
  /** Max price in dirhams (UI) — converted to cents server-side. */
  maxPriceDh?: number;
  onlyAvailable?: boolean;
  sort?: ProductSort;
}
