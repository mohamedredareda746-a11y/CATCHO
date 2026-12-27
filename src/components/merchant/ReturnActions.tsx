"use client";
import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, X, PackageCheck, Banknote } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { inputCls } from "@/lib/logic";

/** Merchant review workflow for a return: approve → receive/inspect → refund (or reject with reason). */
export default function ReturnActions({ returnId, status }: { returnId: string; status: string }) {
  const { api } = useApp();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");

  const act = async (op: string, confirmText?: string) => {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(true); setError("");
    try { await api("merchant:returnTransition", { returnId, op, note: note || undefined }); router.refresh(); }
    catch (e: any) { setError(e.message); }
    setBusy(false);
  };

  const btn = "flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold min-h-[40px] disabled:opacity-40";
  return (
    <span className="flex flex-wrap items-center gap-2">
      <input value={note} onChange={(e) => setNote(e.target.value)} aria-label="Note (motif de refus le cas échéant)" placeholder="Note / motif…" className={inputCls + " max-w-[220px]"} />
      {status === "requested" && <>
        <button disabled={busy} onClick={() => void act("approve")} className={btn + " bg-pine text-white"}><Check size={14} aria-hidden /> Approuver</button>
        <button disabled={busy || !note.trim()} onClick={() => void act("reject", "Refuser ce retour ? Le client en sera informé avec votre motif.")} className={btn + " border border-red-300 text-red-700 bg-white"}><X size={14} aria-hidden /> Refuser</button>
      </>}
      {status === "approved" && <button disabled={busy} onClick={() => void act("receive", "Confirmer la réception et le contrôle des articles ? Ils seront remis en stock (journal).")} className={btn + " bg-pine text-white"}><PackageCheck size={14} aria-hidden /> Reçu et contrôlé → restock</button>}
      {status === "received" && <button disabled={busy} onClick={() => void act("refund", "Confirmer que le remboursement a été émis au client ? Le règlement marchand sera ajusté en conséquence.")} className={btn + " bg-gold text-pine"}><Banknote size={14} aria-hidden /> Remboursement effectué</button>}
      {error && <span className="w-full text-xs font-bold text-red-600">{error}</span>}
    </span>
  );
}
