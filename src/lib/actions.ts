import { loadDB, mutate, transact } from "./db";
import { uid, orderCode, variantPrice, validMoroccanPhone, deliveryOtp, findIdempotentParent, promoDiscountCents, effectiveCommissionPercent } from "./logic";
import type { Order, Fulfilment, DB, Product, Variant, InventoryMovement, ParentOrder, Delivery } from "./types";
import { ONLINE_PAYMENT_CONFIGURED } from "./payments";

export function audit(db: DB, actor: { id: string; name: string }, action: string, target: string, previous?: string, next?: string, meta?: string) {
  db.auditLogs.unshift({ id: uid(), actorId: actor.id, actorName: actor.name, action, target, previous, next, meta, createdAt: new Date().toISOString() });
}
export function notify(db: DB, n: { userId?: string; merchantId?: string; title: string; body: string; type: string }) {
  db.notifications.unshift({ id: uid(), ...n, read: false, createdAt: new Date().toISOString() });
}
export function merchantOwnerId(db: DB, merchantId: string) { return db.merchants.find((m) => m.id === merchantId)?.ownerUserId; }

export function getOrCreateCart(db: DB, userId: string | null | undefined, guest: string) {
  let cart = db.carts.find((c) => (userId ? c.userId === userId : !c.userId && c.guestId === guest));
  if (!cart) { cart = { id: uid(), userId: userId || undefined, guestId: guest, items: [], updatedAt: new Date().toISOString() }; db.carts.push(cart); }
  if (userId && !cart.userId) cart.userId = userId;
  return cart;
}
export function cartEnriched(cartId: string) {
  const db = loadDB();
  const cart = db.carts.find((c) => c.id === cartId);
  if (!cart) return { items: [], groups: [] as any[], totalCents: 0 };
  const items = cart.items.map((it) => {
    const p = db.products.find((x) => x.id === it.productId);
    const m = p ? db.merchants.find((x) => x.id === p.merchantId) : undefined;
    const v = p?.variants.find((x) => x.id === it.variantId);
    return { ...it, product: p, merchant: m, variant: v, unitPriceCents: p ? variantPrice(p, it.variantId) : 0, available: !!p && p.status === "active" && !!m && m.status === "active" };
  }).filter((i) => i.product);
  const groupsMap = new Map<string, any>();
  for (const i of items) {
    const mid = i.product!.merchantId;
    if (!groupsMap.has(mid)) groupsMap.set(mid, { merchant: i.merchant, items: [], subtotalCents: 0 });
    groupsMap.get(mid).items.push(i); groupsMap.get(mid).subtotalCents += i.unitPriceCents * i.qty;
  }
  return { items, groups: [...groupsMap.values()], totalCents: items.reduce((s, i) => s + i.unitPriceCents * i.qty, 0) };
}


/** Single guarded path for EVERY stock change. Rejects negative stock, always writes the movement ledger (actor, timestamp, delta, before/after, reason) and alerts the merchant when stock crosses the low-stock threshold. Callers must run inside mutate() so the check+update is atomic. */
export function applyStockDelta(db: DB, product: Product, variantId: string | undefined, delta: number, reason: string, byUserId: string): { movement?: InventoryMovement; error?: string } {
  const v = product.variants.find((x) => x.id === variantId) || product.variants[0];
  if (!v) return { error: "Variante introuvable pour « " + product.name + " »." };
  if (!Number.isInteger(delta) || delta === 0) return { error: "Variation de stock nulle ou invalide." };
  const before = v.stock; const after = before + delta;
  if (after < 0) return { error: `Stock insuffisant pour « ${product.name} » (${v.name}) : ${before} en stock, variation ${delta} refusée (stock négatif interdit).` };
  v.stock = after;
  const movement: InventoryMovement = { id: uid(), productId: product.id, variantId: v.id, delta, before, after, reason: reason || "Ajustement manuel", byUserId, createdAt: new Date().toISOString() };
  db.inventoryMovements.unshift(movement);
  const threshold = parseInt(db.settings.lowStockThreshold || "5");
  if (after <= threshold && (before > threshold || (before === 0 && delta > 0))) {
    notify(db, { merchantId: product.merchantId, userId: merchantOwnerId(db, product.merchantId), title: "Stock faible : " + product.name, body: `Variante ${v.name} — plus que ${after} article(s) (seuil ${threshold}). SKU ${v.sku}`, type: "low_stock" });
  }
  return { movement };
}

export function deliveryFee(db: DB, city: string, subtotalCents: number, fulfilment: Fulfilment): number {
  if (fulfilment === "pickup") return 0;
  const freeAbove = parseInt(db.settings.freeDeliveryAboveCents || "50000");
  if (subtotalCents >= freeAbove) return 0;
  const isTangier = /tanger|tangier|طنجة/i.test(city);
  return parseInt(isTangier ? db.settings.deliveryFeeTangierCents : db.settings.deliveryFeeOtherCents);
}

export interface CheckoutInput { name: string; phone: string; city: string; district: string; address: string; notes?: string; paymentMethod: "cod" | "online"; fulfilmentByMerchant?: Record<string, Fulfilment>; promoCode?: string; qrMerchantId?: string; campaignId?: string; campaignMerchantId?: string; }

export function checkout(userId: string | null, guest: string, input: CheckoutInput, idempotencyKey?: string) {
  // ONE transaction: idempotency replay → full server-side revalidation →
  // stock reservation + parent/child creation. Any error discards the draft:
  // no partial orders, no stock moved, cart untouched.
  return transact((db) => {
    if (idempotencyKey) {
      const existing = findIdempotentParent(db.parentOrders, idempotencyKey, userId, guest);
      if (existing) return { parent: existing, orders: db.orders.filter((o) => o.parentId === existing.id), deduplicated: true as const };
    }
    // Type-confusion guard: coerce every client string field before use, so
    // numbers/objects/arrays produce a clean validation error, never a 500.
    const S = (v: unknown): string => (typeof v === "string" ? v : v == null ? "" : String(v));
    input = { ...input, name: S(input.name), city: S(input.city), district: S(input.district), address: S(input.address), phone: S(input.phone), notes: input.notes != null ? S(input.notes) : undefined, promoCode: input.promoCode != null ? S(input.promoCode) : undefined };
    if (typeof input.fulfilmentByMerchant !== "object" || input.fulfilmentByMerchant === null) input.fulfilmentByMerchant = {};
    if (!input.name.trim() || !input.city.trim() || !input.district.trim() || !input.address.trim()) return { error: "Champs obligatoires manquants / Missing required fields." };
    if (!validMoroccanPhone(input.phone || "")) return { error: "Numéro de téléphone marocain invalide (ex: 0612345678)." };
    if (input.paymentMethod === "online" && !ONLINE_PAYMENT_CONFIGURED()) return { error: "ONLINE_PAYMENT_NOT_CONFIGURED: le paiement en ligne n'est pas configuré chez un prestataire réel. Utilisez le paiement à la livraison." };
    const cart = getOrCreateCart(db, userId, guest);
    if (!cart.items.length) return { error: "Panier vide." };

    // Server-side enrichment from the draft (prices/stock NEVER trusted from the client).
    interface Line { product: Product; variant?: Variant; qty: number; unitPriceCents: number; }
    const groups = new Map<string, { merchant: DB["merchants"][number]; lines: Line[] }>();
    for (const it of cart.items) {
      const prod = db.products.find((x) => x.id === it.productId);
      if (!prod || prod.status !== "active") return { error: "Un article du panier n'est plus disponible : " + (prod?.name || it.productId) };
      const merchant = db.merchants.find((x) => x.id === prod.merchantId);
      if (!merchant) return { error: "Boutique introuvable pour « " + prod.name + " »." };
      const variant = prod.variants.find((x) => x.id === it.variantId) || prod.variants[0];
      if (!variant) return { error: "Variante introuvable pour « " + prod.name + " »." };
      const g = groups.get(merchant.id) || { merchant, lines: [] };
      g.lines.push({ product: prod, variant, qty: it.qty, unitPriceCents: variantPrice(prod, variant.id) });
      groups.set(merchant.id, g);
    }
    // Aggregate demand per variant across ALL groups first.
    const need = new Map<string, number>();
    for (const g of groups.values()) for (const l of g.lines) { const k = l.product.id + ":" + (l.variant?.id || ""); need.set(k, (need.get(k) || 0) + l.qty); }
    for (const [k, qty] of need) {
      const [pid, vid] = k.split(":");
      const prod = db.products.find((x) => x.id === pid);
      const v = prod?.variants.find((x) => x.id === vid) || prod?.variants[0];
      if (!prod || !v || v.stock < qty) return { error: `Stock insuffisant pour « ${prod?.name || "?"} » (${v?.name || ""}). Stock: ${v?.stock ?? 0}, demandé: ${qty}.` };
    }

    const commissionPct = parseFloat(db.settings.commissionPercent || "12");
    const freshCode = () => { let c = orderCode(); while (db.parentOrders.some((x) => x.code === c) || db.orders.some((x) => x.code === c)) c = orderCode(); return c; };
    const now = new Date().toISOString();
    const parent: ParentOrder = {
      id: uid(), code: freshCode(), customerUserId: userId || undefined, guestId: userId ? undefined : guest,
      customerName: input.name.trim(), phone: input.phone, city: input.city.trim(), district: input.district.trim(), address: input.address.trim(),
      notes: input.notes?.trim() || undefined, paymentMethod: input.paymentMethod === "online" ? "online" : "cod",
      subtotalCents: 0, discountCents: 0, deliveryFeeCents: 0, totalCents: 0, merchantOrderIds: [], idempotencyKey: idempotencyKey || "", createdAt: now, updatedAt: now,
    };
    const children: Order[] = [];
    for (const g of groups.values()) {
      const merchant = g.merchant;
      if (merchant.status !== "active" || merchant.verificationStatus !== "verified") return { error: "Une boutique du panier n'est plus active/vérifiée : " + merchant.name };
      const fulfilment: Fulfilment = input.fulfilmentByMerchant?.[merchant.id] || merchant.deliveryMethods[0] || "courier";
      if (!merchant.deliveryMethods.includes(fulfilment)) return { error: "Mode de remise non proposé par " + merchant.name };
      const subtotal = g.lines.reduce((s, l) => s + l.unitPriceCents * l.qty, 0);
      const dFee = deliveryFee(db, input.city, subtotal, fulfilment);
      // Merchant-funded promotion (server-side only; browser amounts are never trusted).
      // Explicit code wins; otherwise an automatic store-wide promo applies. Usage is
      // counted inside this transaction, so failed checkouts never consume a use.
      let discount = 0; let appliedPromo: { id: string } | undefined;
      const promos = (db.merchantPromotions || []).filter((x) => x.merchantId === merchant.id && x.active && new Date(x.startsAt) <= new Date(now) && new Date(x.endsAt) >= new Date(now) && (x.usageLimit == null || x.usageCount < x.usageLimit));
      const wanted = (input.promoCode || "").trim().toUpperCase();
      const promo = (wanted ? promos.find((x) => (x.code || "").toUpperCase() === wanted) : undefined) || promos.find((x) => x.scope === "store" && !x.code);
      if (promo) {
        const scoped = promo.scope === "product" ? g.lines.filter((l) => l.product.id === promo.productId).reduce((s, l) => s + l.unitPriceCents * l.qty, 0) : subtotal;
        discount = promoDiscountCents(promo.kind, promo.value, scoped);
        if (discount > 0) { appliedPromo = promo; promo.usageCount += 1; }
      }
      const discountedGoods = subtotal - discount;
      const pct = effectiveCommissionPercent(merchant, db.subscriptionPlans, commissionPct);
      const commission = Math.round(discountedGoods * pct / 100);
      const courierFee = fulfilment === "courier" ? dFee : 0;
      const child: Order = {
        id: uid(), code: freshCode(), parentId: parent.id, customerUserId: userId || undefined, customerName: input.name.trim(), phone: input.phone, city: input.city.trim(),
        district: input.district.trim(), address: input.address.trim(), notes: input.notes?.trim() || undefined, merchantId: merchant.id,
        items: g.lines.map((l) => ({ productId: l.product.id, variantId: l.variant?.id, name: l.product.name, variantName: l.variant?.name, sku: l.variant?.sku || l.product.sku, unitPriceCents: l.unitPriceCents, qty: l.qty })),
        subtotalCents: subtotal, deliveryFeeCents: dFee, discountCents: discount, totalCents: discountedGoods + dFee,
        commissionCents: commission, merchantPayoutCents: discountedGoods - commission, courierFeeCents: courierFee,
        paymentMethod: parent.paymentMethod, paymentStatus: parent.paymentMethod === "cod" ? "cod_due" : "pending_provider",
        status: "placed", fulfilment, deliveryOtp: deliveryOtp(), qrAttributed: input.qrMerchantId === merchant.id,
        promotionId: appliedPromo?.id,
        attributionCampaignId: input.campaignId && input.campaignMerchantId === merchant.id ? input.campaignId : undefined,
        attributionSource: input.campaignId && input.campaignMerchantId === merchant.id ? "campaign" : input.qrMerchantId === merchant.id ? "qr" : undefined,
        history: [{ status: "placed", at: now, by: input.name.trim() }], createdAt: now, updatedAt: now,
      };
      // Reserve stock inside the same transaction (ledger entry per line).
      for (const l of g.lines) {
        const r = applyStockDelta(db, l.product, l.variant?.id, -l.qty, "Vente — commande " + child.code, userId || guest);
        if (r.error) return { error: r.error };
        l.product.salesCount += l.qty;
      }
      if (fulfilment === "pickup") child.pickupCode = deliveryOtp();
      if (fulfilment === "courier" || fulfilment === "third_party" || fulfilment === "merchant_delivery") {
        const provider = fulfilment === "courier" ? "courier_manuel" : fulfilment === "third_party" ? "third_party" : "merchant_fleet";
        const dStatus = fulfilment === "merchant_delivery" ? "awaiting_merchant" : "awaiting_courier";
        const del: Delivery = { id: uid(), orderId: child.id, merchantId: merchant.id, provider, feeCents: dFee, status: dStatus, attempts: 1, pickupAddress: merchant.address + ", " + merchant.district + ", " + merchant.city, destination: input.address + ", " + input.district + ", " + input.city, history: [{ status: dStatus, at: now, by: "Système (checkout)" }], createdAt: now, updatedAt: now };
        db.deliveries.unshift(del); child.deliveryId = del.id;
      }
      db.orders.unshift(child); children.push(child);
      parent.merchantOrderIds.push(child.id);
      parent.subtotalCents += subtotal; parent.discountCents = (parent.discountCents || 0) + discount; parent.deliveryFeeCents += dFee;
      db.payments.unshift({ id: uid(), orderId: child.id, merchantId: merchant.id, method: child.paymentMethod, productCents: subtotal, discountCents: discount, deliveryCents: dFee, commissionCents: commission, courierFeeCents: courierFee, merchantPayoutCents: discountedGoods - commission, codRemittedCents: 0, settlementModel: (db.settings.codSettlementModel === "A" ? "A" : "B"), status: child.paymentMethod === "cod" ? "cod_due" : "pending_provider", createdAt: now });
      notify(db, { userId: merchantOwnerId(db, merchant.id), merchantId: merchant.id, title: "Nouvelle commande " + child.code, body: `${subtotal / 100} MAD — ${input.name} (${input.city}) · commande ${parent.code}`, type: "order_new" });
    }
    parent.totalCents = parent.subtotalCents - (parent.discountCents || 0) + parent.deliveryFeeCents;
    db.parentOrders.unshift(parent);
    if (idempotencyKey) db.idempotency.unshift({ id: uid(), key: idempotencyKey, userId: userId || undefined, guestId: userId ? undefined : guest, parentId: parent.id, createdAt: now });
    if (userId) notify(db, { userId, title: "Commande confirmée " + parent.code, body: `Merci ${input.name}. ${children.length} boutique(s) vont confirmer votre commande.`, type: "order_placed" });
    cart.items = [];
    return { parent, orders: children };
  }, (r) => !!(r as any).error) as { parent: ParentOrder; orders: Order[]; deduplicated?: boolean } | { error: string };
}

export function restock(db: DB, order: Order, by: string) {
  for (const i of order.items) {
    const p = db.products.find((x) => x.id === i.productId); if (!p) continue;
    const v = p.variants.find((x) => x.id === i.variantId) || p.variants[0]; if (!v) continue;
    applyStockDelta(db, p, v.id, i.qty, "Retour/annulation — commande " + order.code, by);
    p.salesCount = Math.max(0, p.salesCount - i.qty);
  }
}

/** Restock explicit item lines (returns). Mirrors restock() but for arbitrary subsets. */
export function restockItems(db: DB, items: { productId: string; variantId?: string; qty: number }[], reason: string, byUserId: string) {
  for (const i of items) {
    const p = db.products.find((x) => x.id === i.productId); if (!p) continue;
    const v = p.variants.find((x) => x.id === i.variantId) || p.variants[0]; if (!v) continue;
    applyStockDelta(db, p, v.id, i.qty, reason, byUserId);
    p.salesCount = Math.max(0, p.salesCount - i.qty);
  }
}

/**
 * Claw back the merchant payout for refunded goods (commission share is
 * returned by Catch proportionally). Adjusts the pending settlement; if it
 * was already paid out, books a negative pending settlement to net against
 * the next payout. Returns the payout reduction in cents.
 */
export function adjustSettlementForRefund(db: DB, order: Order, goodsRefundCents: number): number {
  // Commission was charged on the discounted (paid) goods, so claw back its share of that base.
  const paidBase = Math.max(0, order.subtotalCents - (order.discountCents || 0));
  const share = paidBase > 0 ? order.commissionCents / paidBase : 0;
  const commissionClawback = Math.round(goodsRefundCents * share);
  const reduction = Math.max(0, goodsRefundCents - commissionClawback);
  if (reduction <= 0) return 0;
  const st = db.settlements.find((s) => s.orderId === order.id && s.status === "pending");
  if (st) {
    st.amountCents -= reduction;
    if (st.amountCents < 0) {
      const excess = st.amountCents; st.amountCents = 0;
      db.settlements.unshift({ id: uid(), merchantId: order.merchantId, orderId: order.id, amountCents: excess, model: st.model, status: "pending", createdAt: new Date().toISOString() });
    }
  } else {
    db.settlements.unshift({ id: uid(), merchantId: order.merchantId, orderId: order.id, amountCents: -reduction, model: "B", status: "pending", createdAt: new Date().toISOString() });
  }
  return reduction;
}

/**
 * Single completion path for a delivered child order (merchant hand-delivery,
 * courier OTP delivery, pickup confirmation). Keeps every amount separate:
 * payment.productCents (goods), payment.deliveryCents (customer delivery
 * charge), payment.commissionCents (platform fee), payment.courierFeeCents
 * (courier charge) and the merchant payout (goods − commission) booked as a
 * pending settlement. COD cash is recorded with WHO collected it and when;
 * remittance to Catch is tracked separately (codRemittedCents).
 */
export function completeDelivery(db: DB, order: Order, opts: { actorName: string; collectedByType: "merchant" | "courier"; collectedById?: string }) {
  const now = new Date().toISOString();
  order.status = "delivered";
  order.updatedAt = now;
  if (order.paymentMethod === "cod") order.paymentStatus = "cod_collected";
  const pay = db.payments.find((p) => p.orderId === order.id);
  if (pay) {
    if (order.paymentMethod === "cod") {
      pay.status = "cod_collected";
      pay.codCollectedCents = order.totalCents;
      pay.codCollectedByType = opts.collectedByType;
      pay.codCollectedById = opts.collectedById;
      pay.codCollectedAt = now;
      if (pay.codRemittedCents === undefined) pay.codRemittedCents = 0;
    }
  }
  if (!db.settlements.some((s) => s.orderId === order.id)) {
    db.settlements.push({ id: uid(), merchantId: order.merchantId, orderId: order.id, amountCents: order.merchantPayoutCents, model: pay?.settlementModel || (db.settings.codSettlementModel === "A" ? "A" : "B"), status: "pending", createdAt: now });
  }
  if (order.deliveryId) {
    const del = db.deliveries.find((x) => x.id === order.deliveryId);
    if (del && del.status !== "delivered") {
      del.status = "delivered"; del.deliveredAt = now; del.updatedAt = now;
      del.history.push({ status: "delivered", at: now, by: opts.actorName });
    }
  }
  order.history.push({ status: "delivered", at: now, by: opts.actorName });
}
