export { sellerTypeLabel } from "@/lib/logic";
export const SELLER_TYPES = ["physical_store", "online_brand", "manufacturer", "authorized_distributor", "producer_creator"] as const;
export const MERCHANT_LABELS = ["store_verified", "brand_verified", "authorized_distributor", "top_seller"] as const;
/** Labels are granted ONLY after admin-reviewed evidence — never automatic. */
export type MerchantLabel = (typeof MERCHANT_LABELS)[number];
