"use client";
import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useApp } from "@/components/AppProvider";

const REASONS = ["Réassort fournisseur", "Correction d'inventaire", "Produit endommagé / perdu", "Retour client vérifié", "Vol ou casse", "Ajustement manuel"];

/** Manual stock adjustment: mode (+/- delta or absolute set), mandatory reason, server-journalled. */
export default function StockAdjustForm({ productId, variantId, currentStock }: { productId: string; variantId: string; currentStock: number }) {
  const { api } = useApp();
  const router = useRouter();
  const [mode, setMode] = useState<"delta" | "set">("delta");
  const [sign, setSign] = useState<1 | -1>(1);
  const [qty, setQty] = useState("");
  const [reason, setReason] = useState(REASONS[1]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setError(""); setDone("");
    try {
      const body: any = { productId, variantId, reason };
      if (mode === "set") { body.mode = "set"; body.stock = qty; } else { body.mode = "delta"; body.delta = sign * Math.max(0, parseInt(qty || "0")); }
      const d = await api("merchant:adjustStock", body);
      const m = d.movement;
      setDone(m ? `Journalisé : ${m.delta > 0 ? "+" : ""}${m.delta} (${m.before} → ${m.after})` : "Stock mis à jour.");
      setQty("");
      router.refresh();
    } catch (err: any) { setError(err.message); }
    setBusy(false);
  };

  const seg = "px-2.5 py-1.5 text-xs font-bold rounded-full min-h-[36px]";
  return (
    <form onSubmit={submit} className="flex flex-wrap items-center gap-1.5">
      <div className="flex rounded-full border border-line bg-white p-0.5" role="tablist" aria-label="Mode d'ajustement">
        <button type="button" role="tab" aria-selected={mode === "delta"} onClick={() => setMode("delta")} className={seg + (mode === "delta" ? " bg-pine text-white" : " text-stone-500")}>+/-</button>
        <button type="button" role="tab" aria-selected={mode === "set"} onClick={() => setMode("set")} className={seg + (mode === "set" ? " bg-pine text-white" : " text-stone-500")}>Fixer à</button>
      </div>
      {mode === "delta" && (
        <div className="flex rounded-full border border-line bg-white p-0.5" aria-label="Sens">
          <button type="button" onClick={() => setSign(1)} className={seg + (sign === 1 ? " bg-pine text-white" : " text-stone-500")}>+</button>
          <button type="button" onClick={() => setSign(-1)} className={seg + (sign === -1 ? " bg-red-600 text-white" : " text-stone-500")}>−</button>
        </div>
      )}
      <input value={qty} onChange={(e) => setQty(e.target.value.replace(/[^0-9]/g, ""))} inputMode="numeric" required aria-label={mode === "set" ? "Nouveau stock" : "Quantité"}
        placeholder={mode === "set" ? String(currentStock) : "Qté"} className="w-16 rounded-full border border-line bg-white px-3 py-2 text-sm outline-none focus:border-pine" />
      <select value={reason} onChange={(e) => setReason(e.target.value)} aria-label="Motif" className="max-w-[170px] rounded-full border border-line bg-white px-3 py-2 text-xs font-semibold outline-none focus:border-pine">
        {REASONS.map((r) => <option key={r}>{r}</option>)}
      </select>
      <button type="submit" disabled={busy || !qty} className="rounded-full bg-pine px-3.5 py-2 text-xs font-bold text-white disabled:opacity-40">{busy ? "…" : "Appliquer"}</button>
      {error && <span className="w-full text-xs font-bold text-red-600">{error}</span>}
      {done && <span className="w-full text-xs font-bold text-pine">{done}</span>}
    </form>
  );
}
