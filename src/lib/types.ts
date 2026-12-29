export type Role = "customer" | "merchant" | "admin" | "courier";
export type AdminRole = "Super Admin" | "Boss Admin" | "Operations Admin" | "Merchant Verification Admin" | "Finance Admin" | "Support Admin" | "Product Moderator" | "Analyst";
export type SellerType = "physical_store" | "online_brand" | "manufacturer" | "authorized_distributor" | "producer_creator";
export type VerificationStatus = "pending" | "verified" | "rejected" | "suspended";
export type MerchantLabel = "store_verified" | "brand_verified" | "authorized_distributor" | "top_seller";
export type OrderStatus = "placed" | "confirmed" | "rejected" | "preparing" | "ready_for_pickup" | "dispatched" | "in_transit" | "delivered" | "cancelled" | "returned";
export type Fulfilment = "pickup" | "merchant_delivery" | "courier" | "third_party";
export type DeliveryStatus = "requested" | "awaiting_merchant" | "awaiting_courier" | "courier_assigned" | "picked_up" | "in_transit" | "delivered" | "failed" | "returned" | "cancelled";
export type ProductStatus = "active" | "draft" | "inactive" | "archived" | "pending" | "rejected";

export interface User { id: string; name: string; email: string; phone?: string; city?: string; passwordHash: string; passwordSalt: string; role: Role; adminRole?: AdminRole; permissions?: string[]; merchantId?: string; merchantRole?: "owner" | "manager" | "staff"; merchantPermissions?: string[]; status: "active" | "suspended"; createdAt: string; }
export interface Merchant { id: string; ownerUserId: string; name: string; slug: string;
  /** unique public username used in `/{city}/shops/{handle}` */
  handle?: string;
  /** normalised city slug, so "Tanger " and "Tanger" can never give two URLs */
  citySlug?: string;
  /** previous handles, kept 12 months so old links and QR codes keep resolving */
  handleHistory?: { handle: string; until: string }[]; type: SellerType; category: string; description: string; logo?: string; cover?: string; city: string; district: string; address: string; phone: string; email: string; openingHours: string; returnPolicy: string; deliveryMethods: Fulfilment[]; verificationStatus: VerificationStatus; labels: MerchantLabel[]; status: "pending_application" | "active" | "suspended" | "rejected"; qrCode: string; isDemo?: boolean; rejectionReason?: string; subscriptionPlanId?: string; subscriptionStatus?: "none" | "trial" | "active" | "comped"; subscriptionSince?: string; createdAt: string; }
export type LocalizedText = { fr: string; en: string; ar: string };
export interface Category {
  id: string; slug: string; name: LocalizedText; icon: string;
  /** Top-level categories have no parent; subcategories point to a top-level parent (max depth 1). */
  parentId?: string;
  image?: string;
  description?: Partial<LocalizedText>;
  seoTitle?: Partial<LocalizedText>;
  seoDescription?: Partial<LocalizedText>;
  active?: boolean;
}
export interface Variant {
  id: string; name: string; sku: string; priceDeltaCents: number; stock: number;
  /** Structured axes (proper variant/inventory relations, not just labels). */
  size?: string;
  colorName?: string;
  colorHex?: string;
  image?: string;
  active?: boolean;
  costCents?: number;
}
export interface ProductGalleryItem { url: string; alt?: string; colorName?: string }
export interface Product {
  id: string; merchantId: string; name: string; description: string; categoryId: string; brand: string;
  priceCents: number; compareAtCents?: number; images: string[]; variants: Variant[]; sku: string;
  status: ProductStatus; isDemo?: boolean; featured?: boolean; specs: string;
  views: number; salesCount: number; ratingSum: number; ratingCount: number; createdAt: string;
  /** Phase 10: SEO/discovery/merchandising extensions (all optional, backward compatible). */
  slug?: string;
  shortDescription?: string;
  /** Arabic copy (Arabic-first storefront); FR/EN fall back to the fields above. */
  nameAr?: string;
  shortDescriptionAr?: string;
  descriptionAr?: string;
  keywords?: string[];
  tags?: string[];
  seoTitle?: string;
  metaDescription?: string;
  costCents?: number;
  lowStockThreshold?: number;
  attributes?: Record<string, string>;
  gallery?: ProductGalleryItem[];
}
export interface InventoryMovement { id: string; productId: string; variantId?: string; delta: number; before: number; after: number; reason: string; byUserId: string; createdAt: string; }
export interface OrderMessage { id: string; orderId: string; merchantId: string; senderUserId: string; senderRole: "merchant" | "customer"; body: string; createdAt: string; }
export interface CartItem { productId: string; variantId?: string; qty: number; }
export interface Cart { id: string; userId?: string; guestId: string; items: CartItem[]; updatedAt: string; }
export interface OrderItem { productId: string; variantId?: string; name: string; variantName?: string; sku: string; unitPriceCents: number; qty: number; }
export interface ParentOrder { id: string; code: string; customerUserId?: string; guestId?: string; customerName: string; phone: string; city: string; district: string; address: string; notes?: string; paymentMethod: "cod" | "online"; subtotalCents: number; discountCents?: number; deliveryFeeCents: number; totalCents: number; merchantOrderIds: string[]; idempotencyKey: string; createdAt: string; updatedAt: string; }
export type ReturnStatus = "requested" | "approved" | "rejected" | "received" | "refunded" | "cancelled";
export interface ReturnItem { productId: string; variantId?: string; name: string; variantName?: string; sku: string; qty: number; unitPriceCents: number; }
export interface ReturnRequest { id: string; code: string; orderId: string; parentId?: string; merchantId: string; customerUserId?: string; customerName: string; items: ReturnItem[]; reason: string; details?: string; status: ReturnStatus; refundCents?: number; merchantNote?: string; createdAt: string; updatedAt: string; }
export interface IdempotencyRecord { id: string; key: string; userId?: string; guestId?: string; parentId: string; createdAt: string; }
export interface OrderHistoryEntry { status: string; at: string; by: string; note?: string; }
export interface Order { id: string; code: string; parentId?: string; customerUserId?: string; customerName: string; phone: string; city: string; district: string; address: string; notes?: string; merchantId: string; items: OrderItem[]; subtotalCents: number; deliveryFeeCents: number; discountCents: number; totalCents: number; commissionCents: number; merchantPayoutCents: number; courierFeeCents: number; paymentMethod: "cod" | "online"; paymentStatus: string; status: OrderStatus; fulfilment: Fulfilment; deliveryId?: string; deliveryOtp?: string; qrAttributed?: boolean; pickupCode?: string; promotionId?: string; attributionCampaignId?: string; attributionSource?: "qr" | "campaign" | "link"; history: OrderHistoryEntry[]; rejectionReason?: string; createdAt: string; updatedAt: string; }
export interface Delivery { id: string; orderId: string; merchantId: string; courierId?: string; courierName?: string; courierUserId?: string; provider: string; feeCents: number; status: DeliveryStatus; attempts?: number; failureReason?: string; deliveredAt?: string; returnedAt?: string; pickupAddress: string; destination: string; history: OrderHistoryEntry[]; createdAt: string; updatedAt: string; }
export interface Courier { id: string; name: string; phone: string; city: string; serviceArea: string; vehicle: string; active: boolean; kind?: "independent" | "company"; companyName?: string; email?: string; zones?: string[]; courierUserId?: string; createdAt: string; }
export interface Payment { id: string; orderId: string; merchantId: string; method: "cod" | "online"; productCents: number; discountCents?: number; deliveryCents: number; commissionCents: number; courierFeeCents: number; merchantPayoutCents: number; codCollectedCents?: number; codRemittedCents?: number; codCollectedByType?: "merchant" | "courier"; codCollectedById?: string; codCollectedAt?: string; codRemittedAt?: string; settlementModel: "A" | "B"; status: string; reference?: string; createdAt: string; }
export interface AdminInvitation {
  id: string; email: string; name: string; adminRole: AdminRole;
  /** Optional custom permission set granted on acceptance (validated at invite time). */
  permissions?: string[];
  /** sha256 hash of the invite token (the plain token is returned once, to the inviter). */
  tokenHash: string; invitedBy: string; invitedByName: string;
  status: "pending" | "accepted" | "revoked" | "expired";
  expiresAt: string; acceptedUserId?: string; createdAt: string;
}
export interface Settlement { id: string; merchantId: string; orderId: string; amountCents: number; model: "A" | "B"; status: "pending" | "settled"; settledAt?: string; settledBy?: string; reference?: string; createdAt: string; }
export interface NotificationRec { id: string; userId?: string; merchantId?: string; title: string; body: string; type: string; read: boolean; createdAt: string; }
export interface Report { id: string; targetType: "product" | "merchant" | "review"; targetId: string; reason: string; details?: string; reporterId?: string; status: "open" | "reviewed" | "actioned"; createdAt: string; }
export interface Question { id: string; productId: string; userId?: string; name: string; question: string; answer?: string; answeredBy?: string; createdAt: string; }
export interface Review {
  id: string; productId: string; orderId: string; userId: string; name: string; rating: number; comment: string; createdAt: string;
  status?: "visible" | "hidden" | "removed";
  verifiedPurchase?: boolean;
  variantName?: string;
  images?: string[];
  merchantResponse?: { body: string; at: string; byName: string };
  moderatedBy?: string; moderatedAt?: string; moderationNote?: string;
}
export interface AnalyticsEvent { id: string; type: "qr_scan" | "product_view" | "visit" | "store_view"; merchantId?: string; productId?: string; qrCode?: string; campaignId?: string; orderId?: string; createdAt: string; }
export interface AuditLog { id: string; actorId: string; actorName: string; action: string; target: string; previous?: string; next?: string; meta?: string; createdAt: string; }
export interface Promotion { id: string; title: string; description: string; percent: number; active: boolean; createdAt: string; }
export interface Session { token: string; userId: string; expiresAt: string; }

export interface QrCampaign {
  id: string; merchantId: string; name: string; /** Unique short code used in /s/<code> QRs and ?c=<code> links */
  code: string; kind: "qr" | "link"; channel: string; active: boolean; createdAt: string;
}
export interface MerchantPromotion {
  id: string; merchantId: string; name: string;
  kind: "percent" | "fixed"; /** percent: 1-90 · fixed: amount in cents */
  value: number; scope: "store" | "product"; productId?: string;
  /** Optional customer-facing code; null = applied automatically store-wide */
  code?: string | null;
  startsAt: string; endsAt: string; active: boolean;
  usageLimit?: number | null; usageCount: number; createdAt: string;
}
export interface SubscriptionPlan {
  id: string; name: string; slug: string;
  /** Display price in MAD cents. Billing is NEVER activated by this field — see billingEnabled. */
  priceCentsMonthly: number;
  /** Always false until real billing rules + a payment provider exist. Plans are architecture/config only. */
  billingEnabled: false;
  entitlements: string[]; commissionPercentOverride?: number | null;
  active: boolean; createdAt: string;
}
export interface LegalPageRevision { at: string; by: string; titleFr: string; bodyFr: string; status: string; }
export interface LegalPage {
  id: string; slug: string;
  title: LocalizedText;
  /** Plain text, paragraphs separated by blank lines; lines starting with "## " render as headings. */
  body: LocalizedText;
  summary?: Partial<LocalizedText>;
  status: "published" | "draft";
  /** "pending" = awaiting Moroccan legal review (public banner shown); "validated" = reviewed by counsel. */
  reviewStatus: "pending" | "validated";
  /** Admin-only flags for provisions requiring legal validation. Never rendered publicly. */
  validationNotes?: string;
  updatedAt: string; updatedBy: string;
  revisions?: LegalPageRevision[];
}
export interface DB {
  users: User[]; merchants: Merchant[]; categories: Category[]; products: Product[];
  inventoryMovements: InventoryMovement[]; messages: OrderMessage[]; parentOrders: ParentOrder[]; returns: ReturnRequest[]; idempotency: IdempotencyRecord[]; carts: Cart[]; orders: Order[]; deliveries: Delivery[];
  couriers: Courier[]; payments: Payment[]; settlements: Settlement[]; notifications: NotificationRec[];
  reports: Report[]; questions: Question[]; reviews: Review[]; analytics: AnalyticsEvent[];
  auditLogs: AuditLog[]; promotions: Promotion[]; sessions: Session[]; adminInvitations: AdminInvitation[]; qrCampaigns: QrCampaign[];
  legalPages: LegalPage[]; merchantPromotions: MerchantPromotion[]; subscriptionPlans: SubscriptionPlan[];
  settings: Record<string, string>;
}
