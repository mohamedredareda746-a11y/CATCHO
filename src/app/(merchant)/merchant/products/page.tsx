import React from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { merchantContext, MerchantShell, Denied } from "../_shared";
import { madShort, productStock, applyRealSignals } from "@/lib/logic";
import { ProductRowActions } from "@/components/merchant/SmallActions";
import { SmartImage } from "@/components/ui/SmartImage";

export const metadata = { title: "Mes produits — Catch Marchand" };
const STATUS_FR: Record<string, string> = { active: "Actif", archived: "Archivé", pending: "En modération", rejected: "Refusé" };

export default async function MerchantProducts() {
  const { merchant, perms, db } = await merchantContext();
  const canManage = perms.includes("products.manage");
  // AUD-02: the "Ventes" column shows real units sold (non-cancelled orders), never a seeded counter.
  const products = applyRealSignals(db.products.filter((p) => p.merchantId === merchant.id), db);
  const threshold = parseInt(db.settings.lowStockThreshold || "5");
  const catName = (id: string) => db.categories.find((c) => c.id === id)?.name.fr || id;

  return (
    <MerchantShell title="Produits" sub={products.length + " produit(s) dans votre boutique" + (merchant.verificationStatus !== "verified" ? " — publication après vérification par Catch." : ".")} perms={perms}>
      {!canManage && <div className="mb-4"><Denied perm="products.manage" /></div>}
      {canManage && (
        <div className="mb-4"><Link href="/merchant/products/new" className="inline-flex items-center gap-1.5 rounded-full bg-pine px-5 py-2.5 font-bold text-white shadow-card"><Plus size={17} aria-hidden /> Nouveau produit</Link></div>
      )}
      {products.length === 0 ? (
        <div className="rounded-3xl bg-white border border-line shadow-card p-8 text-center">
          <p className="font-bold">Aucun produit pour l&rsquo;instant.</p>
          <p className="mt-1 text-sm text-stone-500">Créez votre premier produit avec variantes, SKU, prix et stock — chaque entrée de stock sera journalisée.</p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-3xl bg-white border border-line shadow-card">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead><tr className="border-b border-line text-left text-xs uppercase tracking-wide text-stone-400">
                <th className="px-4 py-3">Produit</th><th className="px-4 py-3">Prix</th><th className="px-4 py-3">Stock</th><th className="px-4 py-3">Ventes</th><th className="px-4 py-3">Statut</th><th className="px-4 py-3 text-right">Actions</th>
              </tr></thead>
              <tbody className="divide-y divide-line">
                {products.map((p) => {
                  const stock = productStock(p);
                  const low = p.status === "active" && p.variants.some((v) => v.stock <= threshold);
                  return (
                    <tr key={p.id} className="hover:bg-cream/50">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-xl bg-cream border border-line">
                            {p.images[0] ? <SmartImage src={p.images[0]} alt="" sizes="44px" /> : <span className="flex h-full items-center justify-center text-lg">📦</span>}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate font-bold">{p.name}</p>
                            <p className="text-xs text-stone-400">{catName(p.categoryId)} · {p.variants.length} variante(s) · SKU <span className="font-mono">{p.variants[0]?.sku || p.sku}</span></p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 font-bold whitespace-nowrap">{madShort(p.priceCents)}{p.compareAtCents ? <span className="block text-xs font-normal text-stone-400 line-through">{madShort(p.compareAtCents)}</span> : null}</td>
                      <td className="px-4 py-3">
                        <span className={"font-black " + (stock === 0 ? "text-red-600" : low ? "text-amber-700" : "text-pine")}>{stock}</span>
                        {low && <span className="ml-1.5 rounded-full bg-red-100 px-1.5 py-0.5 text-[10px] font-bold text-red-700">FAIBLE</span>}
                      </td>
                      <td className="px-4 py-3">{p.salesCount}</td>
                      <td className="px-4 py-3"><span className={"rounded-full px-2 py-0.5 text-xs font-bold " + (p.status === "active" ? "bg-pine/10 text-pine" : "bg-stone-100 text-stone-500")}>{STATUS_FR[p.status] || p.status}</span></td>
                      <td className="px-4 py-3"><div className="flex justify-end">{canManage ? <ProductRowActions productId={p.id} status={p.status} /> : <span className="text-stone-300">—</span>}</div></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </MerchantShell>
  );
}
