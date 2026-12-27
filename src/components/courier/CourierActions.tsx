"use client";
import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, PackageCheck, Truck, AlertTriangle, RotateCcw, Undo2, HandMetal } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { inputCls } from "@/lib/logic";

const LABEL: Record<string, string> = {
  picked_up: "Colis en main (enlevé)",
  in_transit: "En route vers le client",
  deliver: "Livrer (code OTP du client)",
  fail: "Échec de livraison",
  retry: "Nouvelle tentative",
  return: "Retourner à la boutique",
};

/** Courier delivery actions — the server re-validates every transition
 *  (canDeliveryTransition) and the OTP; nothing here is trusted. */
export default function CourierActions({ deliveryId, allowed, codCents }: { deliveryId: string; allowed: string[]; codCents: number | null }) {
  const { api } = useApp();
  const router = useRouter();
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [otp, setOtp] = useState("");
  const [reason, setReason] = useState("");

  const act = async (op: string) => {
    setBusy(op); setError("");
    try {
      await api("delivery:act", { deliveryId, op, otp: op === "deliver" ? otp.trim() : undefined, reason: op === "fail" ? reason.trim() : undefined });
      router.refresh();
    } catch (e: any) { setError(e.message); }
    setBusy("");
  };
  const btn = "rounded-full px-4 py-2.5 text-sm font-bold disabled:opacity-40 min-h-[44px] inline-flex items-center gap-1.5";
  return (
    <div className="space-y-2">
      {error && <p className="text-sm font-bold text-red-600 bg-red-50 rounded-xl p-2">{error}</p>}
      <div className="flex flex-wrap gap-2">
        {allowed.includes("picked_up") && <button disabled={!!busy} onClick={() => void act("picked_up")} className={btn + " bg-gold text-pine"}><HandMetal size={15} />{LABEL.picked_up}</button>}
        {allowed.includes("in_transit") && <button disabled={!!busy} onClick={() => void act("in_transit")} className={btn + " bg-white border border-line"}><Truck size={15} />{LABEL.in_transit}</button>}
        {allowed.includes("retry") && <button disabled={!!busy} onClick={() => void act("retry")} className={btn + " bg-white border border-line"}><RotateCcw size={15} />{LABEL.retry}</button>}
        {allowed.includes("return") && <button disabled={!!busy} onClick={() => void act("return")} className={btn + " bg-white border border-red-300 text-red-700"}><Undo2 size={15} />{LABEL.return}</button>}
      </div>
      {allowed.includes("deliver") && (
        <div className="flex flex-wrap items-end gap-2 rounded-2xl bg-amber-50 border border-amber-200 p-3">
          <div>
            <label className="block text-xs font-bold text-amber-800 mb-1" htmlFor={`otp-${deliveryId}`}>Code OTP du client</label>
            <input id={`otp-${deliveryId}`} inputMode="numeric" value={otp} onChange={(e) => setOtp(e.target.value)} className={inputCls + " max-w-[160px] font-mono tracking-widest"} placeholder="••••••" />
          </div>
          <button disabled={!!busy || !otp.trim()} onClick={() => void act("deliver")} className={btn + " bg-pine text-white"}><PackageCheck size={15} />Livré{codCents ? ` — encaisser ${(codCents / 100).toFixed(2)} MAD` : ""}</button>
          <p className="text-[11px] text-amber-800 w-full">Demandez le code affiché sur l&rsquo;écran du client (« Mes commandes »). Ne le communiquez jamais vous-même.</p>
        </div>
      )}
      {allowed.includes("fail") && (
        <div className="flex flex-wrap items-end gap-2">
          <input value={reason} onChange={(e) => setReason(e.target.value)} className={inputCls + " flex-1 min-w-[180px]"} placeholder="Motif : client absent, refus, adresse introuvable…" />
          <button disabled={!!busy || reason.trim().length < 3} onClick={() => void act("fail")} className={btn + " border border-red-300 text-red-700 bg-white"}><AlertTriangle size={15} />{LABEL.fail}</button>
        </div>
      )}
    </div>
  );
}
