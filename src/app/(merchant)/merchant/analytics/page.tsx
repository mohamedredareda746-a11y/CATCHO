import React from "react";
import { Banknote, ShoppingBag, TriangleAlert, Repeat2, Eye, QrCode, Scissors } from "lucide-react";
import { merchantContext, MerchantShell, Denied } from "../_shared";
import { madShort, summarizeMerchantSales, applyRealSignals } from "@/lib/logic";

export const metadata = { title: "Analytique des ventes — Catch Marchand" };

export default async function MerchantAnalytics() {
  const { merchant, perms, db } = await merchantContext();
  if (!perms.includes("analytics.view")) {
    return (
      <MerchantShell title="Analytique des ventes" perms={perms}>
        <Denied perm="analytics.view" />
      </MerchantShell>
    );
  }
  // AUD-02: views/sales shown here are derived from real events and orders.
  const products = applyRealSignals(db.products.filter((p) => p.merchantId === merchant.id), db);
  const summary = summarizeMerchantSales(db.orders, merchant.id, 30);
  const maxDay = Math.max(1, ...summary.byDay.map((d) => d.revenueCents));
  const views = products.reduce((s, p) => s + p.views, 0);
  const qrScans = db.analytics.filter((a) => a.type === "qr_scan" && a.merchantId === merchant.id).length;
  const settlements = db.settlements.filter((s) => s.merchantId === merchant.id);
  const settledCents = settlements.filter((s) => s.status === "settled").reduce((s, x) => s + x.amountCents, 0);
  const pendingCents = settlements.filter((s) => s.status === "pending").reduce((s, x) => s + x.amountCents, 0);
  const byId = new Map(products.map((p) => [p.id, p]));

  const card = (label: string, value: string, sub: string, Icon: any) => (
    <div className="rounded-3xl bg-white border border-line shadow-card p-4">
      <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-stone-400"><Icon size={14} aria-hidden /> {label}</p>
      <p className="mt-1 font-display text-2xl font-black">{value}</p>
      <p className="text-xs text-stone-400">{sub}</p>
    </div>
  );

  return (
    <MerchantShell title="Analytique des ventes" sub={"30 derniers jours · chiffres calculés à partir de vos vraies commandes, vues et scans QR — aucun chiffre inventé."} perms={perms}>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {card("Revenu livré", madShort(summary.revenueCents), "Sous-total des commandes livrées", Banknote)}
        {card("Panier moyen", madShort(summary.avgOrderCents), "Sur " + summary.ordersCount + " commande(s) non annulée(s)", ShoppingBag)}
        {card("Annulations", String(summary.cancelledCount), "Refusées + annulées (30 j)", TriangleAlert)}
        {card("Articles vendus", String(summary.unitsSold), "Ventes brutes du mois", Repeat2)}
        {card("Vues produits", views.toLocaleString("fr-FR"), "Fiches produit consultées", Eye)}
        {card("Scans QR boutique", String(qrScans), "Code : " + merchant.qrCode, QrCode)}
        {card("COD reversé", madShort(settledCents), "Settlements finalisés", Banknote)}
        {card("COD en attente", madShort(pendingCents), "À reverser par Catch", Scissors)}
      </div>

      <section className="mt-5 rounded-3xl bg-white border border-line shadow-card p-4 sm:p-5">
        <h2 className="font-bold">Revenu quotidien (30 jours)</h2>
        <div className="mt-3 flex h-36 items-end gap-[3px]" role="img" aria-label="Revenu quotidien sur 30 jours">
          {summary.byDay.map((d) => (
            <div key={d.date} title={d.date + " — " + madShort(d.revenueCents) + " (" + d.count + " cmd)"} className={"flex-1 rounded-t " + (d.revenueCents ? "bg-pine" : "bg-stone-200")} style={{ height: Math.max(2, Math.round((d.revenueCents / maxDay) * 100)) + "%" }} />
          ))}
        </div>
        <div className="mt-1 flex justify-between text-[11px] text-stone-400"><span>{summary.byDay[0]?.date}</span><span>{summary.byDay[summary.byDay.length - 1]?.date}</span></div>
      </section>

      <section className="mt-5 rounded-3xl bg-white border border-line shadow-card p-4 sm:p-5">
        <h2 className="font-bold">Meilleures ventes (par revenu, 30 j)</h2>
        {summary.topProducts.length === 0 ? <p className="mt-1 text-sm text-stone-400">Aucune vente sur la période.</p> : (
          <ul className="mt-2 divide-y divide-line text-sm">
            {summary.topProducts.map((t, i) => {
              const p = byId.get(t.productId);
              return (
                <li key={t.productId} className="flex items-center justify-between gap-2 py-2">
                  <span><b className="text-stone-400">{i + 1}.</b> {t.name} <span className="text-xs text-stone-400">· {t.units} vendu(s){p ? " · stock " + p.variants.reduce((s, v) => s + v.stock, 0) + " · " + p.views + " vues" : ""}</span></span>
                  <b>{madShort(t.revenueCents)}</b>
                </li>
              );
            })}
          </ul>
        )}
        <p className="mt-3 text-xs leading-relaxed text-stone-400">
          Classement Catch : les produits sont mis en avant selon des signaux réels (fraîcheur, stock, ventes vérifiées, proximité). Les marchands ne peuvent pas acheter leur rang organique ; tout emplacement sponsorisé est étiqueté comme tel.
        </p>
      </section>
    </MerchantShell>
  );
}
