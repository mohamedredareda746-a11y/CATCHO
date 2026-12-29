import { loadDB, mutate, hashPassword, verifyPassword, dummyVerify } from "./db";
import { slugFromName, uniqueSlug, normalizeTerms } from "./logic";
import { uid, slugify, productStock, hasPerm, ADMIN_ROLE_PERMS, ADMIN_PERMISSIONS, merchantPermsFor, MERCHANT_PERMISSIONS, findDuplicateSku, deriveParentStatus, computeReturnRefundCents, canDeliveryTransition, codOutstandingCents, deliveryOtp, adminEffectivePerms, canManageAdmin, canGrantAdminRole, canGrantPermissions, isLastActiveBoss, campaignCodeFromName, merchantEntitlements, hasEntitlement, ENTITLEMENT_CATALOG, planById, applyRealSignals } from "./logic";
import { createHash } from "crypto";
import { audit, notify, getOrCreateCart, cartEnriched, checkout, restock, merchantOwnerId, applyStockDelta, restockItems, adjustSettlementForRefund, completeDelivery } from "./actions";
import { paymentProviderStatus, ONLINE_PAYMENT_CONFIGURED } from "./payments";
import { startSession, publicUser, appUserFromSupabase } from "./auth";
import { isSupabaseConfigured } from "./supabase/client";
import { createServerClientInstance } from "./supabase/server";
import { createServiceClient } from "./supabase/admin";
import { canCustomerCancelOrder } from "./authz";
import type { User, Fulfilment, ReturnRequest, Courier, AdminInvitation, QrCampaign, MerchantPromotion, SubscriptionPlan, Order } from "./types";

type Ctx = { user: User | null; guest: string; qrMerchantId?: string; campaign?: { campaignId: string; merchantId: string; code: string } };
const err = (m: string, s = 400) => ({ status: s, json: { error: m } });

/** Brute-force guard for 6-digit delivery/pickup codes: 5 failures lock the
 *  code for 15 minutes (per order). Every failure is audited. In-memory by
 *  design for the local adapter; the Supabase deployment should move this to
 *  a counter column + RPC (documented in the launch-readiness report). */
const otpAttempts = new Map<string, { n: number; lockedUntil: number }>();
function otpLocked(orderId: string): boolean {
  const cur = otpAttempts.get(orderId);
  return !!cur && cur.lockedUntil > Date.now();
}
function otpFail(orderId: string): void {
  const cur = otpAttempts.get(orderId) || { n: 0, lockedUntil: 0 };
  cur.n += 1;
  if (cur.n >= 5) { cur.lockedUntil = Date.now() + 15 * 60 * 1000; cur.n = 0; }
  otpAttempts.set(orderId, cur);
}
function otpOk(orderId: string): void { otpAttempts.delete(orderId); }
const OTP_LOCKED_MSG = "Code temporairement bloqué après plusieurs échecs. Réessayez dans 15 minutes ou contactez le support Catch.";
const ok = (json: any, s = 200) => ({ status: s, json });

/** Recompute a product's aggregate rating from VISIBLE reviews only. */
function recomputeRating(d: ReturnType<typeof loadDB>, productId: string) {
  const p = d.products.find((x) => x.id === productId);
  if (!p) return;
  const vis = d.reviews.filter((r) => r.productId === productId && (r.status || "visible") === "visible");
  p.ratingSum = vis.reduce((s, r) => s + r.rating, 0);
  p.ratingCount = vis.length;
}

async function handleInner(action: string, body: any, ctx: Ctx) {
  const db = loadDB();
  const u = ctx.user;
  switch (action) {
    // ---------- AUTH ----------
    case "me": return ok({ user: publicUser(u) });
    case "register": {
      const { name, email, password, phone, city } = body;
      if (!name || !email || !password || String(password).length < 8) return err("Nom, e-mail et mot de passe (8+ caractères) requis.");
      if (isSupabaseConfigured()) {
        // Public sign-up: Supabase Auth + DB trigger creates a CUSTOMER profile only.
        // account_role can never be self-assigned (see 0002 handle_new_user).
        const supabase = createServerClientInstance();
        if (!supabase) return err("Authentification indisponible.", 503);
        const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { full_name: name, phone: phone || "", city: city || "Tanger" } } });
        if (error || !data.user) return err("Inscription impossible pour cet e-mail.");
        const { data: signed, error: signErr } = await supabase.auth.signInWithPassword({ email, password });
        if (signErr || !signed.user) return ok({ pendingConfirmation: true, user: null }, 201);
        const appUser = await appUserFromSupabase(supabase, signed.user.id, email);
        return ok({ user: publicUser(appUser) }, 201);
      }
      if (db.users.some((x) => x.email.toLowerCase() === String(email).toLowerCase())) return err("Un compte existe déjà avec cet e-mail.");
      const { hash, salt } = hashPassword(password);
      const user: User = { id: uid(), name, email, phone, city, passwordHash: hash, passwordSalt: salt, role: "customer", status: "active", createdAt: new Date().toISOString() };
      mutate((d) => { d.users.push(user); });
      startSession(user.id);
      return ok({ user: publicUser(loadDB().users.find((x) => x.id === user.id)!) }, 201);
    }
    case "login": {
      const { email, password } = body;
      if (isSupabaseConfigured()) {
        const supabase = createServerClientInstance();
        if (!supabase) return err("Authentification indisponible.", 503);
        const { data: signed, error } = await supabase.auth.signInWithPassword({ email: email || "", password: password || "" });
        if (error || !signed.user) return err("Identifiants invalides.", 401);
        const appUser = await appUserFromSupabase(supabase, signed.user.id, email);
        if (!appUser) { await supabase.auth.signOut(); return err("Compte suspendu ou introuvable.", 403); }
        return ok({ user: publicUser(appUser) });
      }
      const user = db.users.find((x) => x.email.toLowerCase() === String(email || "").toLowerCase());
      if (!user || user.status !== "active") { dummyVerify(password || ""); return err("Identifiants invalides.", 401); }
      if (!verifyPassword(password || "", user.passwordHash, user.passwordSalt)) return err("Identifiants invalides.", 401);
      startSession(user.id);
      if (ctx.guest) mutate((d) => {
        const g = d.carts.find((c) => !c.userId && c.guestId === ctx.guest);
        if (g?.items.length) {
          const uc = getOrCreateCart(d, user.id, ctx.guest);
          for (const it of g.items) {
            const prod = d.products.find((x) => x.id === it.productId);
            const v = prod?.variants.find((x) => x.id === it.variantId) || prod?.variants[0];
            if (!prod || !v) continue;
            const ex = uc.items.find((i) => i.productId === it.productId && (i.variantId || v.id) === v.id);
            const capped = Math.min((ex?.qty || 0) + it.qty, v.stock);
            if (capped <= 0) continue;
            if (ex) ex.qty = capped; else uc.items.push({ productId: it.productId, variantId: v.id, qty: capped });
          }
          g.items = []; uc.updatedAt = new Date().toISOString();
        }
      });
      return ok({ user: publicUser(user) });
    }
    case "logout": { const { endSession } = await import("./auth"); await endSession(); return ok({ ok: true }); }

    // ---------- CART ----------
    case "cart:get": {
      const cart = getOrCreateCart(db, u?.id, ctx.guest);
      return ok({ cartId: cart.id, ...cartEnriched(cart.id) });
    }
    case "cart:add": {
      const { productId, variantId, qty = 1 } = body;
      const qtyNum = parseInt(String(qty));
      if (!isFinite(qtyNum) || qtyNum < 1 || qtyNum > 99) return err("Quantité invalide (1 à 99).");
      return mutate((d) => {
        const p = d.products.find((x) => x.id === productId);
        if (!p || p.status !== "active") return err("Produit indisponible.");
        const m = d.merchants.find((x) => x.id === p.merchantId);
        if (!m || m.status !== "active" || m.verificationStatus !== "verified") return err("Cette boutique ne peut plus vendre.");
        const v = p.variants.find((x) => x.id === variantId) || p.variants[0];
        if (!v) return err("Variante introuvable.");
        const cart = getOrCreateCart(d, u?.id, ctx.guest);
        const ex = cart.items.find((i) => i.productId === productId && (i.variantId || v.id) === v.id);
        const want = (ex?.qty || 0) + qtyNum;
        if (want > v.stock) return err(`Stock insuffisant : seulement ${v.stock} disponible(s).`);
        if (ex) ex.qty = want; else cart.items.push({ productId, variantId: v.id, qty: qtyNum });
        cart.updatedAt = new Date().toISOString();
        return ok({ cartId: cart.id, ...cartEnriched(cart.id) });
      });
    }
    case "cart:setQty": {
      const { productId, variantId, qty } = body;
      return mutate((d) => {
        const cart = getOrCreateCart(d, u?.id, ctx.guest);
        const it = cart.items.find((i) => i.productId === productId && i.variantId === variantId);
        if (!it) return err("Article introuvable dans le panier.");
        const p = d.products.find((x) => x.id === productId)!;
        const v = p.variants.find((x) => x.id === variantId);
        if (qty <= 0) cart.items = cart.items.filter((i) => i !== it);
        else if (v && qty > v.stock) return err(`Stock insuffisant : ${v.stock} max.`);
        else it.qty = qty;
        return ok({ cartId: cart.id, ...cartEnriched(cart.id) });
      });
    }
    case "cart:remove": {
      return mutate((d) => {
        const cart = getOrCreateCart(d, u?.id, ctx.guest);
        cart.items = cart.items.filter((i) => !(i.productId === body.productId && i.variantId === body.variantId));
        return ok({ cartId: cart.id, ...cartEnriched(cart.id) });
      });
    }

    // ---------- CHECKOUT / ORDERS ----------
    case "checkout": {
      const idemKey = String(body.idempotencyKey || "").slice(0, 128) || undefined;
      const r = checkout(u?.id || null, ctx.guest, { ...body.input, qrMerchantId: ctx.qrMerchantId, campaignId: ctx.campaign?.campaignId, campaignMerchantId: ctx.campaign?.merchantId }, idemKey) as any;
      if (r.error || !r.parent) return err(r.error || "Échec de la commande.");
      return ok({ parent: parentView(loadDB(), r.parent), orders: r.orders, deduplicated: !!r.deduplicated }, r.deduplicated ? 200 : 201);
    }
    case "site:settings": {
      // Public, read-only checkout settings. Delivery pricing is read from the
      // admin settings (AUD-07 — no hardcoded threshold in the UI) and online
      // payment is only advertised when a REAL gateway adapter is configured
      // (AUD-04 — the server rejects `paymentMethod=online` regardless).
      return ok({
        freeDeliveryAboveCents: parseInt(db.settings.freeDeliveryAboveCents || "0") || 0,
        deliveryFeeTangierCents: parseInt(db.settings.deliveryFeeTangierCents || "0") || 0,
        deliveryFeeOtherCents: parseInt(db.settings.deliveryFeeOtherCents || "0") || 0,
        currency: db.settings.currency || "MAD",
        onlinePaymentConfigured: ONLINE_PAYMENT_CONFIGURED(),
      });
    }
    case "site:footer": {
      // Public, read-only navigation data for the header side drawer + footer:
      // real departments (with live product counts) and popular products.
      const verifiedActive = new Set(db.merchants.filter((m) => m.status === "active" && m.verificationStatus === "verified").map((m) => m.id));
      // AUD-02: popularity comes from real orders / view events / reviews only.
      const prods = applyRealSignals(db.products.filter((x) => x.status === "active" && verifiedActive.has(x.merchantId)), db);
      const countOf = (cid: string) => prods.filter((x) => x.categoryId === cid).length;
      const imgOf = (x: any) => x.gallery?.[0]?.url || x.images?.[0] || undefined;
      const categories = db.categories.filter((c) => !c.parentId && c.active !== false).map((c) => {
        const children = db.categories.filter((s) => s.parentId === c.id && s.active !== false)
          .map((s) => ({ id: s.id, slug: s.slug, icon: s.icon || "", name: s.name, count: countOf(s.id) }));
        const count = countOf(c.id) + children.reduce((a, s) => a + s.count, 0);
        const image = c.image || prods.find((x) => x.categoryId === c.id)?.images?.[0] || children.map((s) => prods.find((x) => x.categoryId === s.id)?.images?.[0]).find(Boolean);
        return { id: c.id, slug: c.slug, icon: c.icon || "", image, name: c.name, count, children };
      }).filter((c) => c.count > 0);
      const popular = [...prods].sort((a, b) => (b.salesCount * 10 + b.views) - (a.salesCount * 10 + a.views)).slice(0, 6)
        .map((x) => ({ id: x.id, slug: (x as any).slug || x.id, name: x.name, nameAr: (x as any).nameAr, image: imgOf(x), priceCents: x.priceCents }));
      return ok({ categories, popular });
    }
    case "orders:mine": {
      if (!u) {
        const phone = body.phone;
        if (!phone) return err("Connectez-vous ou indiquez votre téléphone.", 401);
        const parents = db.parentOrders.filter((p) => p.phone === phone).map((p) => parentView(db, p));
        const orphans = db.orders.filter((o) => o.phone === phone && !o.parentId).map((o) => orphanView(db, o));
        return ok({ parents: [...parents, ...orphans], orders: parents.flatMap((p) => p.children) });
      }
      const parents = db.parentOrders.filter((p) => p.customerUserId === u.id).map((p) => parentView(db, p));
      const orphans = db.orders.filter((o) => o.customerUserId === u.id && !o.parentId).map((o) => orphanView(db, o));
      const allParents = [...parents, ...orphans].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      const childIds = new Set(allParents.flatMap((p) => p.children.map((c: any) => c.id)));
      return ok({ parents: allParents, orders: allParents.flatMap((p) => p.children), messages: db.messages.filter((mg) => childIds.has(mg.orderId)), returns: db.returns.filter((r) => r.customerUserId === u.id) });
    }
    case "orders:cancelByCustomer": {
      return mutate((d) => {
        const o = d.orders.find((x) => x.id === body.orderId);
        if (!o) return err("Commande introuvable.", 404);
        if (!canCustomerCancelOrder(u, o)) {
          if (!u) return err("Connectez-vous pour annuler votre commande.", 401);
          if (o.customerUserId !== u.id) return err("Accès refusé.", 403);
          return err("Cette commande ne peut plus être annulée en ligne. Contactez le vendeur.");
        }
        o.status = "cancelled"; o.history.push({ status: "cancelled", at: new Date().toISOString(), by: o.customerName, note: body.reason || "Annulation client" });
        restock(d, o, u?.id || "customer");
        const pay = d.payments.find((p) => p.orderId === o.id); if (pay) pay.status = "cancelled";
        audit(d, u || { id: "guest", name: o.customerName }, "order.cancel_customer", o.code);
        notify(d, { userId: merchantOwnerId(d, o.merchantId), merchantId: o.merchantId, title: "Commande annulée " + o.code, body: body.reason || "Annulation par le client", type: "order_cancelled" });
        return ok({ order: o });
      });
    }
    case "orders:cancelParent": {
      if (!u) return err("401", 401);
      return mutate((d) => {
        const parent = d.parentOrders.find((x) => x.id === body.parentId && x.customerUserId === u.id);
        if (!parent) return err("Commande introuvable.", 404);
        let cancelled = 0;
        for (const o of d.orders.filter((x) => x.parentId === parent.id)) {
          if (!canCustomerCancelOrder(u, o)) continue;
          o.status = "cancelled";
          o.history.push({ status: "cancelled", at: new Date().toISOString(), by: u.name, note: body.reason || "Annulation client (commande " + parent.code + ")" });
          restock(d, o, u.id);
          const pay = d.payments.find((pp) => pp.orderId === o.id); if (pay) pay.status = "cancelled";
          notify(d, { merchantId: o.merchantId, userId: merchantOwnerId(d, o.merchantId), title: "Commande annulée " + o.code, body: "Commande parent " + parent.code + " annulée par le client — stock restauré.", type: "order_cancelled" });
          audit(d, u!, "order.cancel_parent", parent.code, "", o.code + " cancelled");
          cancelled++;
        }
        if (!cancelled) return err("Plus aucune boutique de cette commande ne peut être annulée en ligne. Contactez les vendeurs.");
        return ok({ parent: parentView(d, parent) });
      });
    }
    case "orders:review": {
      if (!u) return err("Connectez-vous pour laisser un avis.", 401);
      return mutate((d) => {
        const o = d.orders.find((x) => x.id === body.orderId);
        if (!o || o.customerUserId !== u.id || o.status !== "delivered") return err("Vous pouvez noter uniquement les commandes livrées.");
        const item = body.productId ? o.items.find((i) => i.productId === body.productId) : o.items[0];
        if (!item) return err("Article introuvable dans cette commande.");
        if (d.reviews.some((r) => r.orderId === o.id && r.productId === item.productId)) return err("Vous avez déjà noté cet article pour cette commande.");
        const rating = Math.min(5, Math.max(1, parseInt(body.rating || "5")));
        const images = Array.isArray(body.images) ? body.images.filter((x: any) => typeof x === "string" && x.trim()).slice(0, 4).map((x: string) => x.slice(0, 1000)) : undefined;
        d.reviews.unshift({ id: uid(), productId: item.productId, orderId: o.id, userId: u.id, name: u.name, rating, comment: String(body.comment || "").slice(0, 1000), createdAt: new Date().toISOString(), status: "visible", verifiedPurchase: true, variantName: item.variantName, images });
        recomputeRating(d, item.productId);
        return ok({ ok: true });
      });
    }
    case "merchant:reviewsList": {
      const g = gateMerchant(db, u, "products.manage"); if (g.error) return g.error; const m = g.merchant;
      const mine = new Set(db.products.filter((x) => x.merchantId === m.id).map((x) => x.id));
      return ok({ reviews: db.reviews.filter((r) => mine.has(r.productId)) });
    }
    case "merchant:reviewRespond": {
      const g = gateMerchant(db, u, "products.manage"); if (g.error) return g.error; const m = g.merchant;
      const text = String(body.body || body.text || "").trim().slice(0, 1000);
      if (!text) return err("Réponse vide.");
      return mutate((d) => {
        const r = d.reviews.find((x) => x.id === body.reviewId);
        const prod = r ? d.products.find((x) => x.id === r.productId && x.merchantId === m.id) : undefined;
        if (!r || !prod) return err("Avis introuvable.", 404);
        r.merchantResponse = { body: text, at: new Date().toISOString(), byName: m.name };
        audit(d, u!, "review.respond", prod.name, "", text.slice(0, 60));
        return ok({ review: r });
      });
    }
    case "admin:reviewModerate": {
      const g = guardAdmin(u, "products.moderate"); if (g) return g;
      const op = String(body.op || "");
      if (!["hide", "restore", "remove"].includes(op)) return err("Action inconnue.");
      return mutate((d) => {
        const r = d.reviews.find((x) => x.id === body.reviewId);
        if (!r) return err("Avis introuvable.", 404);
        r.status = op === "hide" ? "hidden" : op === "remove" ? "removed" : "visible";
        r.moderatedBy = u!.id; r.moderatedAt = new Date().toISOString();
        r.moderationNote = String(body.note || "").slice(0, 300) || undefined;
        recomputeRating(d, r.productId);
        audit(d, u!, "review." + op, r.id, "", r.status);
        return ok({ review: r });
      });
    }

    // ---------- PUBLIC ENGAGEMENT ----------
    case "askQuestion": {
      if (!body.question?.trim() || !body.name?.trim()) return err("Question et nom requis.");
      return mutate((d) => { d.questions.unshift({ id: uid(), productId: body.productId, userId: u?.id, name: body.name, question: body.question, createdAt: new Date().toISOString() }); const p = d.products.find((x) => x.id === body.productId); if (p) notify(d, { userId: merchantOwnerId(d, p.merchantId), merchantId: p.merchantId, title: "Question sur " + p.name, body: body.question, type: "question" }); return ok({ ok: true }); });
    }
    case "report": {
      if (!body.targetId || !body.reason) return err("Signalement incomplet.");
      const tt = ["product", "merchant", "review"].includes(body.targetType) ? body.targetType : "product";
      return mutate((d) => {
        const exists = tt === "review" ? d.reviews.some((r) => r.id === body.targetId) : tt === "merchant" ? d.merchants.some((x) => x.id === body.targetId) : d.products.some((x) => x.id === body.targetId);
        if (!exists) return err("Cible introuvable.", 404);
        d.reports.unshift({ id: uid(), targetType: tt, targetId: body.targetId, reason: String(body.reason).slice(0, 300), details: body.details ? String(body.details).slice(0, 1000) : undefined, reporterId: u?.id, status: "open", createdAt: new Date().toISOString() });
        return ok({ ok: true }, 201);
      });
    }
    case "notifications": {
      if (!u && !body.merchantId) return ok({ notifications: [] });
      const list = db.notifications.filter((n) => (u && n.userId === u.id) || (body.merchantId && n.merchantId === body.merchantId && u?.role === "merchant" && u?.merchantId === body.merchantId));
      return ok({ notifications: list.slice(0, 50) });
    }
    case "notifications:read": {
      return mutate((d) => { if (!u) return err("401", 401); d.notifications.forEach((n) => { if (n.userId === u.id) n.read = true; }); return ok({ ok: true }); });
    }
    case "product:view": {
      return mutate((d) => { const p = d.products.find((x) => x.id === body.productId); if (p) { p.views++; d.analytics.push({ id: uid(), type: "product_view", productId: p.id, merchantId: p.merchantId, createdAt: new Date().toISOString() }); } return ok({ ok: true }); });
    }

    // ---------- MERCHANT APPLICATION ----------
    case "merchant:apply": {
      if (!u) return err("Connectez-vous d'abord.", 401);
      if (!body.name || !body.city || !body.phone) return err("Nom, ville et téléphone requis.");
      return mutate((d) => {
        if (d.merchants.some((m) => m.ownerUserId === u.id)) return err("Vous avez déjà une boutique.");
        const m = { id: uid(), ownerUserId: u.id, name: body.name, slug: slugify(body.name) + "-" + uid().slice(0, 4), type: body.type || "physical_store", category: body.category || "", description: body.description || "", logo: "", cover: "", city: body.city, district: body.district || "", address: body.address || "", phone: body.phone, email: u.email, openingHours: body.openingHours || "", returnPolicy: body.returnPolicy || "", deliveryMethods: (body.deliveryMethods?.length ? body.deliveryMethods : ["pickup", "courier"]) as Fulfilment[], verificationStatus: "pending" as const, labels: [] as any, status: "pending_application" as const, qrCode: "CATCH-" + uid().slice(0, 8).toUpperCase(), createdAt: new Date().toISOString() };
        d.merchants.push(m); u.merchantId = m.id; u.role = "merchant";
        const admins = d.users.filter((x) => x.role === "admin");
        admins.forEach((a) => notify(d, { userId: a.id, title: "Nouvelle candidature marchand", body: m.name + " — " + m.city, type: "merchant_application" }));
        audit(d, u, "merchant.application", m.name);
        return ok({ merchant: m }, 201);
      });
    }

    // ---------- MERCHANT DASHBOARD ----------
    case "merchant:overview": {
      const m = myMerchant(db, u); if (!m) return err("Aucune boutique liée à ce compte.", 403);
      const perms = merchantPermsFor(u, m.ownerUserId === u!.id);
      const orders = db.orders.filter((o) => o.merchantId === m.id);
      // AUD-02: merchant "sales"/"best sellers" are derived from real orders.
      const products = applyRealSignals(db.products.filter((p) => p.merchantId === m.id), db);
      return ok({
        merchant: m, orders, products, perms, isOwner: m.ownerUserId === u!.id,
        members: db.users.filter((x) => x.merchantId === m.id).map((x) => ({ id: x.id, name: x.name, email: x.email, merchantRole: x.merchantRole || (x.id === m.ownerUserId ? "owner" : "staff"), merchantPermissions: x.merchantPermissions || [], isOwner: x.id === m.ownerUserId })),
        stats: {
          revenueCents: orders.filter((o) => o.status === "delivered").reduce((s, o) => s + o.subtotalCents, 0),
          pending: orders.filter((o) => ["placed", "confirmed", "preparing"].includes(o.status)).length,
          completed: orders.filter((o) => o.status === "delivered").length,
          cancelled: orders.filter((o) => ["cancelled", "rejected"].includes(o.status)).length,
          pendingReturns: db.returns.filter((r) => r.merchantId === m.id && r.status === "requested").length,
          total: orders.length,
          lowStock: products.filter((p) => productStock(p) <= parseInt(db.settings.lowStockThreshold || "5") && p.status === "active"),
          bestSellers: [...products].filter((p) => p.salesCount > 0).sort((a, b) => b.salesCount - a.salesCount || a.name.localeCompare(b.name)).slice(0, 5),
        },
        couriers: db.couriers.filter((c) => c.active),
        categories: db.categories,
        deliveries: db.deliveries.filter((d) => d.merchantId === m.id),
        movements: db.inventoryMovements.filter((x) => products.some((p) => p.id === x.productId)).slice(0, 30),
        returns: db.returns.filter((r) => r.merchantId === m.id).slice(0, 30),
        questions: db.questions.filter((q) => products.some((p) => p.id === q.productId)),
        analytics: analyticsFor(db, m.id),
        settlements: perms.includes("analytics.view") ? db.settlements.filter((s) => s.merchantId === m.id) : [],
        customers: perms.includes("communications.manage") ? [...new Map(orders.filter((o) => o.status === "delivered").map((o) => [o.phone, { name: o.customerName, phone: o.phone, city: o.city, orders: 0, spentCents: 0 }])).values()].map((c: any) => { const mine = orders.filter((o) => o.phone === c.phone); c.orders = mine.length; c.spentCents = mine.reduce((s, o) => s + o.totalCents, 0); return c; }) : [],
      });
    }
    case "merchant:productUpsert": {
      const g = gateMerchant(db, u, "products.manage"); if (g.error) return g.error; const m = g.merchant;
      if (m.verificationStatus !== "verified" || m.status !== "active") return err("Votre boutique doit être vérifiée et active pour vendre.");
      const b = body.product || {};
      const priceDh = parseFloat(b.priceDh);
      if (!String(b.name || "").trim() || !isFinite(priceDh) || priceDh <= 0 || !b.categoryId) return err("Nom, prix (> 0) et catégorie requis.");
      if (!db.categories.some((c) => c.id === b.categoryId)) return err("Catégorie introuvable.");
      if (b.compareAtDh && parseFloat(b.compareAtDh) < priceDh) return err("Le prix barré doit être supérieur ou égal au prix de vente.");
      const images: string[] = (Array.isArray(b.images) && b.images.length ? b.images : b.image ? [b.image] : []).filter((x: any) => typeof x === "string" && x.trim()).slice(0, 8);
      // Gallery (optional): [{url, alt?, colorName?}] — main images stay derived for backwards compatibility.
      let gallery: { url: string; alt?: string; colorName?: string }[] | undefined;
      if (Array.isArray(b.gallery)) {
        gallery = b.gallery.filter((g: any) => g && typeof g.url === "string" && g.url.trim()).slice(0, 12)
          .map((g: any) => ({ url: String(g.url).trim().slice(0, 1000), alt: g.alt ? String(g.alt).slice(0, 200) : undefined, colorName: g.colorName ? String(g.colorName).trim().slice(0, 60) : undefined }));
      }
      const finalImages = gallery && gallery.length ? gallery.map((g) => g.url) : images;
      // SEO / merchandising fields (validated, clamped).
      const slugWanted = b.slug ? slugFromName(String(b.slug)) : "";
      const slugTaken = db.products.filter((x) => x.id !== b.id && x.slug).map((x) => x.slug as string);
      const keywords = b.keywords !== undefined ? normalizeTerms(b.keywords) : undefined;
      const tags = b.tags !== undefined ? normalizeTerms(b.tags) : undefined;
      const seoTitle = b.seoTitle !== undefined ? String(b.seoTitle).slice(0, 120) : undefined;
      const metaDescription = b.metaDescription !== undefined ? String(b.metaDescription).slice(0, 320) : undefined;
      const shortDescription = b.shortDescription !== undefined ? String(b.shortDescription).slice(0, 300) : undefined;
      const costCents = b.costCents !== undefined && b.costCents !== null && b.costCents !== "" ? Math.max(0, Math.round(Number(b.costCents) || 0)) : undefined;
      const lowStockThreshold = b.lowStockThreshold !== undefined && b.lowStockThreshold !== null && b.lowStockThreshold !== "" ? Math.min(999, Math.max(0, Math.round(Number(b.lowStockThreshold) || 0))) : undefined;
      let attributes: Record<string, string> | undefined;
      if (b.attributes && typeof b.attributes === "object" && !Array.isArray(b.attributes)) {
        attributes = {};
        for (const [k, v] of Object.entries(b.attributes)) {
          const key = String(k).trim().slice(0, 40); const val = String(v ?? "").trim().slice(0, 200);
          if (key && val) attributes[key] = val;
          if (Object.keys(attributes).length >= 20) break;
        }
      }
      const merchantStatus = ["draft", "active", "inactive"].includes(String(b.status || "")) ? String(b.status) : undefined;
      const rawVariants = Array.isArray(b.variants) && b.variants.length ? b.variants : [{ name: "Standard", stock: b.stock || 0, priceDeltaDh: 0 }];
      if (rawVariants.length > 50) return err("50 variantes maximum par produit.");
      const seen = new Set<string>(); const norm: any[] = [];
      for (const v of rawVariants) {
        const stock = parseInt(v.stock ?? "0");
        if (!isFinite(stock) || stock < 0) return err("Stock invalide pour une variante (entier >= 0 requis).");
        const sku = String(v.sku || "").trim() || ("SKU-" + uid().slice(0, 6).toUpperCase());
        if (seen.has(sku.toLowerCase())) return err("SKU en double dans le formulaire : " + sku);
        seen.add(sku.toLowerCase());
        if (findDuplicateSku(db.products, m.id, sku, b.id || undefined)) return err("SKU déjà utilisé par un autre produit de votre boutique : " + sku);
        const colorHex = v.colorHex ? String(v.colorHex).trim() : "";
        if (colorHex && !/^#[0-9A-Fa-f]{6}$/.test(colorHex)) return err("Code couleur invalide (format #RRGGBB attendu).");
        norm.push({
          id: v.id || uid(), name: String(v.name || "Standard").trim() || "Standard", sku,
          priceDeltaCents: Math.round((parseFloat(v.priceDeltaDh) || 0) * 100), stock,
          size: v.size ? String(v.size).trim().slice(0, 30) : undefined,
          colorName: v.colorName ? String(v.colorName).trim().slice(0, 60) : undefined,
          colorHex: colorHex || undefined,
          image: v.image ? String(v.image).trim().slice(0, 1000) : undefined,
          active: v.active === false ? false : undefined,
          costCents: v.costCents !== undefined && v.costCents !== null && v.costCents !== "" ? Math.max(0, Math.round(Number(v.costCents) || 0)) : undefined,
        });
      }
      const stockReason = String(b.stockReason || "").trim().slice(0, 120);
      return mutate((d) => {
        const status = d.settings.moderationEnabled === "true" ? "pending" : "active";
        if (b.id) {
          const prod = d.products.find((x) => x.id === b.id && x.merchantId === m.id); if (!prod) return err("Produit introuvable.", 404);
          const reason = stockReason || "Modification du produit (stock)";
          // 1) Journaliser chaque écart de stock AVANT de remplacer les variantes.
          for (const oldV of [...prod.variants]) {
            const matched = norm.find((x) => x.id === oldV.id);
            if (matched) { const delta = matched.stock - oldV.stock; if (delta !== 0) { const r = applyStockDelta(d, prod, oldV.id, delta, reason, u!.id); if (r.error) return err(r.error, 422); } }
            else if (oldV.stock > 0) { const r = applyStockDelta(d, prod, oldV.id, -oldV.stock, "Variante supprimée : " + oldV.name, u!.id); if (r.error) return err(r.error, 422); }
          }
          for (const nv of norm.filter((x) => !prod.variants.some((o) => o.id === x.id))) {
            prod.variants.push({ ...nv, stock: 0 });
            if (nv.stock > 0) { const r = applyStockDelta(d, prod, nv.id, nv.stock, "Variante ajoutée : " + nv.name, u!.id); if (r.error) return err(r.error, 422); }
          }
          const ext: any = {};
          if (slugWanted) ext.slug = uniqueSlug(slugWanted, slugTaken);
          else if (!prod.slug) ext.slug = uniqueSlug(slugFromName(String(b.name)), slugTaken);
          if (keywords !== undefined) ext.keywords = keywords;
          if (tags !== undefined) ext.tags = tags;
          if (seoTitle !== undefined) ext.seoTitle = seoTitle;
          if (metaDescription !== undefined) ext.metaDescription = metaDescription;
          if (shortDescription !== undefined) ext.shortDescription = shortDescription;
          if (costCents !== undefined) ext.costCents = costCents;
          if (lowStockThreshold !== undefined) ext.lowStockThreshold = lowStockThreshold;
          if (attributes !== undefined) ext.attributes = attributes;
          if (gallery !== undefined) ext.gallery = gallery;
          Object.assign(prod, { name: String(b.name).trim(), description: b.description || "", categoryId: b.categoryId, brand: b.brand || m.name, priceCents: Math.round(priceDh * 100), compareAtCents: b.compareAtDh ? Math.round(parseFloat(b.compareAtDh) * 100) : undefined, images: finalImages.length ? finalImages : prod.images, specs: b.specs || "", variants: norm, sku: norm[0]?.sku || prod.sku, ...(status === "pending" && prod.status !== "active" ? { status } : {}), ...ext, ...(merchantStatus && prod.status !== "pending" && prod.status !== "rejected" ? { status: merchantStatus } : {}) });
          audit(d, u!, "product.update", prod.name); return ok({ product: prod });
        }
        const finalStatus = merchantStatus || status;
        const prod: any = { id: uid(), merchantId: m.id, name: String(b.name).trim(), description: b.description || "", categoryId: b.categoryId, brand: b.brand || m.name, priceCents: Math.round(priceDh * 100), compareAtCents: b.compareAtDh ? Math.round(parseFloat(b.compareAtDh) * 100) : undefined, images: finalImages, variants: norm.map((v) => ({ ...v, stock: 0 })), sku: norm[0]?.sku || "", status: finalStatus === "draft" || finalStatus === "inactive" ? finalStatus : status, specs: b.specs || "", views: 0, salesCount: 0, ratingSum: 0, ratingCount: 0, createdAt: new Date().toISOString(), slug: uniqueSlug(slugWanted || slugFromName(String(b.name)), slugTaken), keywords, tags, seoTitle, metaDescription, shortDescription, costCents, lowStockThreshold, attributes, gallery };
        d.products.unshift(prod);
        for (const v of norm) if (v.stock > 0) { const r = applyStockDelta(d, prod, v.id, v.stock, "Stock initial — création du produit", u!.id); if (r.error) return err(r.error, 422); }
        audit(d, u!, "product.create", prod.name);
        return ok({ product: prod }, 201);
      });
    }
    case "merchant:productArchive": {
      const g = gateMerchant(db, u, "products.manage"); if (g.error) return g.error; const m = g.merchant;
      return mutate((d) => { const p = d.products.find((x) => x.id === body.productId && x.merchantId === m.id); if (!p) return err("404", 404); p.status = body.archived ? "archived" : "active"; audit(d, u!, body.archived ? "product.archive" : "product.restore", p.name); return ok({ product: p }); });
    }
    case "merchant:adjustStock": {
      const g = gateMerchant(db, u, "inventory.manage"); if (g.error) return g.error; const m = g.merchant;
      const reason = String(body.reason || "").trim();
      if (reason.length < 3) return err("Un motif est requis pour tout ajustement de stock (min. 3 caractères).");
      return mutate((d) => {
        const prod = d.products.find((x) => x.id === body.productId && x.merchantId === m.id); if (!prod) return err("Produit introuvable.", 404);
        const v = prod.variants.find((x) => x.id === body.variantId) || prod.variants[0]; if (!v) return err("Variante introuvable.");
        const delta = body.mode === "set" ? parseInt(body.stock ?? "") - v.stock : parseInt(body.delta ?? "");
        if (!isFinite(delta) || delta === 0) return err("Variation nulle ou invalide.");
        const before = v.stock;
        const r = applyStockDelta(d, prod, v.id, delta, reason, u!.id);
        if (r.error) return err(r.error, 422);
        audit(d, u!, "inventory.adjust", prod.name + " / " + v.name, String(before), String(v.stock), reason);
        return ok({ product: prod, movement: r.movement });
      });
    }
    case "merchant:orderTransition": {
      const g = gateMerchant(db, u, "orders.manage"); if (g.error) return g.error; const m = g.merchant;
      return mutate((d) => {
        const o = d.orders.find((x) => x.id === body.orderId && x.merchantId === m.id); if (!o) return err("Commande introuvable.", 404);
        const act = (body.op || body.action) as string;
        const now = new Date().toISOString();
        const syncDelivery = (status: string) => { const del = o.deliveryId ? d.deliveries.find((x) => x.id === o.deliveryId) : undefined; if (del && !["delivered", "returned", "cancelled"].includes(del.status)) { del.status = status as any; del.history.push({ status, at: now, by: m.name }); del.updatedAt = now; } };
        if (act === "deliver") {
          if (o.fulfilment === "pickup") return err("Commande en retrait boutique : utilisez la confirmation de retrait avec le code présenté par le client.");
          if (otpLocked(o.id)) return err(OTP_LOCKED_MSG, 429);
          if (String(body.otp || "") !== o.deliveryOtp) { otpFail(o.id); audit(d, u!, "otp.failed", o.code, "", "merchant-deliver"); return err("Code OTP de livraison incorrect. Demandez le code au client."); }
          otpOk(o.id);
          completeDelivery(d, o, { actorName: m.name, collectedByType: "merchant", collectedById: u!.id });
        } else if (act === "pickupConfirm") {
          if (o.fulfilment !== "pickup") return err("Cette commande n'est pas en retrait boutique.");
          if (o.status !== "ready_for_pickup") return err("Marquez d'abord la commande « prête pour retrait ».");
          if (otpLocked(o.id)) return err(OTP_LOCKED_MSG, 429);
          if (!o.pickupCode || String(body.code || "").trim() !== o.pickupCode) { otpFail(o.id); audit(d, u!, "otp.failed", o.code, "", "pickup"); return err("Code de retrait invalide. Demandez le code à 6 chiffres au client (visible dans « Mes commandes »)."); }
          otpOk(o.id);
          completeDelivery(d, o, { actorName: m.name, collectedByType: "merchant", collectedById: u!.id });
        } else {
          const to: Record<string, string> = { confirm: "confirmed", reject: "rejected", prepare: "preparing", ready: "ready_for_pickup", dispatch: "dispatched", transit: "in_transit", cancel: "cancelled" };
          const ns = to[act]; if (!ns) return err("Action inconnue.");
          const allowed: Record<string, string[]> = { confirm: ["placed"], reject: ["placed", "confirmed"], prepare: ["confirmed"], ready: ["preparing", "confirmed"], dispatch: ["ready_for_pickup", "preparing", "confirmed"], transit: ["dispatched"], cancel: ["placed", "confirmed", "preparing"] };
          if (!allowed[act]?.includes(o.status)) return err(`Transition impossible depuis « ${o.status} ».`);
          o.status = ns as any; o.updatedAt = now;
          if (act === "reject" || act === "cancel") {
            o.rejectionReason = body.reason || ""; restock(d, o, u!.id);
            const pay = d.payments.find((pp) => pp.orderId === o.id); if (pay) pay.status = "cancelled";
            const del = o.deliveryId ? d.deliveries.find((x) => x.id === o.deliveryId) : undefined;
            if (del && !["delivered", "returned"].includes(del.status)) { del.status = "cancelled"; del.history.push({ status: "cancelled", at: now, by: m.name }); del.updatedAt = now; }
          } else if (act === "dispatch" || act === "ready") syncDelivery("picked_up");
          else if (act === "transit") syncDelivery("in_transit");
          o.history.push({ status: o.status, at: now, by: m.name, note: body.reason });
        }
        audit(d, u!, "order." + act, o.code, "", o.status);
        if (o.customerUserId) notify(d, { userId: o.customerUserId, title: "Commande " + o.code + " : " + o.status, body: "Boutique " + m.name, type: "order_status" });
        return ok({ order: o });
      });
    }
    case "merchant:setFulfilment": {
      const g = gateMerchant(db, u, "orders.manage"); if (g.error) return g.error; const m = g.merchant;
      return mutate((d) => {
        const o = d.orders.find((x) => x.id === body.orderId && x.merchantId === m.id); if (!o) return err("404", 404);
        const f = body.fulfilment as Fulfilment;
        if (!m.deliveryMethods.includes(f)) return err("Méthode non proposée par votre boutique.");
        o.fulfilment = f; o.history.push({ status: o.status, at: new Date().toISOString(), by: m.name, note: "Remise: " + f });
        if (f === "pickup" && !o.pickupCode) o.pickupCode = deliveryOtp();
        if ((f === "courier" || f === "third_party" || f === "merchant_delivery") && !o.deliveryId) {
          const del = { id: uid(), orderId: o.id, merchantId: m.id, provider: f === "courier" ? "courier_manuel" : f === "third_party" ? "third_party" : "merchant_fleet", feeCents: o.deliveryFeeCents, attempts: 1, status: (f === "merchant_delivery" ? "awaiting_merchant" : "awaiting_courier") as any, pickupAddress: m.address + ", " + m.district + ", " + m.city, destination: o.address + ", " + o.district + ", " + o.city, history: [{ status: f === "merchant_delivery" ? "awaiting_merchant" : "awaiting_courier", at: new Date().toISOString(), by: m.name }], createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
          d.deliveries.unshift(del); o.deliveryId = del.id;
          if (o.customerUserId) notify(d, { userId: o.customerUserId, title: "Livraison planifiée " + o.code, body: f === "courier" ? "Un livreur Catch va être assigné." : "Livraison confiée à un prestataire tiers.", type: "delivery" });
        }
        audit(d, u!, "order.fulfilment", o.code, "", f);
        return ok({ order: o });
      });
    }
    case "merchant:assignCourier":
    case "admin:assignCourier": {
      const isAdmin = u?.role === "admin";
      const m = isAdmin ? null : myMerchant(db, u);
      if (!isAdmin && !m) return err("403", 403);
      if (!isAdmin && !merchantPermsFor(u, m!.ownerUserId === u!.id).includes("orders.manage")) return err("Permission « orders.manage » requise.", 403);
      if (isAdmin && !hasPerm(u, "couriers.manage")) return err("Permission couriers.manage requise.", 403);
      return mutate((d) => {
        const del = d.deliveries.find((x) => x.id === body.deliveryId && (isAdmin || x.merchantId === m!.id)); if (!del) return err("Livraison introuvable.", 404);
        const c = d.couriers.find((x) => x.id === body.courierId && x.active); if (!c) return err("Livreur indisponible.");
        del.courierId = c.id; del.courierName = c.name; del.status = "courier_assigned"; del.courierUserId = c.courierUserId;
        del.history.push({ status: "courier_assigned", at: new Date().toISOString(), by: u!.name, note: c.name });
        const o = d.orders.find((x) => x.id === del.orderId); if (o && o.customerUserId) notify(d, { userId: o.customerUserId, title: "Livreur assigné — " + o.code, body: c.name + " (" + c.vehicle + ")", type: "delivery" });
        if (del.courierUserId) notify(d, { userId: del.courierUserId, title: "Nouvelle livraison assignée", body: (o?.code || "") + " — " + del.destination, type: "delivery_assigned" });
        audit(d, u!, "delivery.assign", del.orderId, "", c.name);
        return ok({ delivery: del });
      });
    }
    case "store:handleAvailable": {
      // Public read: "is @handle free?" — powers the live check in the store editor.
      const wanted = String(body.handle || "").toLowerCase().trim();
      if (!wanted) return ok({ available: false, reason: "empty" });
      const { isValidHandle, RESERVED_HANDLES } = await import("./storeUrl");
      if (!isValidHandle(wanted)) return ok({ available: false, reason: RESERVED_HANDLES.has(wanted) ? "reserved" : "format" });
      const taken = db.merchants.some((m) => (m.handle || "").toLowerCase() === wanted && m.id !== body.merchantId)
        || db.merchants.some((m) => (m.handleHistory || []).some((h) => h.handle.toLowerCase() === wanted && new Date(h.until) > new Date()));
      return ok({ available: !taken, reason: taken ? "taken" : "" });
    }
    case "merchant:updateStore": {
      const g = gateMerchant(db, u, "store.edit"); if (g.error) return g.error; const m = g.merchant;
      if (Array.isArray(body.deliveryMethods) && body.deliveryMethods.some((x: string) => !["pickup", "merchant_delivery", "courier", "third_party"].includes(x))) return err("Méthode de remise invalide.");
      // Public handle: normalised, not reserved, unique, and the old one is kept as an
      // alias for 12 months so QR codes and shared links never break.
      const rawHandle = body.handle === undefined ? null : String(body.handle || "").toLowerCase().trim();
      const { isValidHandle, citySlug } = await import("./storeUrl");
      if (rawHandle !== null && rawHandle !== (m.handle || "")) {
        if (!isValidHandle(rawHandle)) return err("Identifiant invalide : 3 à 30 caractères, minuscules, chiffres et tirets uniquement, et pas un mot réservé.");
        const clash = db.merchants.some((x) => x.id !== m.id && ((x.handle || "").toLowerCase() === rawHandle
          || (x.handleHistory || []).some((h) => h.handle.toLowerCase() === rawHandle && new Date(h.until) > new Date())));
        if (clash) return err("Cet identifiant est déjà pris.", 409);
      }
      return mutate((d) => {
        const mm = d.merchants.find((x) => x.id === m.id)!;
        const prev = mm.name;
        if (rawHandle !== null && rawHandle !== (mm.handle || "")) {
          if (mm.handle) {
            const until = new Date(Date.now() + 365 * 24 * 3600 * 1000).toISOString();
            mm.handleHistory = [...(mm.handleHistory || []).filter((h) => h.handle !== mm.handle), { handle: mm.handle, until }];
          }
          mm.handle = rawHandle;
        }
        if (body.city) mm.citySlug = citySlug(body.city);
        Object.assign(mm, { name: body.name || mm.name, description: body.description ?? mm.description, logo: body.logo ?? mm.logo, cover: body.cover ?? mm.cover, phone: body.phone || mm.phone, openingHours: body.openingHours ?? mm.openingHours, returnPolicy: body.returnPolicy ?? mm.returnPolicy, deliveryMethods: body.deliveryMethods?.length ? body.deliveryMethods : mm.deliveryMethods, district: body.district || mm.district, city: body.city || mm.city, category: body.category ?? mm.category, address: body.address || mm.address });
        audit(d, u!, "store.update", mm.name, prev, mm.name);
        return ok({ merchant: mm });
      });
    }
    case "merchant:answerQuestion": {
      const g = gateMerchant(db, u, "communications.manage"); if (g.error) return g.error; const m = g.merchant;
      if (!String(body.answer || "").trim()) return err("Réponse requise.");
      return mutate((d) => { const q = d.questions.find((x) => x.id === body.questionId); if (!q) return err("404", 404); if (!d.products.some((x) => x.id === q.productId && x.merchantId === m.id)) return err("Question introuvable.", 404); q.answer = String(body.answer).trim(); q.answeredBy = m.name; return ok({ question: q }); });
    }

    // ---------- MERCHANT TEAM / QR / ORDER MESSAGING ----------
    case "merchant:memberUpsert": {
      const g = gateMerchant(db, u, "team.manage"); if (g.error) return g.error; const m = g.merchant;
      const role = body.merchantRole === "manager" ? "manager" : "staff";
      const perms: string[] = (Array.isArray(body.permissions) ? body.permissions : []).filter((x: string) => (MERCHANT_PERMISSIONS as readonly string[]).includes(x));
      return mutate((d) => {
        const target = d.users.find((x) => x.email.toLowerCase() === String(body.email || "").trim().toLowerCase());
        if (!target) return err("Aucun compte Catch avec cet e-mail. Invitez la personne à créer d'abord un compte client gratuit, puis ajoutez-la ici.");
        if (target.role === "admin") return err("Impossible d'ajouter un administrateur à une équipe boutique.");
        if (target.id === m.ownerUserId) return err("Le propriétaire de la boutique a déjà tous les droits.");
        if (target.merchantId && target.merchantId !== m.id) return err("Ce compte appartient déjà à une autre boutique.");
        target.merchantId = m.id; target.role = "merchant"; target.merchantRole = role; target.merchantPermissions = perms;
        audit(d, u!, "merchant.member.upsert", target.email, "", role + " [" + perms.join(",") + "]");
        return ok({ member: { id: target.id, name: target.name, email: target.email, merchantRole: role, merchantPermissions: perms, isOwner: false } }, 201);
      });
    }
    case "merchant:memberRemove": {
      const g = gateMerchant(db, u, "team.manage"); if (g.error) return g.error; const m = g.merchant;
      return mutate((d) => {
        const target = d.users.find((x) => x.id === body.userId && x.merchantId === m.id);
        if (!target) return err("Membre introuvable.", 404);
        if (target.id === m.ownerUserId) return err("Le propriétaire ne peut pas être retiré.");
        target.merchantId = undefined; target.role = "customer"; target.merchantRole = undefined; target.merchantPermissions = undefined;
        audit(d, u!, "merchant.member.remove", target.email);
        return ok({ ok: true });
      });
    }
    case "merchant:qrRegenerate": {
      const g = gateMerchant(db, u, "store.edit"); if (g.error) return g.error; const m = g.merchant;
      return mutate((d) => {
        const mm = d.merchants.find((x) => x.id === m.id)!;
        const prev = mm.qrCode; mm.qrCode = "CATCH-" + uid().slice(0, 8).toUpperCase();
        audit(d, u!, "store.qr.regenerate", mm.name, prev, mm.qrCode);
        return ok({ merchant: mm });
      });
    }
    // ---------- GROWTH: campaign attribution visits ----------
    case "growth:visit": {
      // Campaign link landing (?c=CODE): records a REAL visit event; the API route
      // translates {campaignCode} into the catch_campaign cookie (30 days).
      const code = String(body.code || "").toUpperCase();
      if (!code) return ok({});
      return mutate((d) => {
        const c = (d.qrCampaigns || []).find((x) => x.code === code && x.active);
        if (!c) return ok({});
        d.analytics.push({ id: uid(), type: "visit", merchantId: c.merchantId, campaignId: c.id, createdAt: new Date().toISOString() });
        return ok({ campaignCode: c.code, campaignId: c.id, merchantId: c.merchantId });
      });
    }
    case "merchant:campaignSave": {
      const g = gateMerchant(db, u, "analytics.view"); if (g.error) return g.error; const m = g.merchant;
      return mutate((d) => {
        if (!d.qrCampaigns) d.qrCampaigns = [];
        if (body.id) {
          const c = d.qrCampaigns.find((x) => x.id === body.id && x.merchantId === m.id); if (!c) return err("404", 404);
          if (body.name) c.name = String(body.name).slice(0, 80);
          if (body.channel !== undefined) c.channel = String(body.channel).slice(0, 60);
          if (body.active !== undefined) c.active = !!body.active;
          audit(d, u!, "campaign.update", c.code, "", c.name);
          return ok({ campaign: c });
        }
        const name = String(body.name || "").trim().slice(0, 80);
        if (!name) return err("Nom de campagne requis.");
        const taken = [...d.qrCampaigns.map((x) => x.code), ...d.merchants.map((x) => x.qrCode)];
        const c: QrCampaign = { id: uid(), merchantId: m.id, name, code: campaignCodeFromName(name, taken), kind: body.kind === "link" ? "link" : "qr", channel: String(body.channel || "").slice(0, 60), active: body.active !== false, createdAt: new Date().toISOString() };
        d.qrCampaigns.unshift(c);
        audit(d, u!, "campaign.create", c.code, "", name);
        return ok({ campaign: c }, 201);
      });
    }
    case "merchant:promotionSave": {
      const g = gateMerchant(db, u, "products.manage"); if (g.error) return g.error; const m = g.merchant;
      return mutate((d) => {
        if (!d.merchantPromotions) d.merchantPromotions = [];
        const kind = body.kind === "fixed" ? "fixed" : "percent";
        const value = Math.round(Number(body.value));
        if (!isFinite(value) || (kind === "percent" ? value < 1 || value > 90 : value < 1 || value > 1000000)) return err(kind === "percent" ? "Pourcentage invalide (1–90)." : "Montant fixe invalide (en centimes).");
        const scope = body.scope === "product" ? "product" : "store";
        if (scope === "product" && !d.products.some((x) => x.id === body.productId && x.merchantId === m.id)) return err("Produit introuvable dans votre boutique.");
        const startsAt = body.startsAt || new Date().toISOString(); const endsAt = body.endsAt || new Date(Date.now() + 30 * 86400000).toISOString();
        if (isNaN(+new Date(endsAt)) || +new Date(endsAt) <= +new Date(startsAt)) return err("Période de promotion invalide.");
        const code = body.code ? String(body.code).trim().toUpperCase().slice(0, 24) || null : null;
        const existing = body.id ? d.merchantPromotions.find((x) => x.id === body.id && x.merchantId === m.id) : undefined;
        if (body.id && !existing) return err("404", 404);
        const active = body.active !== false;
        if (code && d.merchantPromotions.some((x) => x.merchantId === m.id && x.id !== existing?.id && x.active && (x.code || "").toUpperCase() === code)) return err("Code promotion déjà utilisé par une promotion active.");
        // Entitlement: Starter = 1 active promotion; Catch Max (promotions.unlimited) lifts the cap.
        if (active && !hasEntitlement(m, d.subscriptionPlans, "promotions.unlimited")) {
          const activeCount = d.merchantPromotions.filter((x) => x.merchantId === m.id && x.active && x.id !== existing?.id).length;
          if (activeCount >= 1) return err("Plan actuel : 1 promotion active maximum. Catch Max (promotions.unlimited) débloque les promotions illimitées — demandez l'activation à l'administration Catch.", 403);
        }
        if (existing) {
          Object.assign(existing, { name: String(body.name || existing.name).slice(0, 80), kind, value, scope, productId: scope === "product" ? body.productId : undefined, code, startsAt, endsAt, active, usageLimit: body.usageLimit ? Math.max(1, Math.round(Number(body.usageLimit))) : null });
          audit(d, u!, "promotion.update", existing.name, "", kind + " " + value);
          return ok({ promotion: existing });
        }
        const promo: MerchantPromotion = { id: uid(), merchantId: m.id, name: String(body.name || "Promotion").slice(0, 80), kind, value, scope, productId: scope === "product" ? body.productId : undefined, code, startsAt, endsAt, active, usageLimit: body.usageLimit ? Math.max(1, Math.round(Number(body.usageLimit))) : null, usageCount: 0, createdAt: new Date().toISOString() };
        d.merchantPromotions.unshift(promo);
        audit(d, u!, "promotion.create", promo.name, "", kind + " " + value + (code ? " code " + code : " auto"));
        return ok({ promotion: promo }, 201);
      });
    }
    case "merchant:promotionToggle": {
      const g = gateMerchant(db, u, "products.manage"); if (g.error) return g.error; const m = g.merchant;
      return mutate((d) => {
        const promo = (d.merchantPromotions || []).find((x) => x.id === body.id && x.merchantId === m.id); if (!promo) return err("404", 404);
        const active = !!body.active;
        if (active && !promo.active && !hasEntitlement(m, d.subscriptionPlans, "promotions.unlimited")) {
          const activeCount = d.merchantPromotions.filter((x) => x.merchantId === m.id && x.active && x.id !== promo.id).length;
          if (activeCount >= 1) return err("Plan actuel : 1 promotion active maximum (Catch Max pour illimité).", 403);
        }
        const prev = promo.active; promo.active = active;
        audit(d, u!, "promotion.toggle", promo.name, String(prev), String(active));
        return ok({ promotion: promo });
      });
    }
    case "merchant:growthOverview": {
      const g = gateMerchant(db, u, "analytics.view"); if (g.error) return g.error; const m = g.merchant;
      const since30 = Date.now() - 30 * 86400000;
      const ev = db.analytics.filter((e) => e.merchantId === m.id);
      const orders = db.orders.filter((o) => o.merchantId === m.id);
      const delivered = orders.filter((o) => o.status === "delivered");
      const campaigns = (db.qrCampaigns || []).filter((c) => c.merchantId === m.id).map((c) => ({
        ...c,
        scans: ev.filter((e) => e.campaignId === c.id && e.type === "qr_scan").length,
        visits: ev.filter((e) => e.campaignId === c.id && e.type === "visit").length,
        attributedOrders: orders.filter((o) => o.attributionCampaignId === c.id).length,
        attributedRevenueCents: orders.filter((o) => o.attributionCampaignId === c.id).reduce((s, o) => s + o.totalCents, 0),
      }));
      // Net performance: delivered orders minus refunded returns, on amounts
      // actually paid (promotions prorated). Never gross pre-discount figures.
      const refundedByOrder = new Map<string, number>();
      for (const r of (db.returns || []).filter((r) => r.status === "refunded")) for (const i of r.items) refundedByOrder.set(r.orderId + ":" + i.productId + ":" + (i.variantId || ""), (refundedByOrder.get(r.orderId + ":" + i.productId + ":" + (i.variantId || "")) || 0) + i.qty);
      const netLine = (o: Order, i: Order["items"][number]) => {
        const refunded = refundedByOrder.get(o.id + ":" + i.productId + ":" + (i.variantId || "")) || 0;
        const paidGoods = o.subtotalCents - (o.discountCents || 0);
        const paidShare = o.subtotalCents > 0 ? Math.round((i.qty * i.unitPriceCents * paidGoods) / o.subtotalCents) : i.qty * i.unitPriceCents;
        const refundShare = o.subtotalCents > 0 ? Math.round((refunded * i.unitPriceCents * paidGoods) / o.subtotalCents) : refunded * i.unitPriceCents;
        return { units: Math.max(0, i.qty - refunded), cents: Math.max(0, paidShare - refundShare) };
      };
      const netOf = (pid: string, since?: number) => {
        let units = 0, cents = 0;
        for (const o of delivered.filter((o) => !since || +new Date(o.createdAt) >= since)) for (const i of o.items) if (i.productId === pid) { const n = netLine(o, i); units += n.units; cents += n.cents; }
        return { units, cents };
      };
      const unitsOf = (pid: string, since?: number) => netOf(pid, since).units;
      const productsPerf = db.products.filter((p) => p.merchantId === m.id).map((p) => {
        const views30 = ev.filter((e) => e.productId === p.id && e.type === "product_view" && +new Date(e.createdAt) >= since30).length;
        const net = netOf(p.id);
        return { productId: p.id, name: p.name, views30, unitsSold: net.units, revenueCents: net.cents, conversionPct: views30 ? Math.round((net.units / views30) * 1000) / 10 : 0 };
      }).sort((a, b) => b.revenueCents - a.revenueCents);
      const entitlements = merchantEntitlements(m, db.subscriptionPlans);
      const advanced = entitlements.includes("analytics.advanced");
      const stockPerf = advanced ? db.products.filter((p) => p.merchantId === m.id).map((p) => {
        const sold30 = unitsOf(p.id, since30);
        const stockNow = productStock(p);
        const stockouts30 = db.inventoryMovements.filter((x) => x.productId === p.id && x.after === 0 && x.delta < 0 && +new Date(x.createdAt) >= since30).length;
        return { productId: p.id, name: p.name, stockNow, sold30, sellThroughPct: sold30 + stockNow > 0 ? Math.round((sold30 / (sold30 + stockNow)) * 1000) / 10 : 0, daysLeft: sold30 > 0 ? Math.round((stockNow / (sold30 / 30)) * 10) / 10 : null, stockouts30 };
      }) : [];
      const plan: SubscriptionPlan | undefined = (db.subscriptionPlans || []).find((x) => x.id === m.subscriptionPlanId);
      return ok({
        store: { id: m.id, name: m.name, slug: m.slug, qrCode: m.qrCode },
        campaigns, productsPerf, stockPerf, stockLocked: !advanced,
        promotions: (db.merchantPromotions || []).filter((x) => x.merchantId === m.id),
        plan: plan ? { id: plan.id, name: plan.name, slug: plan.slug, billingEnabled: false, commissionPercentOverride: plan.commissionPercentOverride ?? null } : null,
        planStatus: m.subscriptionStatus || "none", entitlements,
        sponsoredEligible: entitlements.includes("sponsored.eligible"),
        totals: { qrScans: storeQrScans(db, m.id), productViews30: ev.filter((e) => e.type === "product_view" && +new Date(e.createdAt) >= since30).length, attributedOrders: orders.filter((o) => o.attributionCampaignId).length },
      });
    }
    case "merchant:messageSend": {
      const g = gateMerchant(db, u, "communications.manage"); if (g.error) return g.error; const m = g.merchant;
      const text = String(body.body || "").trim().slice(0, 1000);
      if (!text) return err("Message vide.");
      return mutate((d) => {
        const o = d.orders.find((x) => x.id === body.orderId && x.merchantId === m.id); if (!o) return err("Commande introuvable.", 404);
        d.messages.unshift({ id: uid(), orderId: o.id, merchantId: m.id, senderUserId: u!.id, senderRole: "merchant", body: text, createdAt: new Date().toISOString() });
        if (o.customerUserId) notify(d, { userId: o.customerUserId, title: "Message boutique — " + o.code, body: text.slice(0, 80), type: "order_message" });
        audit(d, u!, "order.message", o.code);
        return ok({ messages: d.messages.filter((x) => x.orderId === o.id).reverse() });
      });
    }
    case "customer:messageSend": {
      if (!u) return err("401", 401);
      const text = String(body.body || "").trim().slice(0, 1000);
      if (!text) return err("Message vide.");
      return mutate((d) => {
        const o = d.orders.find((x) => x.id === body.orderId && x.customerUserId === u.id); if (!o) return err("Commande introuvable.", 404);
        d.messages.unshift({ id: uid(), orderId: o.id, merchantId: o.merchantId, senderUserId: u.id, senderRole: "customer", body: text, createdAt: new Date().toISOString() });
        notify(d, { merchantId: o.merchantId, userId: merchantOwnerId(d, o.merchantId), title: "Message client — " + o.code, body: text.slice(0, 80), type: "order_message" });
        return ok({ messages: d.messages.filter((x) => x.orderId === o.id).reverse() });
      });
    }

    // ---------- RETURNS ----------
    case "returns:create": {
      if (!u) return err("401", 401);
      const reason = String(body.reason || "");
      if (!["damaged", "defective", "wrong_item", "quality", "changed_mind", "other"].includes(reason)) return err("Motif de retour invalide.");
      const details = String(body.details || "").slice(0, 500);
      return mutate((d) => {
        const o = d.orders.find((x) => x.id === body.orderId);
        if (!o || o.customerUserId !== u.id) return err("Commande introuvable.", 404);
        if (o.status !== "delivered") return err("Seules les commandes livrées peuvent être retournées.");
        const reqItems = Array.isArray(body.items) ? body.items : [];
        if (!reqItems.length) return err("Sélectionnez au moins un article à retourner.");
        const live = ["requested", "approved", "received", "refunded"];
        const already = new Map<string, number>();
        for (const r of d.returns.filter((r) => r.orderId === o.id && live.includes(r.status))) for (const i of r.items) { const k = i.productId + ":" + (i.variantId || ""); already.set(k, (already.get(k) || 0) + i.qty); }
        const items: ReturnRequest["items"] = [];
        for (const ri of reqItems) {
          const oi = o.items.find((i) => i.productId === ri.productId && (!ri.variantId || i.variantId === ri.variantId));
          if (!oi) return err("Article hors de cette commande : " + (ri.productId || "?"));
          const qty = parseInt(ri.qty);
          const k = oi.productId + ":" + (oi.variantId || "");
          const remaining = oi.qty - (already.get(k) || 0);
          if (!isFinite(qty) || qty < 1 || qty > remaining) return err(`Quantité invalide pour « ${oi.name} » : il reste ${remaining} article(s) retournable(s).`);
          already.set(k, (already.get(k) || 0) + qty);
          items.push({ productId: oi.productId, variantId: oi.variantId, name: oi.name, variantName: oi.variantName, sku: oi.sku, qty, unitPriceCents: oi.unitPriceCents });
        }
        let code = "RET-" + uid().slice(0, 6).toUpperCase();
        while (d.returns.some((r) => r.code === code)) code = "RET-" + uid().slice(0, 6).toUpperCase();
        const req = { id: uid(), code, orderId: o.id, parentId: o.parentId, merchantId: o.merchantId, customerUserId: u.id, customerName: u.name, items, reason, details: details || undefined, status: "requested" as const, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
        d.returns.unshift(req);
        notify(d, { merchantId: o.merchantId, userId: merchantOwnerId(d, o.merchantId), title: "Demande de retour " + code, body: o.code + " — " + items.map((i) => i.qty + "× " + i.name).join(", "), type: "return_requested" });
        audit(d, u!, "return.request", code, "", o.code);
        return ok({ return: req }, 201);
      });
    }
    case "returns:cancel": {
      if (!u) return err("401", 401);
      return mutate((d) => {
        const req = d.returns.find((r) => r.id === body.returnId && r.customerUserId === u.id);
        if (!req) return err("Retour introuvable.", 404);
        if (req.status !== "requested") return err("Cette demande ne peut plus être annulée (statut : " + req.status + ").");
        req.status = "cancelled"; req.updatedAt = new Date().toISOString();
        audit(d, u!, "return.cancel", req.code);
        return ok({ return: req });
      });
    }
    case "merchant:returnTransition": {
      const g = gateMerchant(db, u, "orders.manage"); if (g.error) return g.error; const m = g.merchant;
      const op = String(body.op || "");
      return mutate((d) => {
        const req = d.returns.find((r) => r.id === body.returnId && r.merchantId === m.id);
        if (!req) return err("Retour introuvable.", 404);
        const o = d.orders.find((x) => x.id === req.orderId);
        const note = String(body.note || "").slice(0, 300) || undefined;
        const bad = () => err(`Transition impossible : action « ${op} » depuis le statut « ${req.status} ».`);
        if (op === "approve") { if (req.status !== "requested") return bad(); req.status = "approved"; }
        else if (op === "reject") { if (req.status !== "requested") return bad(); if (!note) return err("Un motif est requis pour refuser un retour."); req.status = "rejected"; req.merchantNote = note; }
        else if (op === "receive") {
          if (req.status !== "approved") return bad(); req.status = "received";
          restockItems(d, req.items, "Retour client — " + req.code + " (réception contrôlée)", u!.id);
        }
        else if (op === "refund") {
          if (req.status !== "received") return bad();
          if (!o) return err("Commande introuvable.", 404);
          const goods = req.items.reduce((s, i) => s + i.qty * i.unitPriceCents, 0);
          const refundedQty = new Map<string, number>();
          for (const r of d.returns.filter((r) => r.orderId === o.id && (r.status === "refunded" || r.id === req.id))) for (const i of r.items) { const k = i.productId + ":" + (i.variantId || ""); refundedQty.set(k, (refundedQty.get(k) || 0) + i.qty); }
          const full = o.items.every((i) => (refundedQty.get(i.productId + ":" + (i.variantId || "")) || 0) >= i.qty);
          // Refunds are prorated for any merchant-funded promotion actually paid:
          // the customer is refunded what they paid, never the pre-discount price.
          const paidGoods = o.subtotalCents - (o.discountCents || 0);
          const refundGoods = o.subtotalCents > 0 ? Math.round(goods * paidGoods / o.subtotalCents) : goods;
          req.refundCents = computeReturnRefundCents(refundGoods, o.deliveryFeeCents, full);
          req.status = "refunded";
          adjustSettlementForRefund(d, o, refundGoods);
          if (o.customerUserId) notify(d, { userId: o.customerUserId, title: "Remboursement " + req.code, body: (req.refundCents / 100).toFixed(2) + " MAD — retour accepté par " + m.name, type: "return_refunded" });
        }
        else return err("Action inconnue.");
        if (note && op !== "reject") req.merchantNote = note;
        req.updatedAt = new Date().toISOString();
        audit(d, u!, "return." + op, req.code, "", req.status);
        return ok({ return: req });
      });
    }

    // ---------- DELIVERY EXECUTION (merchant team or assigned courier) ----------
    case "delivery:act": {
      if (!u) return err("401", 401);
      const op = String(body.op || "");
      if (!["picked_up", "in_transit", "deliver", "fail", "retry", "return"].includes(op)) return err("Action inconnue.");
      return mutate((d) => {
        const del = d.deliveries.find((x) => x.id === body.deliveryId);
        if (!del) return err("Livraison introuvable.", 404);
        const o = d.orders.find((x) => x.id === del.orderId); if (!o) return err("Commande introuvable.", 404);
        const isCourier = del.courierUserId === u.id;
        const mm = isCourier ? null : myMerchant(d, u);
        const isMerchant = !!mm && mm.id === del.merchantId && merchantPermsFor(u, mm.ownerUserId === u.id).includes("orders.manage");
        if (!isCourier && !isMerchant) return err("Livraison introuvable.", 404);
        if (!canDeliveryTransition(del.status, op, del.provider)) return err(`Transition impossible : « ${op} » depuis le statut de livraison « ${del.status} ».`);
        const now = new Date().toISOString();
        const actorName = isCourier ? (d.users.find((x) => x.id === u.id)?.name || "Livreur") : mm!.name;
        if (op === "deliver") {
          if (otpLocked(o.id)) return err(OTP_LOCKED_MSG, 429);
          if (String(body.otp || "") !== o.deliveryOtp) { otpFail(o.id); audit(d, u!, "otp.failed", o.code, "", "delivery-act"); return err("Code OTP incorrect. Demandez le code au client."); }
          otpOk(o.id);
          completeDelivery(d, o, { actorName, collectedByType: isCourier ? "courier" : "merchant", collectedById: u.id });
        } else if (op === "fail") {
          const reason = String(body.reason || "").trim().slice(0, 200);
          if (reason.length < 3) return err("Motif de l'échec requis (client absent, refus, adresse…)." );
          del.status = "failed"; del.failureReason = reason;
          o.history.push({ status: o.status, at: now, by: actorName, note: "Échec livraison : " + reason });
        } else if (op === "retry") {
          del.status = "in_transit"; del.attempts = (del.attempts || 1) + 1; del.failureReason = undefined;
          o.status = "in_transit"; o.updatedAt = now;
          o.history.push({ status: "in_transit", at: now, by: actorName, note: "Nouvelle tentative de livraison (essai " + del.attempts + ")" });
        } else if (op === "return") {
          del.status = "returned"; del.returnedAt = now;
          o.status = "returned"; o.updatedAt = now;
          restock(d, o, u.id);
          const pay = d.payments.find((pp) => pp.orderId === o.id); if (pay && pay.status === "cod_due") pay.status = "cancelled";
          o.history.push({ status: "returned", at: now, by: actorName, note: "Retournée à la boutique" });
        } else if (op === "picked_up") {
          del.status = "picked_up";
          if (["placed", "confirmed", "preparing", "ready_for_pickup"].includes(o.status)) { o.status = "dispatched"; o.updatedAt = now; o.history.push({ status: "dispatched", at: now, by: actorName, note: "Remise / enlèvement effectué" }); }
        } else if (op === "in_transit") {
          del.status = "in_transit"; o.status = "in_transit"; o.updatedAt = now;
          o.history.push({ status: "in_transit", at: now, by: actorName });
        }
        if (op !== "deliver") del.history.push({ status: del.status, at: now, by: actorName, note: body.reason ? String(body.reason).slice(0, 200) : undefined });
        del.updatedAt = now;
        audit(d, u!, "delivery." + op, o.code, "", del.status);
        if (o.customerUserId && ["fail", "retry", "deliver", "return"].includes(op)) notify(d, { userId: o.customerUserId, title: "Livraison " + o.code + " : " + del.status, body: op === "deliver" ? "Commande livrée. Merci !" : (del.failureReason || ""), type: "delivery" });
        if (isCourier && op === "deliver") notify(d, { merchantId: o.merchantId, userId: merchantOwnerId(d, o.merchantId), title: "Livrée " + o.code, body: "COD encaissé par le livreur : " + (o.totalCents / 100).toFixed(2) + " MAD (à réconcilier).", type: "delivery" });
        return ok({ delivery: del, order: o });
      });
    }
    case "cod:remit": {
      const g = guardAdmin(u, "cod.reconcile"); if (g) return g;
      return mutate((d) => {
        const pay = body.paymentId ? d.payments.find((pp) => pp.id === body.paymentId) : d.payments.find((pp) => pp.orderId === body.orderId);
        if (!pay) return err("Paiement introuvable.", 404);
        const amount = parseInt(body.amountCents);
        const outstanding = codOutstandingCents(pay);
        if (!isFinite(amount) || amount < 1) return err("Montant de remise invalide.");
        if (amount > outstanding) return err(`La remise (${amount} centimes) dépasse le solde COD en attente (${outstanding} centimes).`);
        pay.codRemittedCents = (pay.codRemittedCents || 0) + amount;
        pay.codRemittedAt = new Date().toISOString();
        const o = d.orders.find((x) => x.id === pay.orderId);
        audit(d, u!, "cod.remit", o?.code || pay.id, String(outstanding), String(codOutstandingCents(pay)), String(amount));
        return ok({ payment: pay });
      });
    }
    case "admin:codReport": {
      const g = guardAdmin(u, "cod.reconcile"); if (g) return g;
      return ok(buildCodReport(db));
    }

    // ---------- ADMIN ----------
    case "admin:overview": {
      // Any administrator may open the console; DATASETS are scoped server-side
      // by permission (an Analyst never receives audit logs or the admin roster,
      // Support never receives payments, etc.). Mutations stay perm-gated per case.
      if (!u || u.role !== "admin") return err("Réservé aux administrateurs.", 403);
      const orders = db.orders, merchants = db.merchants;
      const can = (perm: string) => hasPerm(u, perm);
      const any = (...ps: string[]) => ps.some(can);
      return ok({
        stats: {
          merchants: merchants.length, pendingMerchants: merchants.filter((m) => m.status === "pending_application").length,
          activeProducts: db.products.filter((p) => p.status === "active").length, pendingProducts: db.products.filter((p) => p.status === "pending").length,
          orders: orders.length, gmvCents: orders.filter((o) => o.status !== "cancelled" && o.status !== "rejected").reduce((s, o) => s + o.subtotalCents, 0),
          platformRevenueCents: orders.filter((o) => o.status === "delivered").reduce((s, o) => s + o.commissionCents, 0),
          codDueCents: db.payments.filter((p) => p.status === "cod_due").reduce((s, p) => s + p.productCents + p.deliveryCents, 0),
          openReports: db.reports.filter((r) => r.status === "open").length,
          deliveries: db.deliveries.length, failedDeliveries: db.deliveries.filter((x) => x.status === "failed").length,
          qrScans: db.analytics.filter((a) => a.type === "qr_scan").length,
        },
        perms: adminEffectivePerms(u), myRole: u.adminRole || "", myId: u.id,
        merchants: any("merchants.review", "merchants.verify", "merchants.suspend", "orders.manage", "analytics.read") ? merchants : [],
        products: any("products.moderate", "analytics.read", "merchants.review") ? db.products : [],
        orders: any("orders.manage", "cod.reconcile", "analytics.read") ? orders : [],
        deliveries: any("orders.manage", "couriers.manage", "analytics.read") ? db.deliveries : [],
        couriers: any("couriers.manage", "orders.manage") ? db.couriers : [],
        payments: any("cod.reconcile", "finance.settings") ? db.payments : [],
        settlements: can("cod.reconcile") ? db.settlements : [],
        reports: any("complaints.manage", "products.moderate", "orders.manage") ? db.reports : [],
        auditLogs: can("audit.read") ? db.auditLogs.slice(0, 200) : [],
        settings: db.settings,
        users: any("admins.invite", "admins.roles", "admins.suspend", "accounts.manage") ? db.users.filter((x) => x.role === "admin").map(publicUser) : [],
        allUsers: can("accounts.manage") ? db.users.map(publicUser) : [],
        invitations: any("admins.invite", "admins.roles") ? (db.adminInvitations || []).map(({ tokenHash, ...rest }: any) => rest) : [],
        subscriptionPlans: can("finance.settings") ? (db.subscriptionPlans || []) : [],
        legalPages: can("settings.edit") ? (db.legalPages || []) : [],
        reviews: can("products.moderate") ? (db.reviews || []).slice(0, 120) : [],
        reviewOpenReports: can("products.moderate") ? (db.reports || []).filter((r) => r.status === "open").length : 0,
        codReport: can("cod.reconcile") ? buildCodReport(db) : null, paymentStatus: paymentProviderStatus(),
        categories: db.categories, promotions: db.promotions,
      });
    }
    case "admin:merchantAction": {
      const g = guardAdmin(u, body.op === "labels" ? "merchants.verify" : body.op === "suspend" ? "merchants.suspend" : "merchants.review"); if (g) return g;
      return mutate((d) => {
        const m = d.merchants.find((x) => x.id === body.merchantId); if (!m) return err("Marchand introuvable.", 404);
        const prev = m.status + "/" + m.verificationStatus + "/" + m.labels.join(",");
        if (body.op === "approve") { m.status = "active"; m.verificationStatus = "verified"; }
        else if (body.op === "reject") { m.status = "rejected"; m.verificationStatus = "rejected"; m.rejectionReason = body.reason || ""; }
        else if (body.op === "suspend") { m.status = "suspended"; m.verificationStatus = "suspended"; }
        else if (body.op === "reactivate") { m.status = "active"; m.verificationStatus = "verified"; }
        else if (body.op === "labels") { m.labels = body.labels || []; if (!m.labels.length && m.verificationStatus !== "verified") return err("Aucun label: la boutique doit d'abord être vérifiée."); }
        else return err("Action inconnue.");
        audit(d, u!, "merchant." + body.op, m.name, prev, m.status + "/" + m.verificationStatus + "/" + m.labels.join(","));
        notify(d, { userId: m.ownerUserId, title: "Votre boutique Catch : " + body.op, body: m.name, type: "merchant_verification" });
        return ok({ merchant: m });
      });
    }
    case "admin:productModerate": {
      const g = guardAdmin(u, "products.moderate"); if (g) return g;
      return mutate((d) => {
        const p = d.products.find((x) => x.id === body.productId); if (!p) return err("404", 404);
        if (!["active", "pending", "rejected", "archived"].includes(body.status)) return err("Statut de modération invalide.");
        const prev = p.status; p.status = body.status;
        audit(d, u!, "product.moderate", p.name, prev, p.status);
        return ok({ product: p });
      });
    }
    case "admin:courierSave": {
      const g = guardAdmin(u, "couriers.manage"); if (g) return g;
      const zones = Array.isArray(body.zones) ? body.zones.map((z: any) => String(z).trim()).filter(Boolean) : typeof body.zones === "string" ? body.zones.split(",").map((z: string) => z.trim()).filter(Boolean) : undefined;
      return mutate((d) => {
        if (body.id) {
          const c = d.couriers.find((x) => x.id === body.id); if (!c) return err("404", 404);
          Object.assign(c, { name: body.name || c.name, phone: body.phone || c.phone, city: body.city || c.city, serviceArea: body.serviceArea ?? c.serviceArea, vehicle: body.vehicle || c.vehicle, active: body.active ?? c.active, kind: body.kind === "company" ? "company" : body.kind === "independent" ? "independent" : c.kind, companyName: body.companyName ?? c.companyName, email: body.email || c.email, ...(zones ? { zones } : {}) });
          audit(d, u!, "courier.update", c.name); return ok({ courier: c });
        }
        if (!body.name || !body.phone) return err("Nom et téléphone du livreur requis.");
        let courierUserId: string | undefined; let tempPassword: string | undefined;
        const email = String(body.email || "").trim().toLowerCase();
        if (body.createAccount && email) {
          const existing = d.users.find((x) => x.email.toLowerCase() === email);
          if (existing) { if (existing.role !== "courier") return err("Cet e-mail appartient à un compte non-livreur (client/marchand/admin)."); courierUserId = existing.id; }
          else {
            tempPassword = "Tmp-" + uid() + "-" + uid().slice(0, 4);
            const { hash, salt } = hashPassword(tempPassword);
            d.users.push({ id: uid(), name: body.name, email, phone: body.phone, city: body.city || "Tanger", passwordHash: hash, passwordSalt: salt, role: "courier", status: "active", createdAt: new Date().toISOString() });
            courierUserId = d.users[d.users.length - 1].id;
          }
        }
        const c: Courier = { id: uid(), name: body.name, phone: body.phone, city: body.city || "Tanger", serviceArea: body.serviceArea || "", vehicle: body.vehicle || "Moto", active: true, kind: body.kind === "company" ? "company" : "independent", companyName: body.companyName || "", email, zones: zones || [], courierUserId, createdAt: new Date().toISOString() };
        d.couriers.push(c);
        audit(d, u!, "courier.create", c.name, "", courierUserId ? "courier account linked" : "profile only");
        return ok({ courier: c, tempPassword }, 201);
      });
    }
    case "admin:settings": {
      const g = guardAdmin(u, "finance.settings"); if (g) return g;
      return mutate((d) => {
        const prev = JSON.stringify(d.settings);
        for (const k of ["commissionPercent", "codSettlementModel", "deliveryFeeTangierCents", "deliveryFeeOtherCents", "freeDeliveryAboveCents", "lowStockThreshold", "moderationEnabled"]) if (body[k] !== undefined) d.settings[k] = String(body[k]);
        // Organic ranking weights (sponsored placements NEVER feed these scores).
        for (const k of ["rankW_stock", "rankW_sales", "rankW_views", "rankW_rating", "rankW_freshness", "rankW_verified", "rankW_topSeller", "rankW_fulfilment", "rankW_cancellation"]) {
          if (body[k] !== undefined) { const v = parseFloat(body[k]); if (!isFinite(v) || v < 0 || v > 100) return err("Poids de classement invalide pour " + k + " (0–100)."); d.settings[k] = String(v); }
        }
        audit(d, u!, "settings.update", "platform", prev, JSON.stringify(d.settings));
        return ok({ settings: d.settings });
      });
    }
    case "admin:settle": {
      const g = guardAdmin(u, "cod.reconcile"); if (g) return g;
      return mutate((d) => {
        const s = d.settlements.find((x) => x.id === body.settlementId); if (!s) return err("404", 404);
        if (s.status === "settled") return err("Ce reversement est déjà marqué réglé.");
        s.status = "settled"; s.settledAt = new Date().toISOString(); s.settledBy = u!.id;
        s.reference = String(body.reference || "").slice(0, 80) || undefined;
        audit(d, u!, "settlement.settle", s.orderId, "pending", "settled", s.reference || "");
        return ok({ settlement: s });
      });
    }
    case "admin:reportResolve": {
      // Customer complaints: Support (complaints.manage) or Product Moderator (product reports).
      if (!u || u.role !== "admin" || (!hasPerm(u, "complaints.manage") && !hasPerm(u, "products.moderate"))) return err("Permission « complaints.manage » requise pour traiter les plaintes.", 403);
      if (!["reviewed", "actioned", "resolved", "dismissed"].includes(body.status || "reviewed")) return err("Statut de traitement invalide.");
      return mutate((d) => { const r = d.reports.find((x) => x.id === body.reportId); if (!r) return err("404", 404); const prev = r.status; r.status = body.status || "reviewed"; audit(d, u!, "report.resolve", r.targetId, prev, r.status); return ok({ report: r }); });
    }
    // ---------- ADMIN INVITATIONS (governance: rank + grant subsets, token hashed at rest) ----------
    case "admin:inviteCreate": {
      const g = guardAdmin(u, "admins.invite"); if (g) return g;
      const email = String(body.email || "").trim().toLowerCase();
      const adminRole = body.adminRole;
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !ADMIN_ROLE_PERMS[adminRole]) return err("Invitation invalide (e-mail ou rôle manquant/inconnu).");
      if (!canGrantAdminRole(u, adminRole)) return err("Gouvernance : votre rang ne permet pas d'attribuer le rôle « " + adminRole + " » (Boss/Super réservés au Boss Admin ; aucun rôle au-delà de vos propres permissions).", 403);
      let customPerms: string[] | undefined;
      if (body.permissions !== undefined) {
        customPerms = [...new Set((body.permissions as string[]).filter(Boolean))].slice(0, 40);
        if (!canGrantPermissions(u, customPerms)) return err("Gouvernance : vous ne pouvez accorder que des permissions que vous détenez déjà.", 403);
      }
      const expiresAt = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();
      const token = uid() + uid() + uid();
      if (isSupabaseConfigured()) {
        const svc = createServiceClient(); if (!svc) return err("SUPABASE_SERVICE_ROLE_KEY requis côté serveur.", 503);
        const { data: existing } = await svc.from("profiles").select("id").ilike("email", email).maybeSingle();
        if (existing) return err("Un compte existe déjà avec cet e-mail.");
        const { data: dup } = await svc.from("admin_invitations").select("id, expires_at").ilike("email", email).eq("status", "pending");
        if ((dup || []).some((x: any) => new Date(x.expires_at) > new Date())) return err("Une invitation en cours existe déjà pour cet e-mail (révoquez-la d'abord).");
        const { error } = await svc.from("admin_invitations").insert({ email, name: String(body.name || "").slice(0, 80), admin_role: adminRole, permissions: customPerms || [], token_hash: sha256(token), invited_by: u!.id, status: "pending", expires_at: expiresAt });
        if (error) return err("Invitation impossible: " + error.message, 500);
        await svc.from("admin_audit_logs").insert({ actor_id: u!.id, actor_name: u!.name, action: "admin.invite.create", target: email, new_value: adminRole });
        return ok({ token, email, adminRole, expiresAt }, 201);
      }
      return mutate((d) => {
        if (!d.adminInvitations) d.adminInvitations = [];
        if (d.users.some((x) => x.email.toLowerCase() === email)) return err("Un compte existe déjà avec cet e-mail.");
        if (d.adminInvitations.some((x) => x.email === email && x.status === "pending" && new Date(x.expiresAt) > new Date())) return err("Une invitation en cours existe déjà pour cet e-mail (révoquez-la d'abord).");
        const inv: AdminInvitation = { id: uid(), email, name: String(body.name || "").slice(0, 80), adminRole: adminRole as any, permissions: customPerms, tokenHash: sha256(token), invitedBy: u!.id, invitedByName: u!.name, status: "pending", expiresAt, createdAt: new Date().toISOString() };
        d.adminInvitations.unshift(inv);
        audit(d, u!, "admin.invite.create", email, "", adminRole);
        const { tokenHash: _th, ...pub } = inv;
        return ok({ invitation: pub, token }, 201);
      });
    }
    case "admin:inviteRevoke": {
      const g = guardAdmin(u, "admins.invite"); if (g) return g;
      if (isSupabaseConfigured()) {
        const svc = createServiceClient(); if (!svc) return err("SUPABASE_SERVICE_ROLE_KEY requis côté serveur.", 503);
        const { data: inv } = await svc.from("admin_invitations").select("*").eq("id", body.invitationId).maybeSingle();
        if (!inv) return err("404", 404);
        if (inv.status !== "pending") return err("Invitation déjà traitée.");
        if (!(inv.invited_by === u!.id || canGrantAdminRole(u, inv.admin_role))) return err("Gouvernance : votre rang ne permet pas de révoquer cette invitation.", 403);
        await svc.from("admin_invitations").update({ status: "revoked" }).eq("id", inv.id);
        await svc.from("admin_audit_logs").insert({ actor_id: u!.id, actor_name: u!.name, action: "admin.invite.revoke", target: inv.email, previous_value: "pending", new_value: "revoked" });
        return ok({ ok: true });
      }
      return mutate((d) => {
        const inv = (d.adminInvitations || []).find((x) => x.id === body.invitationId);
        if (!inv) return err("404", 404);
        if (inv.status !== "pending") return err("Invitation déjà traitée.");
        if (!(inv.invitedBy === u!.id || canGrantAdminRole(u, inv.adminRole))) return err("Gouvernance : votre rang ne permet pas de révoquer cette invitation.", 403);
        inv.status = "revoked";
        audit(d, u!, "admin.invite.revoke", inv.email, "pending", "revoked");
        return ok({ invitation: { ...inv, tokenHash: undefined } });
      });
    }
    case "admin:inviteAccept": {
      // Public endpoint gated by the invitation token (hashed at rest, 7-day expiry, single use).
      const token = String(body.token || "");
      if (!token || !body.name || !body.password || String(body.password).length < 8) return err("Token, nom et mot de passe (8 caractères minimum) requis.");
      if (isSupabaseConfigured()) {
        const svc = createServiceClient(); if (!svc) return err("SUPABASE_SERVICE_ROLE_KEY requis côté serveur.", 503);
        const { data: inv } = await svc.from("admin_invitations").select("*").eq("token_hash", sha256(token)).maybeSingle();
        if (!inv) return err("Invitation introuvable.", 404);
        if (inv.status !== "pending") return err("Invitation déjà utilisée ou révoquée.", 403);
        if (new Date(inv.expires_at) <= new Date()) return err("Invitation expirée.", 403);
        const { data: created, error } = await svc.auth.admin.createUser({ email: inv.email, password: String(body.password), email_confirm: true, user_metadata: { full_name: String(body.name).slice(0, 80) } });
        if (error || !created.user) return err("Création du compte admin impossible: " + (error?.message || "erreur inconnue"));
        const perms = (inv.permissions && inv.permissions.length) ? inv.permissions : ADMIN_ROLE_PERMS[inv.admin_role];
        await svc.from("profiles").update({ account_role: "admin", admin_role: inv.admin_role, permissions: perms }).eq("id", created.user.id);
        await svc.from("admin_invitations").update({ status: "accepted", accepted_user_id: created.user.id }).eq("id", inv.id);
        await svc.from("admin_audit_logs").insert({ actor_id: created.user.id, actor_name: String(body.name), action: "admin.invite.accept", target: inv.email, previous_value: "pending", new_value: inv.admin_role });
        return ok({ user: { id: created.user.id, email: inv.email, role: "admin", adminRole: inv.admin_role } }, 201);
      }
      return mutate((d) => {
        const inv = (d.adminInvitations || []).find((x) => x.tokenHash === sha256(token));
        if (!inv) return err("Invitation introuvable.", 404);
        if (inv.status !== "pending") return err("Invitation déjà utilisée ou révoquée.", 403);
        if (new Date(inv.expiresAt) <= new Date()) return err("Invitation expirée (demandez une nouvelle invitation à un administrateur).", 403);
        if (d.users.some((x) => x.email.toLowerCase() === inv.email)) return err("Un compte existe déjà avec cet e-mail.");
        const { hash, salt } = hashPassword(String(body.password));
        const a: User = { id: uid(), name: String(body.name).slice(0, 80), email: inv.email, passwordHash: hash, passwordSalt: salt, role: "admin", adminRole: inv.adminRole, permissions: inv.permissions && inv.permissions.length ? inv.permissions : [...ADMIN_ROLE_PERMS[inv.adminRole]], status: "active", createdAt: new Date().toISOString() };
        d.users.push(a);
        inv.status = "accepted"; inv.acceptedUserId = a.id;
        audit(d, a, "admin.invite.accept", inv.email, "pending", inv.adminRole);
        return ok({ user: publicUser(a) }, 201);
      });
    }
    case "admin:createAdmin": {
      const g = guardAdmin(u, "admins.invite"); if (g) return g;
      const { name, email, password, adminRole } = body;
      if (!name || !email || !password || !ADMIN_ROLE_PERMS[adminRole]) return err("Données admin invalides.", 400);
      if (!canGrantAdminRole(u, adminRole)) return err("Gouvernance : votre rang ne permet pas d'attribuer le rôle « " + adminRole + " » (Boss/Super réservés au Boss Admin).", 403);
      if (isSupabaseConfigured()) {
        // Admin provisioning is SERVER-SIDE ONLY with the service-role key.
        // The key bypasses RLS, so it never leaves the server (src/lib/supabase/admin.ts);
        // there is intentionally NO public admin registration path.
        const svc = createServiceClient();
        if (!svc) return err("SUPABASE_SERVICE_ROLE_KEY requis côté serveur pour provisionner un administrateur.", 503);
        const { data, error } = await svc.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: name } });
        if (error || !data.user) return err("Création administrateur impossible: " + (error?.message || "erreur inconnue"));
        const { error: upErr } = await svc.from("profiles").update({ account_role: "admin", admin_role: adminRole, permissions: ADMIN_ROLE_PERMS[adminRole] }).eq("id", data.user.id);
        if (upErr) return err("Profil administrateur non mis à jour: " + upErr.message, 500);
        await svc.from("admin_audit_logs").insert({ actor_id: u!.id, actor_name: u!.name, action: "admin.create", target: email, new_value: adminRole });
        return ok({ user: { id: data.user.id, email, role: "admin", adminRole } }, 201);
      }
      if (db.users.some((x) => x.email.toLowerCase() === String(email).toLowerCase())) return err("E-mail déjà utilisé.");
      const { hash, salt } = hashPassword(password);
      return mutate((d) => { const a: User = { id: uid(), name, email, passwordHash: hash, passwordSalt: salt, role: "admin", adminRole, permissions: ADMIN_ROLE_PERMS[adminRole], status: "active", createdAt: new Date().toISOString() }; d.users.push(a); audit(d, u!, "admin.create", email, "", adminRole); return ok({ user: publicUser(a) }, 201); });
    }
    case "admin:setAdminPerms": {
      const g = guardAdmin(u, "admins.roles"); if (g) return g;
      return mutate((d) => {
        const a = d.users.find((x) => x.id === body.userId && x.role === "admin"); if (!a) return err("404", 404);
        const gv = guardAdminGovernance(d, u!, a, "admins.roles"); if (gv) return gv;
        const prevRole = a.adminRole || "";
        const newRole = body.adminRole !== undefined ? body.adminRole : prevRole;
        if (!ADMIN_ROLE_PERMS[newRole]) return err("Rôle admin invalide.");
        if (newRole !== prevRole && !canGrantAdminRole(u!, newRole)) return err("Gouvernance : votre rang ne permet pas d'attribuer le rôle « " + newRole + " ».", 403);
        const lastBoss = isLastActiveBoss(d.users, a.id);
        if (prevRole === "Boss Admin" && newRole !== "Boss Admin" && lastBoss) return err("Gouvernance : impossible de rétrograder le dernier Boss Admin actif.", 403);
        let newPerms: string[] | undefined;
        if (body.permissions !== undefined) {
          newPerms = [...new Set((body.permissions as string[]).filter(Boolean))].slice(0, 40);
          if (!canGrantPermissions(u!, newPerms)) return err("Gouvernance : les permissions accordées doivent être connues et déjà détenues par vous-même (anti-escalade).", 403);
        }
        // Lockout guard: the last active Boss keeps the admin-management core no matter what.
        if (lastBoss) {
          const eff = newPerms !== undefined && newPerms.length ? newPerms : ADMIN_ROLE_PERMS[newRole];
          for (const core of ["admins.invite", "admins.roles", "admins.suspend"]) if (!eff.includes(core)) return err("Gouvernance : le dernier Boss Admin doit conserver les permissions d'administration des administrateurs.", 403);
        }
        const prev = prevRole + ":" + (a.permissions || []).join(",");
        a.adminRole = newRole as any;
        if (newPerms !== undefined) a.permissions = newPerms;
        else if (newRole !== prevRole) a.permissions = [...ADMIN_ROLE_PERMS[newRole]];
        audit(d, u!, "admin.permissions", a.email, prev, a.adminRole + ":" + (a.permissions || []).join(","));
        return ok({ user: publicUser(a) });
      });
    }
    case "admin:toggleAdminStatus": {
      const g = guardAdmin(u, "admins.suspend"); if (g) return g;
      return mutate((d) => {
        const a = d.users.find((x) => x.id === body.userId && x.role === "admin"); if (!a) return err("404", 404);
        const suspending = a.status === "active";
        const gv = guardAdminGovernance(d, u!, a, "admins.suspend", { suspending }); if (gv) return gv;
        const prev = a.status;
        a.status = suspending ? "suspended" : "active";
        if (suspending) d.sessions = d.sessions.filter((s) => s.userId !== a.id); // kill live sessions now
        audit(d, u!, "admin.status", a.email, prev, a.status);
        return ok({ user: publicUser(a) });
      });
    }
    case "admin:removeAdmin": {
      const g = guardAdmin(u, "admins.roles"); if (g) return g;
      if (isSupabaseConfigured()) {
        const svc = createServiceClient(); if (!svc) return err("SUPABASE_SERVICE_ROLE_KEY requis côté serveur.", 503);
        const { data: prof } = await svc.from("profiles").select("id, email, account_role, admin_role, status").eq("id", body.userId).maybeSingle();
        if (!prof || prof.account_role !== "admin") return err("404", 404);
        if (prof.id === u!.id) return err("Gouvernance : impossible de supprimer son propre compte.", 403);
        const { count: bossActive } = await svc.from("profiles").select("id", { count: "exact", head: true }).eq("account_role", "admin").eq("admin_role", "Boss Admin").eq("status", "active");
        const { count: bossAll } = await svc.from("profiles").select("id", { count: "exact", head: true }).eq("account_role", "admin").eq("admin_role", "Boss Admin");
        if (!canManageAdmin(u, prof.admin_role, bossAll || 1)) return err("Gouvernance : votre rang ne permet pas de gérer cet administrateur.", 403);
        if (prof.admin_role === "Boss Admin" && prof.status === "active" && (bossActive || 0) <= 1) return err("Gouvernance : impossible de supprimer le dernier Boss Admin actif.", 403);
        const { error } = await svc.auth.admin.deleteUser(prof.id);
        if (error) return err("Suppression impossible: " + error.message, 500);
        await svc.from("admin_audit_logs").insert({ actor_id: u!.id, actor_name: u!.name, action: "admin.remove", target: prof.email || prof.id, previous_value: prof.admin_role || "", new_value: "removed" });
        return ok({ removed: prof.email || prof.id });
      }
      return mutate((d) => {
        const a = d.users.find((x) => x.id === body.userId && x.role === "admin"); if (!a) return err("404", 404);
        const gv = guardAdminGovernance(d, u!, a, "admins.roles", { removing: true }); if (gv) return gv;
        const snapshot = a.email + " (" + (a.adminRole || "admin") + ")";
        d.users = d.users.filter((x) => x.id !== a.id);
        d.sessions = d.sessions.filter((s) => s.userId !== a.id);
        audit(d, u!, "admin.remove", snapshot, a.adminRole || "", "removed");
        return ok({ removed: snapshot });
      });
    }
    case "admin:userStatus": {
      // Account status management (suspend/reactivate any account). Requires accounts.manage.
      const g = guardAdmin(u, "accounts.manage"); if (g) return g;
      if (body.userId === u!.id) return err("Vous ne pouvez pas suspendre votre propre compte.");
      if (isSupabaseConfigured()) {
        const svc = createServiceClient();
        if (!svc) return err("SUPABASE_SERVICE_ROLE_KEY requis côté serveur pour gérer les comptes.", 503);
        const { data: prof } = await svc.from("profiles").select("status, email, account_role, admin_role").eq("id", body.userId).maybeSingle();
        if (!prof) return err("Compte introuvable.", 404);
        if (prof.account_role === "admin") {
          const { count: bossAll } = await svc.from("profiles").select("id", { count: "exact", head: true }).eq("account_role", "admin").eq("admin_role", "Boss Admin");
          const { count: bossActive } = await svc.from("profiles").select("id", { count: "exact", head: true }).eq("account_role", "admin").eq("admin_role", "Boss Admin").eq("status", "active");
          if (!canManageAdmin(u, prof.admin_role, bossAll || 1)) return err("Gouvernance : votre rang ne permet pas de gérer cet administrateur.", 403);
          if (prof.admin_role === "Boss Admin" && prof.status === "active" && (bossActive || 0) <= 1) return err("Gouvernance : impossible de suspendre le dernier Boss Admin actif.", 403);
        }
        const next = prof.status === "active" ? "suspended" : "active";
        const { error } = await svc.from("profiles").update({ status: next }).eq("id", body.userId);
        if (error) return err(error.message, 500);
        if (next === "suspended") { try { await svc.auth.admin.signOut(body.userId, "global"); } catch { /* tokens expire; profile status also blocks app access */ } }
        await svc.from("admin_audit_logs").insert({ actor_id: u!.id, actor_name: u!.name, action: "account.status", target: prof.email || body.userId, previous_value: prof.status, new_value: next });
        return ok({ ok: true, status: next });
      }
      return mutate((d) => {
        const a = d.users.find((x) => x.id === body.userId); if (!a) return err("Compte introuvable.", 404);
        if (a.role === "admin") { const gv = guardAdminGovernance(d, u!, a, "accounts.manage", { suspending: a.status === "active" }); if (gv) return gv; }
        const prev = a.status; a.status = a.status === "active" ? "suspended" : "active";
        if (a.status === "suspended") d.sessions = d.sessions.filter((s) => s.userId !== a.id); // kill live sessions now
        audit(d, u!, "account.status", a.email, prev, a.status);
        notify(d, { userId: a.id, title: "Votre compte Catch: " + a.status, body: "", type: "account_status" });
        return ok({ user: publicUser(a) });
      });
    }
    // ---------- CATCH MAX PLANS (architecture configurable; billing NEVER activated here) ----------
    case "admin:planSave": {
      const g = guardAdmin(u, "finance.settings"); if (g) return g;
      return mutate((d) => {
        if (!d.subscriptionPlans) d.subscriptionPlans = [];
        const entitlements: string[] = [...new Set<string>((body.entitlements || []).filter((x: string) => (ENTITLEMENT_CATALOG as readonly any[]).some((e) => e.key === x)))];
        const price = Math.max(0, Math.round(Number(body.priceCentsMonthly) || 0));
        const overrideRaw = body.commissionPercentOverride;
        const override = overrideRaw === null || overrideRaw === "" || overrideRaw === undefined ? null : Math.min(90, Math.max(0, parseFloat(overrideRaw)));
        if (override !== null && !isFinite(override)) return err("Commission du plan invalide.");
        if (body.id) {
          const plan = d.subscriptionPlans.find((x) => x.id === body.id); if (!plan) return err("404", 404);
          const prev = plan.name + ":" + (plan.entitlements || []).join(",");
          plan.name = String(body.name || plan.name).slice(0, 80);
          plan.priceCentsMonthly = price; plan.entitlements = entitlements;
          plan.commissionPercentOverride = override; plan.active = body.active !== false; plan.billingEnabled = false as const;
          audit(d, u!, "plan.update", plan.slug, prev, plan.name + ":" + entitlements.join(","));
          return ok({ plan });
        }
        const name = String(body.name || "").trim().slice(0, 80);
        if (!name) return err("Nom du plan requis.");
        const slug = slugify(name) + "-" + uid().slice(0, 4);
        const plan: SubscriptionPlan = { id: uid(), name, slug, priceCentsMonthly: price, billingEnabled: false, entitlements, commissionPercentOverride: override, active: body.active !== false, createdAt: new Date().toISOString() };
        d.subscriptionPlans.unshift(plan);
        audit(d, u!, "plan.create", slug + " (billing DISABLED)", "", name + " — " + entitlements.join(","));
        return ok({ plan }, 201);
      });
    }
    case "admin:merchantPlan": {
      const g = guardAdmin(u, "finance.settings"); if (g) return g;
      return mutate((d) => {
        const m = d.merchants.find((x) => x.id === body.merchantId); if (!m) return err("404", 404);
        const prev = (m.subscriptionPlanId || "none") + ":" + (m.subscriptionStatus || "none");
        if (!body.planId) { m.subscriptionPlanId = undefined; m.subscriptionStatus = "none"; m.subscriptionSince = undefined; }
        else {
          const plan = (d.subscriptionPlans || []).find((x) => x.id === body.planId && x.active);
          if (!plan) return err("Plan introuvable ou inactif.");
          const status = ["trial", "active", "comped"].includes(body.status) ? body.status : "trial";
          m.subscriptionPlanId = plan.id; m.subscriptionStatus = status as any;
          if (!m.subscriptionSince) m.subscriptionSince = new Date().toISOString();
        }
        audit(d, u!, "merchant.plan", m.name, prev, (m.subscriptionPlanId || "none") + ":" + (m.subscriptionStatus || "none") + " (no billing charged)");
        return ok({ merchant: m });
      });
    }
    case "admin:sponsoredSave": {
      // Sponsored placements: PAID visibility, always labelled, NEVER part of organic ranking.
      // Eligibility requires the sponsored.eligible entitlement (Catch Max) — assignment stays manual.
      const g = guardAdmin(u, "finance.settings"); if (g) return g;
      return mutate((d) => {
        const ids = [...new Set((body.productIds || []).map((x: string) => String(x)))].slice(0, 24);
        for (const pid of ids) {
          const prod = d.products.find((x) => x.id === pid);
          if (!prod) return err("Produit sponsorisé introuvable: " + pid);
          const mm = d.merchants.find((x) => x.id === prod.merchantId);
          if (!hasEntitlement(mm, d.subscriptionPlans, "sponsored.eligible")) return err("La boutique « " + (mm?.name || "?") + " » n'est pas éligible aux placements sponsorisés (entitlement sponsored.eligible requis — Catch Max).");
        }
        const prev = d.settings.sponsoredProductIds || "[]";
        d.settings.sponsoredProductIds = JSON.stringify(ids);
        audit(d, u!, "sponsored.update", "platform", prev, JSON.stringify(ids));
        return ok({ sponsoredProductIds: ids });
      });
    }
    case "admin:categorySave": {
      const g = guardAdmin(u, "settings.edit"); if (g) return g;
      if (!String(body.nameFr || "").trim()) return err("Nom (FR) requis.");
      return mutate((d) => {
        const existing = body.id ? d.categories.find((x) => x.id === body.id) : undefined;
        const slug = body.slug !== undefined && String(body.slug).trim() ? slugFromName(String(body.slug)) : existing?.slug || slugFromName(String(body.nameFr));
        if (d.categories.some((x) => x.slug === slug && x.id !== existing?.id)) return err("Slug déjà utilisé par une autre catégorie : " + slug);
        const parentId = body.parentId ? String(body.parentId) : undefined;
        if (parentId) {
          if (existing && parentId === existing.id) return err("Une catégorie ne peut pas être sa propre parente.");
          const parent = d.categories.find((x) => x.id === parentId);
          if (!parent) return err("Catégorie parente introuvable.");
          if (parent.parentId) return err("Profondeur maximale : la parente doit être une catégorie principale.");
        }
        const clean = (v: any) => { const o: any = {}; for (const k of ["fr", "en", "ar"]) if (v && v[k]) o[k] = String(v[k]).slice(0, 500); return Object.keys(o).length ? o : undefined; };
        const fields: any = {
          slug, icon: String(body.icon || existing?.icon || "•").slice(0, 8),
          name: { fr: String(body.nameFr).trim(), en: String(body.nameEn || body.nameFr), ar: String(body.nameAr || body.nameFr) },
          parentId,
          image: body.image ? String(body.image).slice(0, 1000) : undefined,
          description: clean(body.description) || (existing?.description as any),
          seoTitle: clean(body.seoTitle) || (existing?.seoTitle as any),
          seoDescription: clean(body.seoDescription) || (existing?.seoDescription as any),
          active: body.active === undefined ? existing?.active : !!body.active,
        };
        let cat: any;
        if (existing) { Object.assign(existing, fields); cat = existing; }
        else { cat = { id: uid(), ...fields }; d.categories.push(cat); }
        audit(d, u!, "category.save", cat.name.fr, "", slug);
        return ok({ category: cat });
      });
    }
    case "admin:categoryDelete": {
      const g = guardAdmin(u, "settings.edit"); if (g) return g;
      return mutate((d) => {
        const cat = d.categories.find((x) => x.id === body.id);
        if (!cat) return err("Catégorie introuvable.", 404);
        if (d.categories.some((x) => x.parentId === cat.id)) return err("Supprimez d'abord les sous-catégories.");
        if (d.products.some((x) => x.categoryId === cat.id)) return err("Des produits utilisent encore cette catégorie : réassignez-les d'abord.");
        d.categories = d.categories.filter((x) => x.id !== cat.id);
        audit(d, u!, "category.delete", cat.name.fr);
        return ok({ ok: true });
      });
    }
    case "admin:legalSave": {
      const g = guardAdmin(u, "settings.edit"); if (g) return g;
      const slug = slugFromName(String(body.slug || ""));
      if (!slug || slug === "produit") return err("Slug de page invalide.");
      if (!String(body.titleFr || "").trim() || !String(body.bodyFr || "").trim()) return err("Titre et contenu (FR) requis.");
      return mutate((d) => {
        if (!d.legalPages) d.legalPages = [];
        const existing = d.legalPages.find((x) => x.slug === slug);
        const fields = {
          title: { fr: String(body.titleFr).trim().slice(0, 200), en: String(body.titleEn || body.titleFr).trim().slice(0, 200), ar: String(body.titleAr || body.titleFr).trim().slice(0, 200) },
          body: { fr: String(body.bodyFr).slice(0, 30000), en: String(body.bodyEn || body.bodyFr).slice(0, 30000), ar: String(body.bodyAr || body.bodyFr).slice(0, 30000) },
          summary: { fr: String(body.summaryFr || "").slice(0, 500), en: String(body.summaryEn || body.summaryFr || "").slice(0, 500), ar: String(body.summaryAr || body.summaryFr || "").slice(0, 500) },
          status: body.status === "draft" ? "draft" as const : "published" as const,
          reviewStatus: body.reviewStatus === "validated" ? "validated" as const : "pending" as const,
          validationNotes: body.validationNotes !== undefined ? String(body.validationNotes).slice(0, 5000) : existing?.validationNotes,
          updatedAt: new Date().toISOString(), updatedBy: u!.name,
        };
        let page: any;
        if (existing) {
          existing.revisions = [{ at: existing.updatedAt, by: existing.updatedBy, titleFr: existing.title.fr, bodyFr: existing.body.fr, status: existing.status }, ...(existing.revisions || [])].slice(0, 5);
          Object.assign(existing, fields); page = existing;
        } else { page = { id: uid(), slug, ...fields, revisions: [] }; d.legalPages.push(page); }
        audit(d, u!, "legal.save", slug, "", fields.status + "/" + fields.reviewStatus);
        return ok({ page });
      });
    }
    case "admin:promotionSave": {
      const g = guardAdmin(u, "settings.edit"); if (g) return g;
      return mutate((d) => { const p = { id: body.id || uid(), title: body.title, description: body.description || "", percent: parseInt(body.percent || "0"), active: body.active !== false, createdAt: new Date().toISOString() }; if (!p.title) return err("Titre requis."); const i = d.promotions.findIndex((x) => x.id === p.id); if (i >= 0) d.promotions[i] = p; else d.promotions.unshift(p); audit(d, u!, "promotion.save", p.title); return ok({ promotion: p }); });
    }
  }
  return err("Action inconnue: " + action, 404);
}


/** Merchant tenant + permission gate — enforced server-side for every merchant mutation. */
function childView(db: ReturnType<typeof loadDB>, o: ReturnType<typeof loadDB>["orders"][number]) {
  const mm = db.merchants.find((m) => m.id === o.merchantId);
  const del = o.deliveryId ? db.deliveries.find((x) => x.id === o.deliveryId) : db.deliveries.find((x) => x.orderId === o.id);
  const courier = del?.courierId ? db.couriers.find((c) => c.id === del.courierId) : undefined;
  return { ...o, merchantName: mm?.name || "", merchantSlug: mm?.slug || "", delivery: del ? { id: del.id, status: del.status, provider: del.provider, courierName: del.courierName || "", vehicle: courier?.vehicle || "", attempts: del.attempts || 1, failureReason: del.failureReason || "", history: del.history } : null };
}
function buildCodReport(db: ReturnType<typeof loadDB>) {
  const collected = db.payments.filter((pp) => (pp.codCollectedCents || 0) > 0);
  const sum = (f: (pp: (typeof collected)[number]) => number) => collected.reduce((s, pp) => s + (f(pp) || 0), 0);
  const totals = {
    codCollectedCents: sum((pp) => pp.codCollectedCents || 0), codRemittedCents: sum((pp) => pp.codRemittedCents || 0),
    codOutstandingCents: sum((pp) => codOutstandingCents(pp)), productCents: sum((pp) => pp.productCents || 0),
    deliveryCents: sum((pp) => pp.deliveryCents || 0), commissionCents: sum((pp) => pp.commissionCents || 0),
    courierFeeCents: sum((pp) => pp.courierFeeCents || 0), merchantPayoutCents: sum((pp) => pp.merchantPayoutCents || 0),
    collectedCount: collected.length,
  };
  const byMap = new Map<string, any>();
  for (const pp of collected) {
    const isCourier = pp.codCollectedByType === "courier";
    const key = (isCourier ? "courier:" : "merchant:") + (pp.codCollectedById || "direct");
    const row = byMap.get(key) || { key, type: isCourier ? "courier" : "merchant", label: isCourier ? (db.users.find((x) => x.id === pp.codCollectedById)?.name || db.couriers.find((c) => c.courierUserId === pp.codCollectedById)?.name || "Livreur") : "Boutiques (encaissement direct)", collectedCents: 0, remittedCents: 0, outstandingCents: 0, count: 0 };
    row.collectedCents += pp.codCollectedCents || 0; row.remittedCents += pp.codRemittedCents || 0;
    row.outstandingCents = codOutstandingCents({ codCollectedCents: row.collectedCents || 0, codRemittedCents: row.remittedCents || 0 } as any); row.count++;
    byMap.set(key, row);
  }
  const settlements = {
    pendingCents: db.settlements.filter((s) => s.status === "pending").reduce((a, s) => a + s.amountCents, 0),
    settledCents: db.settlements.filter((s) => s.status === "settled").reduce((a, s) => a + s.amountCents, 0),
    pendingCount: db.settlements.filter((s) => s.status === "pending").length,
    settledCount: db.settlements.filter((s) => s.status === "settled").length,
  };
  const online = db.payments.filter((pp) => pp.method === "online");
  const detail = collected.map((pp) => {
    const o = db.orders.find((x) => x.id === pp.orderId);
    const mm = o ? db.merchants.find((x) => x.id === o.merchantId) : undefined;
    return { paymentId: pp.id, orderId: pp.orderId, orderCode: o?.code || "", merchantName: mm?.name || "", status: pp.status, collectedCents: pp.codCollectedCents || 0, remittedCents: pp.codRemittedCents || 0, outstandingCents: codOutstandingCents(pp), collectedByType: pp.codCollectedByType || "", collectedAt: pp.codCollectedAt || "" };
  }).sort((a, b) => b.outstandingCents - a.outstandingCents);
  return { totals, byCourier: [...byMap.values()], detail, settlements, online: { count: online.length, cents: online.reduce((a, pp) => a + pp.productCents + pp.deliveryCents, 0) }, paymentStatus: paymentProviderStatus() };
}
function parentView(db: ReturnType<typeof loadDB>, p: ReturnType<typeof loadDB>["parentOrders"][number]) {
  const children = db.orders.filter((o) => o.parentId === p.id).map((o) => childView(db, o));
  return { ...p, status: deriveParentStatus(children.map((c) => c.status)), children };
}
/** Pre-parent-order legacy children (old checkouts) wrapped as single-child parents for the customer UI. */
function orphanView(db: ReturnType<typeof loadDB>, o: ReturnType<typeof loadDB>["orders"][number]) {
  return { id: "legacy-" + o.id, code: o.code, legacy: true, customerUserId: o.customerUserId, customerName: o.customerName, phone: o.phone, city: o.city, district: o.district, address: o.address, paymentMethod: o.paymentMethod, subtotalCents: o.subtotalCents, deliveryFeeCents: o.deliveryFeeCents, totalCents: o.totalCents, status: o.status, createdAt: o.createdAt, updatedAt: o.updatedAt, children: [childView(db, o)] };
}
function gateMerchant(db: ReturnType<typeof loadDB>, u: User | null, perm?: string) {
  if (!u) return { error: err("403", 403) };
  const m = myMerchant(db, u);
  if (!m) return { error: err("Aucune boutique liée à ce compte.", 403) };
  const isOwner = m.ownerUserId === u.id;
  if (perm && !merchantPermsFor(u, isOwner).includes(perm)) return { error: err("Permission « " + perm + " » requise pour cette action. Contactez le propriétaire de la boutique.", 403) };
  return { merchant: m, isOwner };
}

function myMerchant(db: ReturnType<typeof loadDB>, u: User | null) {
  if (!u || u.role !== "merchant" || !u.merchantId) return null;
  return db.merchants.find((m) => m.id === u.merchantId) || null;
}
const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
/** Governance guard for admin-on-admin management: perm + rank + no self-management + last-Boss lockout. Returns an error response or null. */
function guardAdminGovernance(d: ReturnType<typeof loadDB>, actor: User, target: User, perm: string, opts: { suspending?: boolean; removing?: boolean } = {}) {
  const g = guardAdmin(actor, perm); if (g) return g;
  if (target.id === actor.id) return err("Gouvernance : un administrateur ne peut pas modifier, suspendre ou supprimer son propre compte.", 403);
  const bossCount = d.users.filter((x) => x.role === "admin" && x.adminRole === "Boss Admin").length;
  if (!canManageAdmin(actor, target.adminRole, bossCount)) return err("Gouvernance : votre rang ne permet pas de gérer cet administrateur (hiérarchie Boss > Super > spécialistes).", 403);
  // Lockout protection: never suspend/remove the platform's last ACTIVE Boss Admin.
  if ((opts.suspending || opts.removing) && isLastActiveBoss(d.users, target.id)) return err("Gouvernance : impossible de suspendre ou supprimer le dernier Boss Admin actif (risque de verrouillage).", 403);
  return null;
}
function guardAdmin(u: User | null, perm: string) {
  if (!u || u.role !== "admin") return err("Réservé aux administrateurs.", 403);
  if (!hasPerm(u, perm)) return err(`Permission « ${perm} » requise pour ce rôle admin.`, 403);
  return null;
}
function storeQrScans(db: ReturnType<typeof loadDB>, merchantId: string): number {
  // Store-QR scans are recorded without campaignId (legacy /s/<merchantQr> route).
  return db.analytics.filter((e) => e.merchantId === merchantId && e.type === "qr_scan" && !e.campaignId).length;
}
function analyticsFor(db: ReturnType<typeof loadDB>, merchantId: string) {
  const ev = db.analytics.filter((a) => a.merchantId === merchantId);
  const orders = db.orders.filter((o) => o.merchantId === merchantId);
  return {
    qrScans: ev.filter((a) => a.type === "qr_scan").length,
    productViews: ev.filter((a) => a.type === "product_view").length,
    storeViews: ev.filter((a) => a.type === "store_view").length,
    qrAttributedOrders: orders.filter((o) => o.qrAttributed).length,
    qrAttributedRevenueCents: orders.filter((o) => o.qrAttributed).reduce((s, o) => s + o.subtotalCents, 0),
    conversion: ev.length ? Math.round((orders.length / Math.max(1, ev.filter((a) => a.type === "product_view").length)) * 1000) / 10 : 0,
  };
}

// Serialized dispatch: every request runs to completion before the next, so
// check-then-decrement sequences (checkout, stock adjust) are atomic even
// under concurrent purchases. (Supabase mode: same guarantee via the
// adjust_variant_stock RPC + CHECK stock >= 0 — see migration 0003.)
let dispatchQueue: Promise<unknown> = Promise.resolve();
export function handle(action: string, body: any, ctx: Ctx) {
  const run = () => handleInner(action, body, ctx);
  const result = dispatchQueue.then(run, run);
  dispatchQueue = result.then(() => undefined, () => undefined);
  return result;
}
