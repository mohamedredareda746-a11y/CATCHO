/** Delivery orchestration vocabulary. Manual courier assignment first — no fleet, no assumed APIs. */
export const FULFILMENT_METHODS = ["pickup", "merchant_delivery", "courier", "third_party"] as const;
export type FulfilmentMethod = (typeof FULFILMENT_METHODS)[number];
export const DELIVERY_STATUSES = ["requested", "awaiting_merchant", "awaiting_courier", "courier_assigned", "picked_up", "in_transit", "delivered", "failed", "returned", "cancelled"] as const;
export type DeliveryStatus = (typeof DELIVERY_STATUSES)[number];
