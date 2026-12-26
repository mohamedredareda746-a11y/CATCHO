/** Order lifecycle (single source of truth for UI timelines). */
export const ORDER_FLOW = ["placed", "confirmed", "preparing", "ready_for_pickup", "dispatched", "in_transit", "delivered"] as const;
export const ORDER_TERMINAL_OK = "delivered" as const;
export const ORDER_TERMINAL_BAD = ["rejected", "cancelled", "returned"] as const;
