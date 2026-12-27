import React from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Bike, MapPin, Phone, Package, Store } from "lucide-react";
import { currentUser } from "@/lib/auth";
import { loadDB } from "@/lib/db";
import { canDeliveryTransition, madShort, type DeliveryOp } from "@/lib/logic";
import CourierActions from "@/components/courier/CourierActions";

export const metadata = { title: "Mes livraisons — Livreur Catch" };
export const dynamic = "force-dynamic";

const DFR: Record<string, string> = { requested: "Demandée", awaiting_courier: "En attente d'assignation", awaiting_merchant: "Chez la boutique", courier_assigned: "Assignée à vous", picked_up: "Colis enlevé", in_transit: "En route", delivered: "Livrée", failed: "Échec", returned: "Retournée", cancelled: "Annulée" };
const OPS: DeliveryOp[] = ["picked_up", "in_transit", "deliver", "fail", "retry", "return"];
const TERMINAL = ["delivered", "returned", "cancelled"];

export default async function CourierPage() {
  const user = await currentUser();
  if (!user) redirect("/login?next=/courier");
  const db = loadDB();
  const fresh = db.users.find((x) => x.id === user.id) || user;
  if (fresh.role !== "courier") {
    return (
      <div className="mx-auto max-w-2xl px-4 py-10">
        <div className="rounded-3xl bg-white border border-line shadow-card p-6 text-center">
          <Bike className="mx-auto text-stone-300" size={40} />
          <h1 className="font-display text-2xl font-black mt-3">Espace livreur</h1>
          <p className="text-sm text-stone-500 mt-2">Cet espace est réservé aux comptes livreurs Catch. Si vous livrez pour Catch, demandez à l&rsquo;administration la création de votre compte livreur lié à votre profil.</p>
          <Link href="/orders" className="inline-block mt-4 rounded-full bg-pine text-white px-5 py-2.5 font-bold text-sm">Voir mes commandes</Link>
        </div>
      </div>
    );
  }
  const mine = db.deliveries.filter((d) => d.courierUserId === fresh.id);
  const active = mine.filter((d) => !TERMINAL.includes(d.status));
  const done = mine.filter((d) => TERMINAL.includes(d.status)).slice(0, 20);

  const card = (d: (typeof mine)[number]) => {
    const o = db.orders.find((x) => x.id === d.orderId);
    const m = o ? db.merchants.find((x) => x.id === o.merchantId) : undefined;
    const cust = o?.customerUserId ? db.users.find((x) => x.id === o.customerUserId) : undefined;
    const allowed = OPS.filter((op) => canDeliveryTransition(d.status, op, d.provider));
    return (
      <article key={d.id} className="rounded-3xl bg-white border border-line shadow-card p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-mono font-black" dir="ltr">{o?.code || "—"}</p>
          <span className="rounded-full bg-sand px-2.5 py-0.5 text-[11px] font-bold">{DFR[d.status] || d.status}</span>
        </div>
        <div className="text-sm space-y-1 text-stone-600">
          <p className="flex items-center gap-1.5"><Store size={14} className="text-stone-400" /> <b>{m?.name}</b> — enlèvement : {d.pickupAddress || m?.address || "—"}</p>
          <p className="flex items-center gap-1.5"><MapPin size={14} className="text-stone-400" /> Client : <b>{o?.customerName || cust?.name || "—"}</b> · {d.destination || (o ? o.address + ", " + o.district + ", " + o.city : "—")}</p>
          {o?.phone && <p className="flex items-center gap-1.5"><Phone size={14} className="text-stone-400" /> <span dir="ltr">{o.phone}</span></p>}
          {o && (
            <p className="flex items-center gap-1.5"><Package size={14} className="text-stone-400" /> {o.items.map((i) => `${i.name} × ${i.qty}`).join(", ")}</p>
          )}
          {o && o.paymentMethod === "cod" && !TERMINAL.includes(d.status) && (
            <p className="rounded-xl bg-gold/15 border border-gold/40 px-3 py-2 font-bold text-yellow-900">COD à encaisser à la livraison : {madShort(o.totalCents)}{d.feeCents ? ` · frais de livraison inclus (${madShort(d.feeCents)})` : ""}</p>
          )}
          {d.failureReason && <p className="text-red-600 font-semibold">Dernier échec : {d.failureReason}</p>}
          <p className="text-[11px] text-stone-400">Tentatives : {d.attempts || 1} · Mode : {d.provider === "merchant_fleet" ? "Livraison boutique" : d.provider === "third_party" ? "Société de livraison" : "Livreur indépendant"}</p>
        </div>
        {!TERMINAL.includes(d.status) && <CourierActions deliveryId={d.id} allowed={allowed} codCents={o && o.paymentMethod === "cod" ? o.totalCents : null} />}
      </article>
    );
  };

  return (
    <div className="mx-auto max-w-3xl px-3 sm:px-6 py-6">
      <h1 className="font-display text-3xl font-black flex items-center gap-2"><Bike className="text-pine" /> Mes livraisons</h1>
      <p className="text-sm text-stone-500 mt-1">Bonjour {fresh.name} — seules les livraisons qui vous sont assignées apparaissent ici. Le statut est vérifié côté serveur à chaque action.</p>
      <h2 className="font-bold mt-6 mb-2">À traiter ({active.length})</h2>
      {active.length === 0 ? <p className="rounded-3xl bg-white border border-line p-5 text-sm text-stone-500">Aucune livraison en cours. Quand l&rsquo;administration vous assigne une commande, elle apparaîtra ici.</p> : <div className="space-y-3">{active.map(card)}</div>}
      {done.length > 0 && (<>
        <h2 className="font-bold mt-8 mb-2">Terminées</h2>
        <div className="space-y-3">{done.map(card)}</div>
      </>)}
    </div>
  );
}
