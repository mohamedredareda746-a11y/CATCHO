"use client";
import React, { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Archive, ArchiveRestore, Pencil, RefreshCw, Printer, Send } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { inputCls } from "@/lib/logic";

/** Archive / restore toggle + edit link for a product row. */
export function ProductRowActions({ productId, status }: { productId: string; status: string }) {
  const { api } = useApp();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const toggle = async () => {
    setBusy(true);
    try { await api("merchant:productArchive", { productId, archived: status !== "archived" }); router.refresh(); }
    catch { /* surfaced by refresh absence */ }
    setBusy(false);
  };
  return (
    <span className="flex items-center gap-1.5">
      <Link href={"/merchant/products/" + productId + "/edit"} className="flex items-center gap-1 rounded-full border border-line px-3 py-1.5 text-xs font-bold text-pine hover:border-pine"><Pencil size={13} aria-hidden /> Modifier</Link>
      <button disabled={busy} onClick={() => void toggle()} className="flex items-center gap-1 rounded-full border border-line px-3 py-1.5 text-xs font-bold text-stone-600 hover:border-red-300 hover:text-red-700 disabled:opacity-40">
        {status === "archived" ? <ArchiveRestore size={13} aria-hidden /> : <Archive size={13} aria-hidden />}{status === "archived" ? "Restaurer" : "Archiver"}
      </button>
    </span>
  );
}

/** Inline answer form for a customer question on the dashboard. */
export function QuestionAnswer({ questionId }: { questionId: string }) {
  const { api } = useApp();
  const router = useRouter();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setError("");
    try { await api("merchant:answerQuestion", { questionId, answer: text.trim() }); router.refresh(); }
    catch (err: any) { setError(err.message); setBusy(false); }
  };
  return (
    <form onSubmit={submit} className="mt-2 flex gap-2">
      <input value={text} onChange={(e) => setText(e.target.value)} required maxLength={1000} aria-label="Votre réponse" placeholder="Répondre au client…" className={inputCls + " flex-1"} />
      <button disabled={busy || !text.trim()} className="flex items-center gap-1 rounded-full bg-pine px-4 py-2 text-sm font-bold text-white disabled:opacity-40"><Send size={14} aria-hidden /> Répondre</button>
      {error && <p className="w-full text-xs font-bold text-red-600">{error}</p>}
    </form>
  );
}

/** QR regeneration (old code stops working) + print. */
export function QrActions() {
  const { api } = useApp();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const regen = async () => {
    if (!window.confirm("Régénérer le code QR ? L'ancien code imprimé cessera de fonctionner.")) return;
    setBusy(true); setError("");
    try { await api("merchant:qrRegenerate", {}); router.refresh(); }
    catch (e: any) { setError(e.message); }
    setBusy(false);
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button onClick={() => window.print()} className="flex items-center gap-1.5 rounded-full border border-pine px-4 py-2.5 text-sm font-bold text-pine"><Printer size={16} aria-hidden /> Imprimer</button>
      <button disabled={busy} onClick={() => void regen()} className="flex items-center gap-1.5 rounded-full border border-line px-4 py-2.5 text-sm font-bold text-stone-600 disabled:opacity-40"><RefreshCw size={15} aria-hidden /> Régénérer le code</button>
      {error && <p className="text-sm font-bold text-red-600">{error}</p>}
    </div>
  );
}
