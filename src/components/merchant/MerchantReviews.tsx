"use client";
import React, { useEffect, useState } from "react";
import { BadgeCheck, Reply, Star } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { inputCls } from "@/lib/logic";

/** Merchant reviews area: read all reviews of own products, respond publicly.
 *  Responses are append-only edits by the merchant (original review untouched);
 *  moderation (hide/remove) remains admin-only. */
export default function MerchantReviews() {
  const { api, toast, t } = useApp();
  const [reviews, setReviews] = useState<any[] | null>(null);
  const [filter, setFilter] = useState("all");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");

  const load = async () => {
    try { const d = await api("merchant:reviewsList", {}, "GET"); setReviews(d.reviews || []); }
    catch (e: any) { setError(e.message); setReviews([]); }
  };
  useEffect(() => { void load(); }, []); // eslint-disable-line

  const respond = async (r: any) => {
    const text = (drafts[r.id] || "").trim();
    if (!text) return;
    setBusyId(r.id);
    try {
      await api("merchant:reviewRespond", { reviewId: r.id, body: text });
      toast("✓ Réponse publiée.", "ok");
      await load();
    } catch (e: any) { toast(e.message, "err"); }
    setBusyId("");
  };

  if (reviews === null) return <p className="text-sm text-stone-500">Chargement…</p>;
  const visible = reviews.filter((r) => filter === "all" || (r.status || "visible") === filter);
  const visCount = reviews.filter((r) => (r.status || "visible") === "visible").length;
  const visAvg = visCount ? reviews.filter((r) => (r.status || "visible") === "visible").reduce((a, r) => a + r.rating, 0) / visCount : 0;
  return (
    <div>
      {error && <p className="mb-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm font-semibold px-3 py-2" role="alert">{error}</p>}
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <span className="rounded-2xl bg-white border border-line shadow-card px-4 py-2 font-black text-pine inline-flex items-center gap-1.5"><Star size={16} className="text-gold fill-gold" /> {visAvg ? visAvg.toFixed(1) : "—"} <span className="text-xs text-stone-400 font-bold">({visCount} {t.reviewsTitle})</span></span>
        <div className="flex gap-1.5" role="group" aria-label="Filtre">
          {[["all", "Tous"], ["visible", "Visibles"], ["hidden", "Masqués"], ["removed", "Retirés"]].map(([v, l]) => (
            <button key={v} aria-pressed={filter === v} onClick={() => setFilter(v)} className={"chip transition " + (filter === v ? "bg-ink text-white" : "bg-white border border-line text-stone-600 hover:border-pine/50")}>{l}</button>
          ))}
        </div>
      </div>
      <div className="space-y-3">
        {visible.map((r) => (
          <article key={r.id} className="rounded-3xl bg-white border border-line shadow-card p-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-gold" aria-label={r.rating + "/5"}>{"★".repeat(r.rating)}{"☆".repeat(5 - r.rating)}</span>
              {r.verifiedPurchase && <span className="chip bg-pine/10 text-pine border border-pine/20"><BadgeCheck size={12} /> {t.verifiedPurchase}</span>}
              {r.variantName && <span className="chip bg-sand text-stone-600">{r.variantName}</span>}
              <span className={"chip " + ((r.status || "visible") === "visible" ? "bg-pine/10 text-pine" : (r.status === "hidden" ? "bg-yellow-100 text-yellow-900" : "bg-red-100 text-red-700"))}>{r.status || "visible"}</span>
              <span className="text-[11px] text-stone-400 ms-auto">{r.name} · {new Date(r.createdAt).toLocaleDateString()}</span>
            </div>
            <p className="text-sm mt-1.5">{r.comment || "—"}</p>
            {!!r.images?.length && (
              <div className="mt-2 flex gap-1.5">
                {r.images.map((src: string, i: number) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={i} src={src} alt={"Photo client " + (i + 1)} loading="lazy" className="h-16 w-16 rounded-lg object-cover border border-line" />
                ))}
              </div>
            )}
            {r.merchantResponse ? (
              <div className="mt-2 rounded-xl bg-sand/70 border border-line p-3 text-sm">
                <b className="text-xs text-pine inline-flex items-center gap-1"><Reply size={12} /> {t.merchantResponse} — {r.merchantResponse.byName} · {new Date(r.merchantResponse.at).toLocaleDateString()}</b>
                <p className="mt-0.5">{r.merchantResponse.body}</p>
              </div>
            ) : (r.status || "visible") === "visible" && (
              <div className="mt-2 flex gap-2">
                <input value={drafts[r.id] || ""} onChange={(e) => setDrafts({ ...drafts, [r.id]: e.target.value })} maxLength={1000}
                  placeholder="Répondre publiquement (ex. merci, nous avons pris en compte…)" className={inputCls + " flex-1"} aria-label="Votre réponse" />
                <button disabled={!drafts[r.id]?.trim() || busyId === r.id} onClick={() => void respond(r)} className="btn-primary btn-sm disabled:opacity-40 shrink-0">{busyId === r.id ? "…" : "Répondre"}</button>
              </div>
            )}
            {(r.status || "visible") !== "visible" && <p className="text-[11px] text-stone-400 mt-1">Avis {r.status} par la modération Catch — les réponses sont suspendues.</p>}
          </article>
        ))}
        {visible.length === 0 && <p className="rounded-3xl bg-white border border-line p-6 text-center text-sm text-stone-500">Aucun avis pour le moment. Les avis vérifiés apparaissent après livraison des commandes.</p>}
      </div>
    </div>
  );
}
