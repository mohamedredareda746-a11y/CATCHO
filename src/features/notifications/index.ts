/** In-app notifications first. Email/SMS/WhatsApp adapters plug in here once providers are configured. */
export const NOTIFICATION_TYPES = ["order_new", "order_status", "delivery", "merchant_verification", "question", "low_stock"] as const;
