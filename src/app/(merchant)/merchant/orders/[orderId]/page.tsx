import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, MessagesSquare, Phone } from "lucide-react";
import { merchantContext, MerchantShell, Denied, fmtDT } from "../../_shared";
import { madShort } from "@/lib/logic";
import OrderActions from "@/components/merchant/OrderActions";
import ReturnActions from "@/components/merchant/ReturnActions";
import { RotateCcw } from "lucide-react";
import MessageThread from "@/components/merchant/MessageThread";
import { STATUS_FR } from "../page";

export const metadata = { title: "Commande — Catch Marchand" };

export default async function MerchantOrderDetail({ params }: { params: { orderId: string } }) {
  const { merchant, perms, db } = await merchantContext();
  const order = db.orders.find((o) => o.id === params.orderId && o.merchantId === merchant.id);
  if (!order) notFound();
  const messages = db.messages.filter((m) => m.orderId === order!.id).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const delivery = order!.deliveryId ? db.deliveries.find((d) => d.id === order!.deliveryId) : undefined;
  const canOrders = perms.includes("orders.manage");
  const orderReturns = db.returns.filter((r) => r.orderId === order!.id);
  const RETURN_FR: Record<string, string> = { requested: "Demandé", approved: "Approuvé — en attente de réception", rejected: "Refusé", received: "Reçu et contrôlé", refunded: "Remboursé", cancelled: "Annulé par le client" };
  const REASON_FR: Record<string, string> = { damaged: "Endommagé", defective: "Défectueux", wrong_item: "Mauvais article", quality: "Qualité insuffisante", changed_mind: "Changement d'avis", other: "Autre" };
  const canTalk = perms.includes("communications.manage");

  return (
    <MerchantShell title={"Commande " + order!.code} sub={"Reçue le " + fmtDT(order!.createdAt) + " · statut : " + (STATUS_FR[order!.status] || order!.status)} perms={perms}>
      <Link href="/merchant/orders" className="mb-4 inline-flex items-center gap-1 text-sm font-bold text-pine"><ArrowLeft size={15} aria-hidden /> Toutes les commandes</Link>
      {!canOrders && <div className="mb-4"><Denied perm="orders.manage" /></div>}
      <div className="grid gap-5 lg:grid-cols-5">
        <div className="space-y-5 lg:col-span-3">
          <section className="rounded-3xl bg-white border border-line shadow-card p-4 sm:p-5">
            <h2 className="font-bold">Articles</h2>
            <ul className="mt-2 divide-y divide-line text-sm">
              {order!.items.map((i, idx) => (
                <li key={idx} className="flex items-center justify-between gap-2 py-2">
                  <span>{i.name} <span className="text-xs text-stone-400">{i.variantName ? "— " + i.variantName + " " : ""}· SKU <span className="font-mono">{i.sku}</span> × {i.qty}</span></span>
                  <b>{madShort(i.unitPriceCents * i.qty)}</b>
                </li>
              ))}
            </ul>
            <dl className="mt-3 space-y-1 border-t border-line pt-3 text-sm">
              <div className="flex justify-between"><dt className="text-stone-500">Sous-total</dt><dd>{madShort(order!.subtotalCents)}</dd></div>
              <div className="flex justify-between"><dt className="text-stone-500">Livraison</dt><dd>{madShort(order!.deliveryFeeCents)}</dd></div>
              <div className="flex justify-between font-black text-base"><dt>Total ({order!.paymentMethod === "cod" ? "à payer à la livraison" : "en ligne"})</dt><dd>{madShort(order!.totalCents)}</dd></div>
              <div className="flex justify-between text-xs text-stone-400"><dt>Commission Catch (12 % démo configurable)</dt><dd>{madShort(order!.commissionCents)} · votre net {madShort(order!.merchantPayoutCents)}</dd></div>
            </dl>
            {order!.notes && <p className="mt-2 rounded-xl bg-cream px-3 py-2 text-sm">Note du client : {order!.notes}</p>}
          </section>

          {orderReturns.length > 0 && (
            <section className="rounded-3xl bg-white border border-line shadow-card p-4 sm:p-5">
              <h2 className="flex items-center gap-2 font-bold"><RotateCcw size={17} className="text-pine" aria-hidden /> Retours ({orderReturns.length})</h2>
              <ul className="mt-3 space-y-3">
                {orderReturns.map((r) => (
                  <li key={r.id} className="rounded-2xl border border-line bg-cream/50 p-3 text-sm">
                    <p className="flex flex-wrap items-center gap-2"><b className="font-mono" dir="ltr">{r.code}</b>
                      <span className={"rounded-full px-2 py-0.5 text-xs font-bold " + (r.status === "refunded" ? "bg-pine text-white" : r.status === "rejected" ? "bg-red-100 text-red-700" : "bg-gold/25 text-yellow-800")}>{RETURN_FR[r.status] || r.status}</span>
                      <span className="text-stone-500">{REASON_FR[r.reason] || r.reason} · {fmtDT(r.createdAt)}</span></p>
                    <p className="mt-1">{r.items.map((i) => i.qty + "× " + i.name + (i.variantName ? " (" + i.variantName + ")" : "")).join(", ")}</p>
                    {r.details && <p className="text-stone-500">Client : {r.details}</p>}
                    {r.merchantNote && <p className="text-stone-500">Votre note : {r.merchantNote}</p>}
                    {r.status === "refunded" && <p className="font-bold text-pine">Remboursement : {madShort(r.refundCents || 0)}</p>}
                    {canOrders && ["requested", "approved", "received"].includes(r.status) && <div className="mt-2"><ReturnActions returnId={r.id} status={r.status} /></div>}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {canOrders && (
            <section className="rounded-3xl bg-white border border-line shadow-card p-4 sm:p-5">
              <h2 className="mb-3 font-bold">Traitement de la commande</h2>
              <OrderActions order={order} deliveryMethods={merchant.deliveryMethods} couriers={db.couriers.filter((c) => c.active)} />
            </section>
          )}

          <section className="rounded-3xl bg-white border border-line shadow-card p-4 sm:p-5">
            <h2 className="font-bold">Historique</h2>
            <ol className="mt-2 space-y-1.5 text-sm">
              {order!.history.map((h, i) => (
                <li key={i} className="flex flex-wrap gap-x-2"><span className="font-bold">{STATUS_FR[h.status] || h.status}</span><span className="text-stone-400">{fmtDT(h.at)} · {h.by}</span>{h.note && <span className="text-stone-500">— {h.note}</span>}</li>
              ))}
            </ol>
            {delivery && <p className="mt-3 text-sm text-stone-500">Livraison : <b>{delivery.status}</b> · {delivery.provider}{delivery.courierName ? " · livreur " + delivery.courierName : " · aucun livreur assigné"} · départ {delivery.pickupAddress} → {delivery.destination}</p>}
          </section>
        </div>

        <div className="space-y-5 lg:col-span-2">
          <section className="rounded-3xl bg-white border border-line shadow-card p-4 sm:p-5 text-sm">
            <h2 className="font-bold">Client</h2>
            <p className="mt-1.5 font-bold">{order!.customerName}</p>
            <p className="flex items-center gap-1.5 text-stone-600" dir="ltr"><Phone size={14} aria-hidden /> {order!.phone}</p>
            <p className="mt-1 text-stone-500">{order!.address}, {order!.district}, {order!.city}</p>
            <p className="mt-2 text-xs text-stone-400">Remise : {order!.fulfilment} · Paiement : {order!.paymentMethod} ({order!.paymentStatus}){order!.qrAttributed ? " · attribuée via QR" : ""}</p>
            <p className="mt-2 text-xs text-stone-400">N&rsquo;utilisez ces coordonnées que pour cette commande (protection des données personnelles).</p>
          </section>
          <section className="rounded-3xl bg-white border border-line shadow-card p-4 sm:p-5">
            <h2 className="flex items-center gap-2 font-bold"><MessagesSquare size={17} className="text-pine" aria-hidden /> Messages avec le client</h2>
            <div className="mt-3"><MessageThread orderId={order!.id} initialMessages={messages} viewer="merchant" canSend={canTalk} /></div>
          </section>
        </div>
      </div>
    </MerchantShell>
  );
}
