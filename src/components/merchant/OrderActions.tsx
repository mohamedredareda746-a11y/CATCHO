"use client";
import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { inputCls } from "@/lib/logic";

const FULFIL_LABEL: Record<string, string> = { pickup: "Retrait boutique", merchant_delivery: "Livraison par la boutique", courier: "Livreur Catch (manuel)", third_party: "Prestataire tiers" };

/** Merchant order workflow: status transitions (OTP-gated delivery), fulfilment, courier assignment. */
export default function OrderActions({ order, deliveryMethods, couriers }: { order: any; deliveryMethods: string[]; couriers: any[] }) {
  const { api } = useApp();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [otp, setOtp] = useState("");
  const [reason, setReason] = useState("");
  const [fulfilment, setFulfilment] = useState(order.fulfilment);
  const [courierId, setCourierId] = useState("");

  const act = async (op: string, extra: any = {}) => {
    setBusy(true); setError("");
    try { await api("merchant:orderTransition", { orderId: order.id, op, reason: reason || undefined, ...extra }); router.refresh(); }
    catch (e: any) { setError(e.message); }
    setBusy(false);
  };
  const setFul = async (f: string) => {
    setBusy(true); setError(""); setFulfilment(f);
    try { await api("merchant:setFulfilment", { orderId: order.id, fulfilment: f }); router.refresh(); }
    catch (e: any) { setError(e.message); }
    setBusy(false);
  };
  const assign = async () => {
    if (!courierId || !order.deliveryId) return;
    setBusy(true); setError("");
    try { await api("merchant:assignCourier", { deliveryId: order.deliveryId, courierId }); router.refresh(); }
    catch (e: any) { setError(e.message); }
    setBusy(false);
  };

  const s = order.status;
  const needsOtp = ["courier", "third_party", "merchant_delivery"].includes(order.fulfilment) && ["dispatched", "in_transit", "ready_for_pickup"].includes(s);
  const isPickup = order.fulfilment === "pickup";
  const [pickupCode, setPickupCode] = useState("");
  const btn = "rounded-full px-4 py-2.5 text-sm font-bold disabled:opacity-40 min-h-[44px]";
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {s === "placed" && <button disabled={busy} onClick={() => act("confirm")} className={btn + " bg-pine text-white"}>Confirmer la commande</button>}
        {s === "confirmed" && <button disabled={busy} onClick={() => act("prepare")} className={btn + " bg-pine text-white"}>Marquer « en préparation »</button>}
        {s === "preparing" && <button disabled={busy} onClick={() => act("ready")} className={btn + " bg-pine text-white"}>Prête pour retrait / enlèvement</button>}
        {["confirmed", "preparing", "ready_for_pickup"].includes(s) && <button disabled={busy} onClick={() => act("dispatch")} className={btn + " bg-gold text-pine"}>Expédier / remettre au livreur</button>}
        {s === "dispatched" && <button disabled={busy} onClick={() => act("transit")} className={btn + " bg-pine text-white"}>En transit</button>}
        {!isPickup && !["delivered", "cancelled", "rejected", "returned"].includes(s) && (
          <button disabled={busy || (needsOtp && !otp.trim())} onClick={() => act("deliver", needsOtp ? { otp: otp.trim() } : {})} className={btn + " bg-pine text-white"}>
            Marquer livrée
          </button>
        )}
      </div>
      {isPickup && s === "ready_for_pickup" && (
        <div className="flex flex-wrap items-end gap-2 rounded-2xl bg-pine/10 border border-pine/30 p-3">
          <KeyRound className="text-pine" size={18} aria-hidden />
          <div><label className="block text-xs font-bold text-pine mb-1" htmlFor="oa-pickup">Code de retrait du client (6 chiffres)</label>
            <input id="oa-pickup" inputMode="numeric" value={pickupCode} onChange={(e) => setPickupCode(e.target.value)} className={inputCls + " max-w-[180px] font-mono tracking-[0.3em]"} placeholder="••••••" /></div>
          <button disabled={busy || pickupCode.trim().length < 4} onClick={() => act("pickupConfirm", { code: pickupCode.trim() })} className={btn + " bg-pine text-white"}>Confirmer le retrait {order.paymentMethod === "cod" ? "(COD encaissé)" : ""}</button>
          <p className="text-xs text-stone-600 w-full">Le client voit ce code dans « Mes commandes ». Ne le confirmez qu&rsquo;après remise effective du colis (et encaissement COD si applicable).</p>
        </div>
      )}
      {needsOtp && (
        <div className="flex flex-wrap items-end gap-2 rounded-2xl bg-amber-50 border border-amber-200 p-3">
          <KeyRound className="text-amber-700" size={18} aria-hidden />
          <div><label className="block text-xs font-bold text-amber-800 mb-1" htmlFor="oa-otp">Code de livraison (demandez-le au client)</label>
            <input id="oa-otp" inputMode="numeric" value={otp} onChange={(e) => setOtp(e.target.value)} className={inputCls + " max-w-[160px] font-mono tracking-widest"} placeholder="••••••" /></div>
          <p className="text-xs text-amber-800">Jamais par téléphone à l&rsquo;avance : saisissez le code communiqué par le client à la remise.</p>
        </div>
      )}
      {!["delivered", "cancelled", "rejected", "returned"].includes(s) && (
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-[200px] flex-1"><label className="block text-xs font-bold text-stone-500 mb-1" htmlFor="oa-reason">Motif (refus / annulation)</label>
            <input id="oa-reason" value={reason} onChange={(e) => setReason(e.target.value)} className={inputCls} placeholder="Ex. article épuisé" /></div>
          {["placed", "confirmed"].includes(s) && <button disabled={busy} onClick={() => act("reject")} className={btn + " border border-red-300 text-red-700 bg-white"}>Refuser</button>}
          {["placed", "confirmed", "preparing"].includes(s) && <button disabled={busy} onClick={() => act("cancel")} className={btn + " border border-red-300 text-red-700 bg-white"}>Annuler</button>}
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="block text-xs font-bold text-stone-500 mb-1" htmlFor="oa-ful">Mode de remise</label>
          <select id="oa-ful" value={fulfilment} disabled={busy || ["delivered", "cancelled", "rejected"].includes(s)} onChange={(e) => void setFul(e.target.value)} className={inputCls}>
            {deliveryMethods.map((f) => <option key={f} value={f}>{FULFIL_LABEL[f] || f}</option>)}
          </select>
        </div>
        {order.deliveryId && (
          <div>
            <label className="block text-xs font-bold text-stone-500 mb-1" htmlFor="oa-courier">Assigner un livreur</label>
            <div className="flex gap-2">
              <select id="oa-courier" value={courierId} onChange={(e) => setCourierId(e.target.value)} className={inputCls}>
                <option value="">Choisir…</option>
                {couriers.map((c: any) => <option key={c.id} value={c.id}>{c.name} — {c.vehicle} · {c.serviceArea}</option>)}
              </select>
              <button disabled={busy || !courierId} onClick={() => void assign()} className="rounded-full bg-pine px-4 py-2 text-sm font-bold text-white disabled:opacity-40">Assigner</button>
            </div>
          </div>
        )}
      </div>
      {error && <p className="font-bold text-sm text-red-600">{error}</p>}
    </div>
  );
}
