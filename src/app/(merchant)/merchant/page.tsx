import React from "react";
import Link from "next/link";
import { Banknote, ShoppingBag, Package, TriangleAlert, ArrowRight, RotateCcw } from "lucide-react";
import { merchantContext, MerchantShell, fmtDT } from "./_shared";
import { madShort, productStock, summarizeMerchantSales } from "@/lib/logic";
import { QuestionAnswer } from "@/components/merchant/SmallActions";

export const metadata = { title: "Tableau de bord marchand — Catch" };

export default async function MerchantDashboard() {
  const { merchant, perms, db } = await merchantContext();
  const orders = db.orders.filter((o) => o.merchantId === merchant.id);
  const products = db.products.filter((p) => p.merchantId === merchant.id);
  const threshold = parseInt(db.settings.lowStockThreshold || "5");
  const summary = summarizeMerchantSales(db.orders, merchant.id, 30);
  const pending = orders.filter((o) => ["placed", "confirmed", "preparing"].includes(o.status));
  const lowRows = products.filter((p) => p.status === "active").flatMap((p) => p.variants.filter((v) => v.stock <= threshold).map((v) => ({ product: p, variant: v })));
  const movements = db.inventoryMovements.filter((m) => products.some((p) => p.id === m.productId)).slice(0, 10);
  const usersById = new Map(db.users.map((u) => [u.id, u.name]));
  const productName = (id: string) => products.find((p) => p.id === id)?.name || "Produit supprimé";
  const pendingReturns = db.returns.filter((r) => r.merchantId === merchant.id && r.status === "requested");
  const questions = perms.includes("communications.manage") ? db.questions.filter((q) => !q.answer && products.some((p) => p.id === q.productId)) : [];
  const last14 = summary.byDay.slice(-14);
  const maxDay = Math.max(1, ...last14.map((d) => d.revenueCents));

  const kpi = (label: string, value: string, href: string, Icon: any, accent?: string) => (
    <Link href={href} className="rounded-3xl bg-white border border-line shadow-card p-4 hover:border-pine/40 transition">
      <p className="flex items-center gap-1.5 text-xs font-bold text-stone-400 uppercase tracking-wide"><Icon size={14} aria-hidden /> {label}</p>
      <p className={"mt-1 font-display text-2xl font-black " + (accent || "")}>{value}</p>
    </Link>
  );

  return (
    <MerchantShell title={"Bonjour, " + merchant.name.replace(/^Demo\s—\s/, "")} sub={merchant.city + (merchant.district ? " · " + merchant.district : "") + " — données réelles de votre boutique (30 derniers jours)."} perms={perms}>
      {merchant.verificationStatus !== "verified" && (
        <p className="mb-4 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm font-semibold text-amber-900">
          Votre boutique est en cours de vérification par Catch{merchant.verificationStatus === "rejected" ? " (candidature refusée : " + (merchant.rejectionReason || "voir e-mail") + ")" : ""}. Vous pouvez préparer vos produits et stocks ; ils ne seront publiés qu&rsquo;après validation.
        </p>
      )}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpi("Revenu livré (30 j)", madShort(summary.revenueCents), "/merchant/analytics", Banknote)}
        {kpi("Commandes en cours", String(pending.length), "/merchant/orders", ShoppingBag, pending.length ? "text-amber-700" : "")}
        {kpi("Produits actifs", String(products.filter((p) => p.status === "active").length), "/merchant/products", Package)}
        {kpi("Alertes stock faible", String(lowRows.length), "/merchant/inventory", TriangleAlert, lowRows.length ? "text-red-600" : "text-pine")}
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <section className="rounded-3xl bg-white border border-line shadow-card p-4 sm:p-5">
          <h2 className="flex items-center justify-between font-bold">Activité — 14 derniers jours <Link className="text-sm font-bold text-pine flex items-center gap-1" href="/merchant/analytics">Analytique <ArrowRight size={14} aria-hidden /></Link></h2>
          <div className="mt-3 flex h-28 items-end gap-1" role="img" aria-label="Revenu quotidien des 14 derniers jours">
            {last14.map((d) => (
              <div key={d.date} title={d.date + " — " + madShort(d.revenueCents) + " (" + d.count + " cmd)"} className={"flex-1 rounded-t-md " + (d.revenueCents ? "bg-pine" : "bg-stone-200")} style={{ height: Math.max(3, Math.round((d.revenueCents / maxDay) * 100)) + "%" }} />
            ))}
          </div>
          <p className="mt-2 text-xs text-stone-400">Panier moyen (commandes non annulées) : <b className="text-stone-600">{madShort(summary.avgOrderCents)}</b> · {summary.unitsSold} article(s) vendu(s) · {summary.cancelledCount} annulation(s).</p>
          <h3 className="mt-4 font-bold text-sm">Commandes à traiter</h3>
          {pending.length === 0 ? <p className="mt-1 text-sm text-stone-400">Rien en attente. 🎉</p> : (
            <ul className="mt-2 divide-y divide-line">
              {pending.slice(0, 5).map((o) => (
                <li key={o.id}><Link href={"/merchant/orders/" + o.id} className="flex items-center justify-between gap-2 py-2 text-sm hover:text-pine">
                  <span><b className="font-mono" dir="ltr">{o.code}</b> · {o.customerName} ({o.city})</span>
                  <span className="flex items-center gap-2"><span className="font-bold">{madShort(o.totalCents)}</span><span className="rounded-full bg-gold/25 px-2 py-0.5 text-[11px] font-bold text-yellow-800">{o.status}</span></span>
                </Link></li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-3xl bg-white border border-line shadow-card p-4 sm:p-5">
          <h2 className="font-bold">Stock faible (seuil : {threshold})</h2>
          {lowRows.length === 0 ? <p className="mt-1 text-sm text-stone-400">Aucune variante sous le seuil.</p> : (
            <ul className="mt-2 divide-y divide-line">
              {lowRows.slice(0, 6).map(({ product, variant }) => (
                <li key={variant.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                  <span>{product.name} <span className="text-stone-400">— {variant.name} · <span className="font-mono text-xs">{variant.sku}</span></span></span>
                  <span className={"rounded-full px-2 py-0.5 text-xs font-black " + (variant.stock === 0 ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-800")}>{variant.stock} restant</span>
                </li>
              ))}
            </ul>
          )}
          <h3 className="mt-4 font-bold text-sm">Derniers mouvements de stock</h3>
          {movements.length === 0 ? <p className="mt-1 text-sm text-stone-400">Aucun mouvement journalisé.</p> : (
            <ul className="mt-2 divide-y divide-line text-sm">
              {movements.map((m) => (
                <li key={m.id} className="py-1.5">
                  <span className={"font-black " + (m.delta >= 0 ? "text-pine" : "text-red-600")}>{m.delta > 0 ? "+" : ""}{m.delta}</span>{" "}
                  {productName(m.productId)} <span className="text-stone-400">({m.before} → {m.after}) · {m.reason}</span>
                  <span className="block text-[11px] text-stone-400">{usersById.get(m.byUserId) || "Client"} · {fmtDT(m.createdAt)}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2"><Link href="/merchant/inventory" className="text-sm font-bold text-pine">Ouvrir l&rsquo;inventaire et le journal complet →</Link></p>
        </section>
      </div>

      {pendingReturns.length > 0 && (
        <section className="mt-5 rounded-3xl border border-amber-300 bg-amber-50 p-4 sm:p-5">
          <h2 className="flex items-center gap-2 font-bold text-amber-900"><RotateCcw size={17} aria-hidden /> Retours à traiter ({pendingReturns.length})</h2>
          <ul className="mt-2 divide-y divide-amber-200/70 text-sm">
            {pendingReturns.slice(0, 5).map((r) => (
              <li key={r.id} className="py-2"><Link href={"/merchant/orders/" + r.orderId} className="flex flex-wrap items-center justify-between gap-2 hover:text-pine">
                <span><b className="font-mono" dir="ltr">{r.code}</b> · {r.items.map((i) => i.qty + "× " + i.name).join(", ")}</span>
                <span className="font-bold text-pine">Traiter le retour →</span>
              </Link></li>
            ))}
          </ul>
        </section>
      )}

      {perms.includes("communications.manage") && (
        <section className="mt-5 rounded-3xl bg-white border border-line shadow-card p-4 sm:p-5">
          <h2 className="font-bold">Questions clients en attente ({questions.length})</h2>
          {questions.length === 0 ? <p className="mt-1 text-sm text-stone-400">Aucune question sans réponse.</p> : (
            <ul className="mt-2 divide-y divide-line">
              {questions.slice(0, 5).map((q) => (
                <li key={q.id} className="py-3">
                  <p className="text-sm"><b>{productName(q.productId)}</b> — « {q.question} » <span className="text-xs text-stone-400">({usersById.get(q.userId || "") || "Client"}, {fmtDT(q.createdAt)})</span></p>
                  <QuestionAnswer questionId={q.id} />
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </MerchantShell>
  );
}
