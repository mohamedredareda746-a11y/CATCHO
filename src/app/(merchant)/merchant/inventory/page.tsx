import React from "react";
import { Boxes, History } from "lucide-react";
import { merchantContext, MerchantShell, Denied, fmtDT } from "../_shared";
import StockAdjustForm from "@/components/merchant/StockAdjustForm";
import { SmartImage } from "@/components/ui/SmartImage";

export const metadata = { title: "Inventaire — Catch Marchand" };

export default async function MerchantInventory() {
  const { merchant, perms, db } = await merchantContext();
  const canAdjust = perms.includes("inventory.manage");
  const threshold = parseInt(db.settings.lowStockThreshold || "5");
  const products = db.products.filter((p) => p.merchantId === merchant.id);
  const productIds = new Set(products.map((p) => p.id));
  const movements = db.inventoryMovements.filter((m) => productIds.has(m.productId)).slice(0, 60);
  const usersById = new Map(db.users.map((u) => [u.id, u.name]));
  const lookup = (m: (typeof movements)[number]) => {
    const p = products.find((x) => x.id === m.productId);
    const v = p?.variants.find((x) => x.id === m.variantId);
    return { name: p?.name || "Produit supprimé", variant: v ? v.name + " · " + v.sku : "variante supprimée" };
  };

  return (
    <MerchantShell title="Inventaire" sub={"Stock en temps réel et journal complet des mouvements (acteur, date, quantité, motif). Seuil d'alerte : " + threshold + " — le stock ne peut jamais devenir négatif."} perms={perms}>
      {!canAdjust && <div className="mb-4"><Denied perm="inventory.manage" /></div>}
      <section className="overflow-hidden rounded-3xl bg-white border border-line shadow-card">
        <h2 className="flex items-center gap-2 border-b border-line px-4 py-3 font-bold"><Boxes size={18} className="text-pine" aria-hidden /> Niveaux de stock par variante</h2>
        {products.length === 0 ? <p className="p-4 text-sm text-stone-400">Aucun produit. Créez-en un depuis la page Produits.</p> : (
          <ul className="divide-y divide-line">
            {products.flatMap((p) => p.variants.map((v) => (
              <li key={v.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-xl border border-line bg-cream">
                  {p.images[0] ? <SmartImage src={p.images[0]} alt="" sizes="44px" /> : <span className="flex h-full items-center justify-center">📦</span>}
                </div>
                <div className="min-w-[160px] flex-1">
                  <p className="font-bold leading-tight">{p.name}</p>
                  <p className="text-xs text-stone-400">{v.name} · SKU <span className="font-mono">{v.sku}</span>{p.status !== "active" ? " · " + p.status : ""}</p>
                </div>
                <span className={"rounded-full px-2.5 py-1 text-sm font-black " + (v.stock === 0 ? "bg-red-100 text-red-700" : v.stock <= threshold ? "bg-amber-100 text-amber-800" : "bg-pine/10 text-pine")}>{v.stock} en stock{v.stock <= threshold ? " — faible" : ""}</span>
                {canAdjust && <StockAdjustForm productId={p.id} variantId={v.id} currentStock={v.stock} />}
              </li>
            )))}
          </ul>
        )}
      </section>

      <section className="mt-5 overflow-hidden rounded-3xl bg-white border border-line shadow-card">
        <h2 className="flex items-center gap-2 border-b border-line px-4 py-3 font-bold"><History size={18} className="text-pine" aria-hidden /> Journal des mouvements <span className="text-xs font-normal text-stone-400">(60 derniers — horodatés Africa/Casablanca)</span></h2>
        {movements.length === 0 ? <p className="p-4 text-sm text-stone-400">Aucun mouvement enregistré. Créations de produits, ventes, retours et ajustements apparaîtront ici.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-sm">
              <thead><tr className="border-b border-line text-left text-xs uppercase tracking-wide text-stone-400">
                <th className="px-4 py-2.5">Date</th><th className="px-4 py-2.5">Produit / variante</th><th className="px-4 py-2.5">Acteur</th><th className="px-4 py-2.5">Variation</th><th className="px-4 py-2.5">Stock</th><th className="px-4 py-2.5">Motif</th>
              </tr></thead>
              <tbody className="divide-y divide-line">
                {movements.map((m) => { const l = lookup(m); return (
                  <tr key={m.id} className="hover:bg-cream/50">
                    <td className="px-4 py-2.5 whitespace-nowrap text-xs text-stone-500">{fmtDT(m.createdAt)}</td>
                    <td className="px-4 py-2.5">{l.name} <span className="block text-xs text-stone-400">{l.variant}</span></td>
                    <td className="px-4 py-2.5">{usersById.get(m.byUserId) || "Client (caisse)"}</td>
                    <td className={"px-4 py-2.5 font-black " + (m.delta >= 0 ? "text-pine" : "text-red-600")}>{m.delta > 0 ? "+" : ""}{m.delta}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap text-stone-500">{m.before} → <b className="text-stone-800">{m.after}</b></td>
                    <td className="px-4 py-2.5">{m.reason}</td>
                  </tr> ); })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </MerchantShell>
  );
}
