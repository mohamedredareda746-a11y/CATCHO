"use client";
const DELIVERY_FR: Record<string, string> = { requested: "Demande créée", awaiting_courier: "En attente d'un livreur", awaiting_merchant: "Préparation chez la boutique", courier_assigned: "Livreur assigné", picked_up: "Colis enlevé", in_transit: "En route", delivered: "Livrée", failed: "Échec de livraison", returned: "Retournée à la boutique", cancelled: "Annulée" };
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { PackageCheck, KeyRound, Star, RotateCcw, XCircle, Store as StoreIcon, Truck } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { Field, inputCls, Spinner } from "@/components/ui";
import { madShort } from "@/lib/logic";
import MessageThread from "@/components/merchant/MessageThread";

const FLOW = ["placed", "confirmed", "preparing", "ready_for_pickup", "dispatched", "in_transit", "delivered"];
const FLOW_LABEL: Record<string, string> = { placed: "Reçue", confirmed: "Confirmée", preparing: "En préparation", ready_for_pickup: "Prête / enlevée", dispatched: "Expédiée", in_transit: "En transit", delivered: "Livrée", rejected: "Refusée", cancelled: "Annulée", returned: "Retournée" };
const RETURN_FR: Record<string, string> = { requested: "Retour demandé", approved: "Approuvé — à renvoyer / en attente de réception", rejected: "Refusé", received: "Reçu et contrôlé", refunded: "Remboursé", cancelled: "Annulé" };
const REASONS = [
  { id: "damaged", label: "Article endommagé" }, { id: "defective", label: "Article défectueux" },
  { id: "wrong_item", label: "Mauvais article reçu" }, { id: "quality", label: "Qualité insuffisante" },
  { id: "changed_mind", label: "Changement d'avis" }, { id: "other", label: "Autre motif" },
];
const LIVE_RETURN = ["requested", "approved", "received", "refunded"];

export default function OrdersPage() { return <React.Suspense fallback={null}><OrdersInner /></React.Suspense>; }

function OrdersInner() {
  const { t, api, user } = useApp();
  const sp = useSearchParams();
  const [parents, setParents] = useState<any[]>([]);
  const [phone, setPhone] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [rating, setRating] = useState<Record<string, number>>({});
  const [comment, setComment] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState("");
  const [messagesByOrder, setMessagesByOrder] = useState<Record<string, any[]>>({});
  const [returnsByOrder, setReturnsByOrder] = useState<Record<string, any[]>>({});
  const [retQty, setRetQty] = useState<Record<string, Record<string, number>>>({});
  const [retReason, setRetReason] = useState<Record<string, string>>({});
  const [retDetails, setRetDetails] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");

  const load = async (ph?: string) => {
    try {
      const d = await api("orders:mine", ph ? { phone: ph } : {});
      setParents(d.parents || []);
      const grouped: Record<string, any[]> = {};
      for (const m of d.messages || []) { (grouped[m.orderId] ||= []).push(m); }
      for (const k of Object.keys(grouped)) grouped[k].sort((a: any, b: any) => a.createdAt.localeCompare(b.createdAt));
      setMessagesByOrder(grouped);
      const rg: Record<string, any[]> = {};
      for (const r of d.returns || []) { (rg[r.orderId] ||= []).push(r); }
      setReturnsByOrder(rg);
    } catch {}
    setLoaded(true);
  };
  useEffect(() => { if (user) load(); else setLoaded(true); }, [user]); // eslint-disable-line
  const placed = sp.get("placed");

  const remaining = (child: any, item: any): number => {
    let used = 0;
    for (const r of returnsByOrder[child.id] || []) {
      if (!LIVE_RETURN.includes(r.status)) continue;
      for (const i of r.items) if (i.productId === item.productId && (i.variantId || "") === (item.variantId || "")) used += i.qty;
    }
    return Math.max(0, item.qty - used);
  };

  const cancelChild = async (child: any) => {
    setBusy(child.id);
    try { await api("orders:cancelByCustomer", { orderId: child.id }); setMsg("Commande boutique annulée — stock restauré."); load(phone || undefined); }
    catch (e: any) { setMsg(e.message); }
    setBusy("");
  };
  const cancelParent = async (p: any) => {
    if (!window.confirm("Annuler toute la commande " + p.code + " ? Les boutiques encore en attente seront annulées et le stock restauré.")) return;
    setBusy(p.id);
    try { await api("orders:cancelParent", { parentId: p.id }); setMsg("Commande " + p.code + " annulée (boutiques concernées)."); load(phone || undefined); }
    catch (e: any) { setMsg(e.message); }
    setBusy("");
  };
  const submitReturn = async (child: any) => {
    const items = (child.items || []).map((i: any) => ({ productId: i.productId, variantId: i.variantId, qty: retQty[child.id]?.[i.productId + (i.variantId || "")] || 0 })).filter((i: any) => i.qty > 0);
    if (!items.length) { setMsg("Choisissez au moins un article et une quantité à retourner."); return; }
    setBusy(child.id);
    try {
      const d = await api("returns:create", { orderId: child.id, items, reason: retReason[child.id] || "damaged", details: retDetails[child.id] || "" });
      setMsg("Retour " + d.return.code + " créé — la boutique va l'examiner.");
      load(phone || undefined);
    } catch (e: any) { setMsg(e.message); }
    setBusy("");
  };
  const cancelReturn = async (r: any) => {
    setBusy(r.id);
    try { await api("returns:cancel", { returnId: r.id }); setMsg("Demande de retour annulée."); load(phone || undefined); }
    catch (e: any) { setMsg(e.message); }
    setBusy("");
  };

  const statusChip = (s: string) => (
    <span className={"rounded-full px-2.5 py-0.5 text-xs font-bold h-fit " + (["rejected", "cancelled", "returned"].includes(s) ? "bg-red-100 text-red-700" : s === "delivered" ? "bg-pine text-white" : "bg-gold/25 text-yellow-800")}>{FLOW_LABEL[s] || s}</span>
  );

  return (
    <div className="mx-auto max-w-5xl px-3 sm:px-6 py-6">
      <h1 className="font-display text-3xl font-black">{t.orders}</h1>
      {placed && <div className="mt-3 rounded-2xl bg-pine text-white p-4 font-bold flex items-center gap-2"><PackageCheck /> {t.orderConfirmed} — {placed}</div>}
      {msg && <p className="mt-3 text-sm font-bold text-pine">{msg}</p>}
      {!user && (
        <div className="mt-4 rounded-3xl bg-white border border-line shadow-card p-4 flex flex-wrap gap-2 items-end">
          <div className="flex-1 min-w-[200px]"><Field label={t.phone + " (commande)"}><input value={phone} onChange={(e) => setPhone(e.target.value)} className={inputCls} placeholder="0612345678" dir="ltr" /></Field></div>
          <button onClick={() => load(phone)} className="rounded-full bg-pine text-white px-5 py-2.5 font-bold text-sm min-h-[44px]">{t.trackOrder}</button>
          <Link href="/login" className="text-sm font-bold text-pine py-2 underline">{t.login}</Link>
        </div>
      )}
      {!loaded ? <Spinner /> : parents.length === 0 ? <p className="mt-8 text-stone-500 text-center">{t.empty}</p> : (
        <div className="mt-5 space-y-5">
          {parents.map((p: any) => {
            const children = p.children || [];
            const cancellable = children.some((c: any) => ["placed", "confirmed"].includes(c.status));
            return (
              <section key={p.id} className="rounded-3xl bg-white border border-line shadow-card p-4 sm:p-5" aria-label={"Commande " + p.code}>
                <div className="flex flex-wrap justify-between gap-2">
                  <div>
                    <b className="font-mono" dir="ltr">{p.code}</b>
                    <span className="text-xs text-stone-400 ml-2">{t.createdOn} {new Date(p.createdAt).toLocaleString()}</span>
                    <p className="text-xs text-stone-500 mt-0.5">{p.city} — {p.district} · {children.length} boutique(s) · Total <b>{madShort(p.totalCents)}</b></p>
                  </div>
                  <div className="flex items-start gap-2">
                    {statusChip(p.status)}
                    {user && cancellable && <button disabled={busy === p.id} onClick={() => void cancelParent(p)} className="flex items-center gap-1 rounded-full border border-red-300 px-3 py-1.5 text-xs font-bold text-red-700 disabled:opacity-40 min-h-[36px]"><XCircle size={13} aria-hidden /> Tout annuler</button>}
                  </div>
                </div>

                <div className="mt-4 space-y-4">
                  {children.map((o: any) => {
                    const idx = FLOW.indexOf(o.status);
                    const bad = ["rejected", "cancelled", "returned"].includes(o.status);
                    const childReturns = returnsByOrder[o.id] || [];
                    const retKeys = (i: any) => i.productId + (i.variantId || "");
                    return (
                      <article key={o.id} className="rounded-2xl border border-line bg-cream/40 p-3 sm:p-4">
                        <div className="flex flex-wrap justify-between gap-2">
                          <p className="text-sm">
                            {o.merchantSlug ? <Link className="font-extrabold hover:text-pine" href={"/store/" + o.merchantSlug}>{o.merchantName}</Link> : <b>{o.merchantName}</b>}
                            <span className="text-stone-400"> · <span className="font-mono" dir="ltr">{o.code}</span></span>
                          </p>
                          {statusChip(o.status)}
                        </div>
                        <div className="mt-1 h-1.5 rounded-full bg-line overflow-hidden" aria-hidden>
                          <div className={"h-full rounded-full transition-all " + (bad ? "bg-red-400" : "bg-pine")} style={{ width: (bad ? 100 : Math.max(8, ((idx + 1) / FLOW.length) * 100)) + "%" }} />
                        </div>
                        <div className="mt-2 text-sm space-y-1">
                          {o.items.map((i: any) => <div key={i.productId + i.sku} className="flex justify-between gap-2"><span>{i.name} {i.variantName ? "(" + i.variantName + ")" : ""} × {i.qty}</span><b>{madShort(i.unitPriceCents * i.qty)}</b></div>)}
                        </div>
                        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm border-t border-line pt-2">
                          <span>{t.subtotal}: <b>{madShort(o.subtotalCents)}</b></span>{o.discountCents > 0 && <span className="text-pine font-bold">Promotion: −{madShort(o.discountCents)}</span>}<span>{t.delivery}: <b>{madShort(o.deliveryFeeCents)}</b></span><span>{t.total}: <b className="text-pine">{madShort(o.totalCents)}</b></span>
                          <span className="text-xs text-stone-400">{o.paymentMethod === "cod" ? t.cod : t.onlinePay} · {o.paymentStatus} · {o.fulfilment}</span>
                        </div>
                        {o.deliveryOtp && ["placed", "confirmed", "preparing", "ready_for_pickup", "dispatched", "in_transit"].includes(o.status) && (
                          <div className="mt-3 rounded-2xl bg-gold/15 border border-gold/40 p-3 flex flex-wrap items-center gap-3">
                            <KeyRound className="text-yellow-700" />
                            <div><p className="text-xs font-bold text-yellow-900">{t.deliveryOtp}</p><p className="font-mono text-2xl font-black tracking-[0.3em]" dir="ltr">{o.deliveryOtp}</p></div>
                            <p className="text-xs text-yellow-800 flex-1">{t.giveOtpToCourier}</p>
                          </div>
                        )}
                        {o.fulfilment === "pickup" && o.pickupCode && ["placed", "confirmed", "preparing", "ready_for_pickup"].includes(o.status) && (
                          <div className="mt-3 rounded-2xl bg-pine/10 border border-pine/40 p-3 flex flex-wrap items-center gap-3">
                            <StoreIcon className="text-pine" />
                            <div><p className="text-xs font-bold text-pine">Code de retrait boutique</p><p className="font-mono text-2xl font-black tracking-[0.3em]" dir="ltr">{o.pickupCode}</p></div>
                            <p className="text-xs text-stone-600 flex-1">Présentez ce code à la boutique au moment du retrait — la boutique le saisit pour confirmer la remise (et l&rsquo;encaissement COD).</p>
                          </div>
                        )}
                        {o.delivery && o.delivery.history?.length > 1 && (
                          <div className="mt-3 rounded-2xl bg-sand/70 p-3">
                            <p className="text-xs font-bold text-stone-500 mb-2 flex items-center gap-1"><Truck size={14} /> Suivi de livraison{o.delivery.courierName ? " · " + o.delivery.courierName + (o.delivery.vehicle ? " (" + o.delivery.vehicle + ")" : "") : ""}</p>
                            <ol className="space-y-1 text-xs text-stone-600">
                              {[...o.delivery.history].reverse().map((h: any, i: number) => (
                                <li key={i} className="flex gap-2"><span className="font-bold text-pine">•</span><span>{DELIVERY_FR[h.status] || h.status} — <span className="text-stone-400">{new Date(h.at).toLocaleString("fr-FR", { timeZone: "Africa/Casablanca", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}</span>{h.note ? " · " + h.note : ""}</span></li>
                              ))}
                            </ol>
                            {typeof o.delivery.attempts === "number" && o.delivery.attempts > 1 && <p className="text-[11px] text-stone-400 mt-1">Tentatives : {o.delivery.attempts}</p>}
                          </div>
                        )}
                        {o.rejectionReason && <p className="mt-2 text-sm text-red-600 font-semibold">{o.rejectionReason}</p>}

                        <div className="mt-3 flex flex-wrap gap-2 items-center">
                          {["placed", "confirmed"].includes(o.status) && user && (
                            <button disabled={busy === o.id} onClick={() => void cancelChild(o)} className="rounded-full border border-red-300 text-red-700 px-4 py-2 text-xs font-bold min-h-[40px] disabled:opacity-40">{t.cancel} (cette boutique)</button>
                          )}
                          {o.status === "delivered" && user && (
                            <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-sand p-2">
                              <span className="text-xs font-bold">{t.yourRating}</span>
                              {[1, 2, 3, 4, 5].map((s) => <button key={s} onClick={() => setRating({ ...rating, [o.id]: s })} aria-label={s + " étoiles"}><Star size={18} className={(rating[o.id] || 0) >= s ? "text-gold" : "text-stone-300"} fill="currentColor" /></button>)}
                              <input value={comment[o.id] || ""} onChange={(e) => setComment({ ...comment, [o.id]: e.target.value })} placeholder="…" className="rounded-full border border-line px-3 py-1.5 text-sm bg-white" />
                              <button className="rounded-full bg-pine text-white px-4 py-1.5 text-xs font-bold" onClick={async () => { try { await api("orders:review", { orderId: o.id, rating: rating[o.id] || 5, comment: comment[o.id] || "" }); setMsg("✓ Merci !"); } catch (e: any) { setMsg(e.message); } }}>{t.writeReview}</button>
                            </div>
                          )}
                        </div>

                        {childReturns.length > 0 && (
                          <ul className="mt-3 space-y-2">
                            {childReturns.map((r: any) => (
                              <li key={r.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-white border border-line px-3 py-2 text-sm">
                                <RotateCcw size={14} className="text-pine" aria-hidden />
                                <b className="font-mono" dir="ltr">{r.code}</b>
                                <span>{r.items.map((i: any) => i.qty + "× " + i.name).join(", ")}</span>
                                <span className={"rounded-full px-2 py-0.5 text-[11px] font-bold " + (r.status === "refunded" ? "bg-pine text-white" : r.status === "rejected" ? "bg-red-100 text-red-700" : "bg-gold/25 text-yellow-800")}>{RETURN_FR[r.status] || r.status}{r.status === "refunded" && r.refundCents ? " · " + madShort(r.refundCents) : ""}</span>
                                {r.status === "requested" && user && <button disabled={busy === r.id} onClick={() => void cancelReturn(r)} className="text-xs font-bold text-red-600 underline disabled:opacity-40">Annuler la demande</button>}
                              </li>
                            ))}
                          </ul>
                        )}

                        {o.status === "delivered" && user && (
                          <details className="mt-3 rounded-2xl border border-line bg-white p-3">
                            <summary className="cursor-pointer text-sm font-bold flex items-center gap-1.5 min-h-[32px]"><RotateCcw size={15} className="text-pine" aria-hidden /> Retourner un article de cette boutique</summary>
                            <div className="mt-3 space-y-2 text-sm">
                              {o.items.map((i: any) => {
                                const rem = remaining(o, i); const key = retKeys(i);
                                return (
                                  <div key={key} className="flex flex-wrap items-center gap-2">
                                    <span className="flex-1 min-w-[140px]">{i.name} {i.variantName ? "(" + i.variantName + ")" : ""} <span className="text-stone-400">(acheté × {i.qty})</span></span>
                                    <label className="text-xs font-bold text-stone-500">Qté à retourner
                                      <input type="number" min={0} max={rem} disabled={rem === 0} value={retQty[o.id]?.[key] ?? 0} onChange={(e) => setRetQty({ ...retQty, [o.id]: { ...(retQty[o.id] || {}), [key]: Math.max(0, Math.min(rem, parseInt(e.target.value || "0"))) } })} className="ml-2 w-16 rounded-full border border-line px-2 py-1.5 text-center" aria-label={"Quantité à retourner pour " + i.name} />
                                    </label>
                                    <span className="text-xs text-stone-400">retournable : {rem}</span>
                                  </div>
                                );
                              })}
                              <div className="flex flex-wrap gap-2">
                                <select value={retReason[o.id] || "damaged"} onChange={(e) => setRetReason({ ...retReason, [o.id]: e.target.value })} className={inputCls + " max-w-[220px]"} aria-label="Motif du retour">
                                  {REASONS.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
                                </select>
                                <input value={retDetails[o.id] || ""} onChange={(e) => setRetDetails({ ...retDetails, [o.id]: e.target.value })} placeholder="Précisions (optionnel)…" className={inputCls + " flex-1 min-w-[180px]"} aria-label="Précisions sur le retour" maxLength={500} />
                                <button disabled={busy === o.id} onClick={() => void submitReturn(o)} className="rounded-full bg-pine text-white px-4 py-2 text-sm font-bold disabled:opacity-40 min-h-[44px]">Envoyer la demande</button>
                              </div>
                              <p className="text-xs text-stone-400">La boutique examine, puis réceptionne et contrôle avant remboursement. Les frais de livraison sont remboursés si toute la commande boutique est retournée.</p>
                            </div>
                          </details>
                        )}

                        {user && (
                          <details className="mt-3">
                            <summary className="cursor-pointer text-sm font-bold min-h-[32px]">Messages avec {o.merchantName}</summary>
                            <div className="mt-2"><MessageThread orderId={o.id} initialMessages={messagesByOrder[o.id] || []} viewer="customer" /></div>
                          </details>
                        )}
                        <details className="mt-2 text-xs text-stone-400"><summary className="cursor-pointer font-semibold">{t.recentActivity}</summary>{(o.history || []).map((h: any, i: number) => <p key={i} className="mt-1">{new Date(h.at).toLocaleString()} — {FLOW_LABEL[h.status] || h.status} · {h.by}{h.note ? " · " + h.note : ""}</p>)}</details>
                      </article>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
