import React from "react";
import Link from "next/link";
import { merchantContext, MerchantShell, fmtDT } from "../_shared";
import { madShort } from "@/lib/logic";

export const metadata = { title: "Commandes — Catch Marchand" };
export const STATUS_FR: Record<string, string> = { placed: "Reçue", confirmed: "Confirmée", preparing: "En préparation", ready_for_pickup: "Prête / enlevée", dispatched: "Expédiée", in_transit: "En transit", delivered: "Livrée", rejected: "Refusée", cancelled: "Annulée", returned: "Retournée" };
const FILTERS = ["", "placed", "confirmed", "preparing", "ready_for_pickup", "dispatched", "in_transit", "delivered", "cancelled", "rejected"];

export default async function MerchantOrders({ searchParams }: { searchParams: { status?: string } }) {
  const { merchant, perms, db } = await merchantContext();
  const all = db.orders.filter((o) => o.merchantId === merchant.id);
  const status = searchParams.status || "";
  const orders = status ? all.filter((o) => o.status === status) : all;

  return (
    <MerchantShell title="Commandes" sub={all.length + " commande(s) au total — cliquez sur une commande pour la traiter et écrire au client."} perms={perms}>
      <div className="mb-4 flex flex-wrap gap-1.5">
        {FILTERS.map((f) => {
          const n = f ? all.filter((o) => o.status === f).length : all.length;
          return (
            <Link key={f || "all"} href={f ? "/merchant/orders?status=" + f : "/merchant/orders"} className={"rounded-full px-3 py-1.5 text-xs font-bold min-h-[36px] flex items-center " + (status === f ? "bg-pine text-white" : "bg-white border border-line text-stone-600")}>
              {f ? STATUS_FR[f] : "Toutes"} ({n})
            </Link>
          );
        })}
      </div>
      {orders.length === 0 ? <p className="rounded-3xl bg-white border border-line shadow-card p-8 text-center text-stone-400">Aucune commande dans ce filtre.</p> : (
        <div className="overflow-hidden rounded-3xl bg-white border border-line shadow-card">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-sm">
              <thead><tr className="border-b border-line text-left text-xs uppercase tracking-wide text-stone-400">
                <th className="px-4 py-3">Commande</th><th className="px-4 py-3">Client</th><th className="px-4 py-3">Articles</th><th className="px-4 py-3">Total</th><th className="px-4 py-3">Paiement</th><th className="px-4 py-3">Statut</th>
              </tr></thead>
              <tbody className="divide-y divide-line">
                {orders.map((o) => (
                  <tr key={o.id} className="hover:bg-cream/50">
                    <td className="px-4 py-3"><Link href={"/merchant/orders/" + o.id} className="font-mono font-bold text-pine hover:underline" dir="ltr">{o.code}</Link><span className="block text-xs text-stone-400">{fmtDT(o.createdAt)}</span></td>
                    <td className="px-4 py-3">{o.customerName}<span className="block text-xs text-stone-400">{o.city} — {o.district}</span></td>
                    <td className="px-4 py-3">{o.items.reduce((s, i) => s + i.qty, 0)} × {o.items.length} produit(s)</td>
                    <td className="px-4 py-3 font-bold whitespace-nowrap">{madShort(o.totalCents)}</td>
                    <td className="px-4 py-3"><span className="rounded-full bg-stone-100 px-2 py-0.5 text-xs font-bold">{o.paymentMethod === "cod" ? "COD · " + o.paymentStatus : o.paymentStatus}</span></td>
                    <td className="px-4 py-3"><span className={"rounded-full px-2 py-0.5 text-xs font-bold " + (["delivered"].includes(o.status) ? "bg-pine text-white" : ["cancelled", "rejected", "returned"].includes(o.status) ? "bg-red-100 text-red-700" : "bg-gold/25 text-yellow-800")}>{STATUS_FR[o.status] || o.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </MerchantShell>
  );
}
