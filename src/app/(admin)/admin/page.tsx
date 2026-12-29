"use client";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ShieldCheck, Truck, Banknote, ScrollText, Scale } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { Field, inputCls, Spinner, VerifiedBadge, sellerTypeLabel } from "@/components/ui";
import { madShort, ADMIN_PERMISSIONS, ADMIN_ROLE_PERMS } from "@/lib/logic";
import { storeHref } from "@/lib/storeUrl";

type Tab = "overview" | "merchants" | "moderation" | "catalog" | "orders" | "deliveries" | "finance" | "couriers" | "admins" | "settings" | "audit";
const ADMIN_ROLES = Object.keys(ADMIN_ROLE_PERMS);
const LABELS = ["store_verified", "brand_verified", "authorized_distributor", "top_seller"];

export default function AdminPage() {
  const { t, api, user, lang } = useApp();
  const [tab, setTab] = useState<Tab>("overview");
  const [data, setData] = useState<any>(null);
  const [auditQ, setAuditQ] = useState("");
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const load = async () => { try { setData(await api("admin:overview", {}, "GET")); } catch (e: any) { setError(e.message); } };
  useEffect(() => { if (user?.role === "admin") load(); }, [user]); // eslint-disable-line
  const act = async (action: string, body: any = {}) => { setError(""); setMsg(""); try { const r = await api(action, body); setMsg("✓ " + t.settingsSaved); await load(); return r; } catch (e: any) { setError(e.message); } };
  if (!user) return <div className="mx-auto max-w-xl px-4 py-12 text-center"><Spinner label={t.login} /><Link href="/login" className="text-pine font-bold underline">{t.login}</Link></div>;
  if (user.role !== "admin") return <div className="mx-auto max-w-xl px-4 py-12 text-center text-stone-500">Réservé aux administrateurs.</div>;
  if (!data) return <div className="mx-auto max-w-6xl px-4">{error ? <p className="mt-6 rounded-xl bg-red-50 text-red-700 p-3 font-semibold text-sm">{error}</p> : <Spinner />}</div>;
  const s = data.stats;
  // Client-side tab visibility mirrors server permissions (the server still enforces every action).
  const myPerms: string[] = (user as any).permissions?.length ? (user as any).permissions : (ADMIN_ROLE_PERMS[(user as any).adminRole || ""] || []);
  const can = (perm: string) => myPerms.includes(perm);
  const canAny = (...ps: string[]) => ps.some(can);
  const tabs: { id: Tab; label: string; show: boolean }[] = [
    { id: "overview", label: t.adminOverview, show: true },
    { id: "merchants", label: t.merchantsMgnt + (s.pendingMerchants ? " (" + s.pendingMerchants + ")" : ""), show: canAny("merchants.review", "merchants.verify", "merchants.suspend", "orders.manage", "analytics.read") },
    { id: "moderation", label: t.moderation, show: canAny("products.moderate", "complaints.manage", "settings.edit") },
    { id: "catalog", label: "Catalogue & légal", show: canAny("settings.edit", "products.moderate") },
    { id: "orders", label: t.adminOrders, show: canAny("orders.manage", "cod.reconcile", "analytics.read") },
    { id: "deliveries", label: "Livraisons", show: canAny("orders.manage", "couriers.manage", "analytics.read") },
    { id: "finance", label: "Finance & COD", show: canAny("cod.reconcile", "finance.settings", "analytics.read") },
    { id: "couriers", label: t.couriersMgnt, show: canAny("couriers.manage", "orders.manage") },
    { id: "admins", label: "Administrateurs", show: canAny("admins.invite", "admins.roles", "admins.suspend", "accounts.manage") },
    { id: "settings", label: t.concrtium, show: canAny("finance.settings", "settings.edit", "accounts.manage") },
    { id: "audit", label: t.audit, show: can("audit.read") },
  ];
  const visibleTabs = tabs.filter((x) => x.show);
  const activeTab: Tab = visibleTabs.some((x) => x.id === tab) ? tab : "overview";
  return (
    <div className="mx-auto max-w-7xl px-3 sm:px-6 py-6">
      <h1 className="font-display text-3xl font-black flex items-center gap-2"><ShieldCheck className="text-pine" /> {t.adminDash}</h1>
      <p className="text-sm text-stone-500 mt-1">{user.name} · {user.adminRole} · permissions serveur (RBAC) appliquées sur chaque action.</p>
      {error && <p className="mt-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm font-semibold px-3 py-2">{error}</p>}
      {msg && <p className="mt-3 rounded-xl bg-pine/10 text-pine text-sm font-semibold px-3 py-2">{msg}</p>}
      <div className="mt-5 flex gap-2 overflow-x-auto no-scrollbar pb-1">
        {visibleTabs.map((x) => <button key={x.id} onClick={() => setTab(x.id)} className={"rounded-full px-4 py-2 text-sm font-bold whitespace-nowrap " + (activeTab === x.id ? "bg-ink text-white" : "bg-white border border-line")}>{x.label}</button>)}
      </div>

      {activeTab === "overview" && (
        <div className="mt-5 space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { l: "Marchands enregistrés", v: s.merchants }, { l: "Candidatures en attente", v: s.pendingMerchants },
              { l: "Produits actifs", v: s.activeProducts }, { l: "Produits en modération", v: s.pendingProducts },
              { l: "Commandes", v: s.orders }, { l: "GMV (MAD)", v: madShort(s.gmvCents) },
              { l: "Revenus plateforme (commissions livrées)", v: madShort(s.platformRevenueCents) }, { l: "COD en attente d'encaissement", v: madShort(s.codDueCents) },
              { l: "Livraisons", v: s.deliveries }, { l: "Échecs de livraison", v: s.failedDeliveries },
              { l: "Signalements ouverts", v: s.openReports }, { l: "Scans QR", v: s.qrScans },
            ].map((c) => <div key={c.l} className="rounded-3xl bg-white border border-line shadow-card p-4"><p className="text-[11px] font-bold uppercase text-stone-400">{c.l}</p><p className="text-xl font-black mt-1">{c.v}</p></div>)}
          </div>
          <div className="rounded-2xl bg-sand p-4 text-sm text-stone-600">Métriques calculées en temps réel depuis la base — aucune statistique fictive. Le paiement en ligne reste <b>non configuré</b> tant qu&rsquo;aucun prestataire réel (CMI/Stripe…) n&rsquo;est branché.</div>
          {s.openReports > 0 && <div className="rounded-3xl bg-white border border-line p-4"><h3 className="font-bold">Plaintes clients & signalements</h3><p className="text-[11px] text-stone-400 mt-0.5">Traitement : Support (complaints.manage) ou Modérateur produits. Chaque traitement est journalisé.</p><ReportsList data={data} act={act} /></div>}
        </div>
      )}

      {activeTab === "merchants" && (
        <div className="mt-5 space-y-4">
          {data.merchants.map((m: any) => <MerchantRow key={m.id} m={m} act={act} t={t} lang={lang} />)}
          {data.merchants.length === 0 && <p className="text-stone-400">—</p>}
        </div>
      )}

      {activeTab === "moderation" && (
        <div className="mt-5 space-y-4">
          <div className="rounded-3xl bg-white border border-line p-4 overflow-x-auto">
            <h3 className="font-bold mb-2">Produits {data.settings.moderationEnabled === "true" ? "(modération préalable activée)" : "(modération ex-post)"}</h3>
            <table className="w-full text-sm min-w-[700px]"><thead><tr className="text-xs text-stone-400 border-b border-line"><th className="py-2 text-start">Produit</th><th className="text-start">Boutique</th><th className="text-start">Prix</th><th className="text-start">Statut</th><th /></tr></thead>
              <tbody>{data.products.map((p: any) => { const m = data.merchants.find((x: any) => x.id === p.merchantId); return (
                <tr key={p.id} className="border-b border-line/60"><td className="py-2 font-semibold">{p.name}{p.isDemo ? " (démo)" : ""}</td><td>{m?.name}</td><td>{madShort(p.priceCents)}</td><td><span className="rounded-full bg-sand px-2 py-0.5 text-[11px] font-bold">{p.status}</span></td>
                  <td className="whitespace-nowrap text-xs font-bold">
                    <button className="text-pine me-2" onClick={() => act("admin:productModerate", { productId: p.id, status: "active" })}>Approuver</button>
                    <button className="text-gold me-2" onClick={() => act("admin:productModerate", { productId: p.id, status: "pending" })}>En attente</button>
                    <button className="text-red-600" onClick={() => act("admin:productModerate", { productId: p.id, status: "rejected" })}>Rejeter (contrefaçon…)</button>
                  </td></tr>); })}</tbody></table>
          </div>
          <div className="rounded-3xl bg-white border border-line p-4"><h3 className="font-bold">Signalements</h3><ReportsList data={data} act={act} /></div>
          <div className="rounded-3xl bg-white border border-line p-4"><h3 className="font-bold">Promotions (campagnes homepage)</h3>
            <div className="mt-2">
              <div>{data.promotions.map((p: any) => <p key={p.id} className="text-sm py-1 border-b border-line"><b>{p.title}</b> — {p.description} {p.active ? "✓" : "(inactive)"}</p>)}<PromoForm act={act} /></div>
              <button className="mt-3 rounded-full bg-ink text-white px-4 py-2 text-xs font-bold" onClick={() => setTab("catalog")}>Gérer catégories, pages légales et avis →</button>
            </div>
          </div>
        </div>
      )}

      {activeTab === "catalog" && <CatalogTab data={data} act={act} canEdit={can("settings.edit")} canModerate={can("products.moderate")} />}

      {activeTab === "orders" && (
        <div className="mt-5 space-y-4">
          <div className="rounded-3xl bg-white border border-line p-4 overflow-x-auto">
            <h3 className="font-bold mb-2 flex items-center gap-1"><Banknote size={17} className="text-pine" /> Commandes & COD (modèle {data.settings.codSettlementModel})</h3>
            <table className="w-full text-sm min-w-[820px]"><thead><tr className="text-xs text-stone-400 border-b border-line"><th className="py-2 text-start">Code</th><th className="text-start">Client</th><th className="text-start">Boutique</th><th className="text-start">Total</th><th className="text-start">Commission</th><th className="text-start">Statut</th><th className="text-start">Paiement</th><th /></tr></thead>
              <tbody>{data.orders.map((o: any) => { const m = data.merchants.find((x: any) => x.id === o.merchantId); return (
                <tr key={o.id} className="border-b border-line/60"><td className="py-2 font-mono text-xs" dir="ltr">{o.code}</td><td>{o.customerName}<span className="block text-[11px] text-stone-400" dir="ltr">{o.phone} · {o.city}</span></td><td>{m?.name}</td><td><b>{madShort(o.totalCents)}</b></td><td>{madShort(o.commissionCents)}</td><td><span className="rounded-full bg-sand px-2 py-0.5 text-[11px] font-bold">{o.status}</span></td><td className="text-xs">{o.paymentMethod} · {o.paymentStatus}</td>
                  <td>{o.deliveryId && <CourierAssignSmall data={data} order={o} act={act} />}</td></tr>); })}</tbody></table>
            {data.orders.length === 0 && <p className="text-stone-400 text-sm py-3">—</p>}
          </div>
          <div className="rounded-2xl bg-gold/10 border border-gold/40 p-4 text-xs text-yellow-900"><b>Modèle A</b> (le livreur encaisse et reverse à Catch, puis Catch paie le marchand) ne doit être activé qu&rsquo;après revue légale/prestataire de paiement. <b>Modèle B</b> (le livreur règle directement le marchand, Catch facture ses commissions) est le défaut de pré-lancement.</div>
        </div>
      )}

      {activeTab === "deliveries" && <DeliveriesTab data={data} />}
      {activeTab === "finance" && (
        <div className="mt-5 space-y-4">
          <CodReconciliation codReport={data.codReport} paymentStatus={data.paymentStatus} act={act} />
          <div className="rounded-3xl bg-white border border-line p-4">
            <h3 className="font-bold">Reversements marchands (settlements)</h3>
            <p className="text-[11px] text-stone-400 mt-0.5">Permission requise : cod.reconcile. Modèle appliqué par la configuration (A/B) — voir Paramètres.</p>
            {data.settlements.map((st: any) => { const o = data.orders.find((x: any) => x.id === st.orderId); const m = data.merchants.find((x: any) => x.id === st.merchantId); return (
              <SettlementRow key={st.id} st={st} orderCode={o?.code || ""} merchantName={m?.name || ""} act={act} />); })}
            {data.settlements.length === 0 && <p className="text-stone-400 text-sm mt-2">Aucun reversement (commandes livrées uniquement).</p>}
          </div>
        </div>
      )}
      {activeTab === "admins" && <AdminsTab data={data} act={act} meId={user.id} t={t} />}
      {activeTab === "couriers" && <CouriersTab data={data} act={act} t={t} />}
      {activeTab === "settings" && <SettingsTab data={data} act={act} t={t} meId={user.id} />}
      {activeTab === "audit" && (
        <div className="mt-5 rounded-3xl bg-white border border-line p-4 overflow-x-auto">
          <h3 className="font-bold flex items-center gap-1 mb-2"><ScrollText size={17} className="text-pine" /> {t.audit} (immuable, append-only)</h3>
          <input value={auditQ} onChange={(e) => setAuditQ(e.target.value)} placeholder="Rechercher (acteur, action, cible)…" className={inputCls + " max-w-sm mb-3 text-xs"} />
          <table className="w-full text-xs min-w-[720px]"><thead><tr className="text-stone-400 border-b border-line"><th className="py-2 text-start">Date</th><th className="text-start">Acteur</th><th className="text-start">Action</th><th className="text-start">Cible</th><th className="text-start">Avant → Après</th></tr></thead>
            <tbody>{data.auditLogs.filter((a: any) => !auditQ || (a.actorName + " " + a.action + " " + a.target).toLowerCase().includes(auditQ.toLowerCase())).map((a: any) => <tr key={a.id} className="border-b border-line/60"><td className="py-1.5 whitespace-nowrap">{new Date(a.createdAt).toLocaleString()}</td><td>{a.actorName}</td><td className="font-mono">{a.action}</td><td>{a.target}</td><td className="text-stone-500 max-w-[260px] truncate">{a.previous ? a.previous + " → " : ""}{a.next || ""}</td></tr>)}</tbody></table>
          {data.auditLogs.length === 0 && <p className="text-stone-400 py-3">—</p>}
        </div>
      )}
    </div>
  );
}

function ReportsList({ data, act }: any) {
  return <div className="mt-2">{data.reports.length ? data.reports.map((r: any) => (
    <div key={r.id} className="flex flex-wrap justify-between gap-2 py-2 border-b border-line text-sm"><span><b>{r.targetType}</b> {r.targetId.slice(0, 8)}… · {r.reason} <span className="rounded-full bg-sand px-2 text-[11px] font-bold">{r.status}</span></span>
      <span className="flex gap-2 text-xs font-bold"><button className="text-stone-500" onClick={() => act("admin:reportResolve", { reportId: r.id, status: "reviewed" })}>Examiner</button><button className="text-red-600" onClick={() => act("admin:reportResolve", { reportId: r.id, status: "actioned" })}>Actionner</button></span></div>
  )) : <p className="text-stone-400 text-sm">Aucun signalement.</p>}</div>;
}
function PromoForm({ act }: any) {
  const [f, setF] = useState({ title: "", description: "", active: true });
  return <div className="mt-3 grid gap-2">
    <input placeholder="Titre campagne" className={inputCls} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
    <input placeholder="Description" className={inputCls} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
    <button className="rounded-full bg-ink text-white py-2 text-xs font-bold" onClick={() => act("admin:promotionSave", f)}>+ Promotion</button>
  </div>;
}
function MerchantRow({ m, act, t, lang }: any) {
  const [labels, setLabels] = useState<string[]>(m.labels || []);
  const [reason, setReason] = useState("");
  const b = "rounded-full px-3 py-1.5 text-xs font-bold";
  return (
    <section className="rounded-3xl bg-white border border-line shadow-card p-4 sm:p-5">
      <div className="flex flex-wrap justify-between gap-2">
        <div><b className="text-lg">{m.name}</b> <VerifiedBadge merchant={m} />
          <p className="text-xs text-stone-500 mt-1">{sellerTypeLabel(m.type, lang)} · {m.category} · {m.city}/{m.district} · {m.address}</p>
          <p className="text-xs text-stone-400" dir="ltr">{m.email} · {m.phone} · QR {m.qrCode} · /store/{m.slug}</p>
          <p className="text-sm text-stone-600 mt-1 max-w-2xl">{m.description}</p>
          <p className="text-xs mt-1"><span className="rounded-full bg-sand px-2 py-0.5 font-bold">{m.status}</span> <span className="rounded-full bg-sand px-2 py-0.5 font-bold">{m.verificationStatus}</span> {m.rejectionReason ? <span className="text-red-600 font-semibold">{m.rejectionReason}</span> : ""}</p></div>
        <div className="flex flex-col gap-1.5 items-end">
          <Link href={storeHref(m)} className="text-xs font-bold text-pine underline">Voir la boutique</Link>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2 items-center">
        <button className={b + " bg-pine text-white"} onClick={() => act("admin:merchantAction", { merchantId: m.id, op: "approve" })}>{t.approve}</button>
        <button className={b + " border border-line"} onClick={() => act("admin:merchantAction", { merchantId: m.id, op: "reactivate" })}>{t.reactivate}</button>
        <button className={b + " bg-red-600 text-white"} onClick={() => act("admin:merchantAction", { merchantId: m.id, op: "suspend" })}>{t.suspend}</button>
        <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t.reason} className="rounded-full border border-line px-3 py-1.5 text-xs" />
        <button className={b + " border border-red-300 text-red-700"} onClick={() => act("admin:merchantAction", { merchantId: m.id, op: "reject", reason })}>Refuser</button>
      </div>
      <div className="mt-3 rounded-2xl bg-sand/70 p-3">
        <p className="text-xs font-bold">Labels (uniquement après preuves examinées) :</p>
        <div className="flex flex-wrap gap-2 mt-1.5 items-center">
          {LABELS.map((l) => <label key={l} className="inline-flex gap-1 items-center text-xs font-semibold bg-white rounded-full px-2.5 py-1 border border-line"><input type="checkbox" checked={labels.includes(l)} onChange={(e) => setLabels(e.target.checked ? [...labels, l] : labels.filter((x) => x !== l))} className="accent-[#0E5A46]" />{l === "store_verified" ? t.verifyStore : l === "brand_verified" ? t.verifyBrand : l === "authorized_distributor" ? t.verifyDistributor : t.verifyTop}</label>)}
          <button className="rounded-full bg-ink text-white px-4 py-1.5 text-xs font-bold" onClick={() => act("admin:merchantAction", { merchantId: m.id, op: "labels", labels })}>Appliquer les labels</button>
        </div>
      </div>
    </section>
  );
}
function CourierAssignSmall({ data, order, act }: any) {
  const [cid, setCid] = useState("");
  const del = data.deliveries.find((d: any) => d.orderId === order.id);
  if (!del) return null;
  return <span className="inline-flex gap-1 items-center"><select value={cid} onChange={(e) => setCid(e.target.value)} className="rounded-full border border-line px-2 py-1 text-xs bg-white"><option value="">Livreur…</option>{data.couriers.filter((c: any) => c.active).map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
    <button className="rounded-full bg-ink text-white px-3 py-1 text-xs font-bold" onClick={() => cid && act("admin:assignCourier", { deliveryId: del.id, courierId: cid })}>Assigner</button></span>;
}
function CouriersTab({ data, act, t }: any) {
  const [f, setF] = useState({ name: "", phone: "", city: "Tanger", serviceArea: "", vehicle: "Moto" });
  return (
    <div className="mt-5 space-y-4">
      <div className="rounded-3xl bg-white border border-line p-5">
        <h3 className="font-bold flex items-center gap-1"><Truck size={17} className="text-pine" /> Nouveau livreur (assignation manuelle — aucun envoi automatique)</h3>
        <div className="mt-3 grid sm:grid-cols-5 gap-2">
          <input placeholder="Nom" className={inputCls} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          <input placeholder="Téléphone" className={inputCls} value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} dir="ltr" />
          <input placeholder="Zone de service" className={inputCls} value={f.serviceArea} onChange={(e) => setF({ ...f, serviceArea: e.target.value })} />
          <select className={inputCls} value={f.vehicle} onChange={(e) => setF({ ...f, vehicle: e.target.value })}><option>Moto</option><option>Voiture</option><option>Vélo</option><option>Fourgon</option></select>
          <button className="rounded-full bg-pine text-white font-bold text-sm" onClick={() => act("admin:courierSave", f)}>Ajouter</button>
        </div>
      </div>
      <div className="rounded-3xl bg-white border border-line p-5">
        {data.couriers.map((c: any) => { const mine = data.deliveries.filter((d: any) => d.courierId === c.id); return (
          <div key={c.id} className="flex flex-wrap justify-between gap-2 py-3 border-b border-line text-sm items-center">
            <span><b>{c.name}</b> <span dir="ltr">{c.phone}</span> · {c.city} · {c.serviceArea} · {c.vehicle}<span className="block text-[11px] text-stone-400">{mine.length} livraison(s) assignées · {mine.filter((d: any) => d.status === "delivered").length} livrée(s)</span></span>
            <button className={"rounded-full px-3 py-1.5 text-xs font-bold " + (c.active ? "bg-red-50 text-red-700 border border-red-200" : "bg-pine/10 text-pine border border-pine/30")} onClick={() => act("admin:courierSave", { id: c.id, active: !c.active })}>{c.active ? "Désactiver" : "Réactiver"}</button>
          </div>); })}
      </div>
      <div className="rounded-3xl bg-white border border-line p-5"><h3 className="font-bold">Livraisons en cours</h3>
        {data.deliveries.map((d: any) => { const o = data.orders.find((x: any) => x.id === d.orderId); return <div key={d.id} className="py-2 border-b border-line text-sm flex flex-wrap justify-between gap-2"><span className="font-mono text-xs" dir="ltr">{o?.code}</span><span>{d.status} · {d.provider} · {d.courierName || "non assigné"}</span><span className="text-stone-400 text-xs">{d.pickupAddress} → {d.destination}</span></div>; })}
        {data.deliveries.length === 0 && <p className="text-stone-400 text-sm mt-2">Aucune livraison pour le moment.</p>}
      </div>
    </div>
  );
}
function SettingsTab({ data, act, t, meId }: any) {
  const st = data.settings;
  const [f, setF] = useState({ commissionPercent: st.commissionPercent, codSettlementModel: st.codSettlementModel, deliveryFeeTangierCents: st.deliveryFeeTangierCents, deliveryFeeOtherCents: st.deliveryFeeOtherCents, freeDeliveryAboveCents: st.freeDeliveryAboveCents, lowStockThreshold: st.lowStockThreshold, moderationEnabled: st.moderationEnabled, rankW_stock: st.rankW_stock || "1", rankW_sales: st.rankW_sales || "0.8", rankW_views: st.rankW_views || "0.02", rankW_rating: st.rankW_rating || "6", rankW_freshness: st.rankW_freshness || "0.5", rankW_verified: st.rankW_verified || "12", rankW_topSeller: st.rankW_topSeller || "8", rankW_fulfilment: st.rankW_fulfilment || "12", rankW_cancellation: st.rankW_cancellation || "20" });
  const [sponsored, setSponsored] = useState<string[]>(() => { try { const v = JSON.parse(st.sponsoredProductIds || "[]"); return Array.isArray(v) ? v : []; } catch { return []; } });
  const [planForm, setPlanForm] = useState({ name: "", priceMad: "149", entitlements: ["promotions.unlimited", "analytics.advanced", "sponsored.eligible"] as string[], commissionPercentOverride: "8", active: true });
  return (
    <div className="mt-5 grid lg:grid-cols-2 gap-4 items-start">
      <div className="rounded-3xl bg-white border border-line p-5 space-y-3">
        <h3 className="font-bold">{t.concrtium} — {t.settingsSaved}</h3>
        <Field label="Commission Catch (%)"><input type="number" step="0.1" className={inputCls} value={f.commissionPercent} onChange={(e) => setF({ ...f, commissionPercent: e.target.value })} /></Field>
        <Field label="Modèle de règlement COD"><select className={inputCls} value={f.codSettlementModel} onChange={(e) => setF({ ...f, codSettlementModel: e.target.value })}><option value="B">B — Le livreur règle directement le marchand; Catch réconcilie et facture</option><option value="A">A — Le livreur reverse à Catch, puis Catch paie le marchand (revue légale requise)</option></select></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Livraison Tanger (centimes)"><input type="number" className={inputCls} value={f.deliveryFeeTangierCents} onChange={(e) => setF({ ...f, deliveryFeeTangierCents: e.target.value })} /></Field>
          <Field label="Livraison autres villes (centimes)"><input type="number" className={inputCls} value={f.deliveryFeeOtherCents} onChange={(e) => setF({ ...f, deliveryFeeOtherCents: e.target.value })} /></Field>
          <Field label="Livraison offerte dès (centimes)"><input type="number" className={inputCls} value={f.freeDeliveryAboveCents} onChange={(e) => setF({ ...f, freeDeliveryAboveCents: e.target.value })} /></Field>
          <Field label="Seuil stock faible"><input type="number" className={inputCls} value={f.lowStockThreshold} onChange={(e) => setF({ ...f, lowStockThreshold: e.target.value })} /></Field>
        </div>
        <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={f.moderationEnabled === "true"} onChange={(e) => setF({ ...f, moderationEnabled: e.target.checked ? "true" : "false" })} className="w-4 h-4 accent-[#0E5A46]" /> Modération préalable des produits</label>
        <div className="border-t border-line pt-3">
          <p className="font-bold text-sm mb-1">Classement organique — poids (0 = désactivé)</p>
          <p className="text-[11px] text-stone-400 mb-2">Les placements sponsorisés sont toujours étiquetés et n&rsquo;entrent JAMAIS dans ce score. Valeurs par défaut : stock×20/10, ventes×0.8, vues×0.02, note×6, fraîcheur, boutique vérifiée +12, top vendeur +8, fiabilité +12, annulations −20.</p>
          <div className="grid grid-cols-3 gap-2">
            {([["rankW_stock", "Stock"], ["rankW_sales", "Ventes"], ["rankW_views", "Vues"], ["rankW_rating", "Note"], ["rankW_freshness", "Fraîcheur"], ["rankW_verified", "Vérifiée"], ["rankW_topSeller", "Top vendeur"], ["rankW_fulfilment", "Fiabilité"], ["rankW_cancellation", "Annulations"]] as const).map(([k, l]) => (
              <Field key={k} label={l}><input type="number" step="0.01" min="0" className={inputCls} value={(f as any)[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></Field>
            ))}
          </div>
        </div>
        <button className="rounded-full bg-pine text-white px-6 py-2.5 font-bold text-sm" onClick={() => act("admin:settings", f)}>{t.save}</button>
        <p className="text-[11px] text-stone-400">Aucun paramètre financier n&rsquo;est codé en dur : tout passe par cette configuration.</p>
      </div>
      <div className="space-y-4">
        <div className="rounded-3xl bg-white border border-line p-5">
          <h3 className="font-bold mb-1">Placements sponsorisés (payants, étiquetés)</h3>
          <p className="text-[11px] text-stone-400 mb-2">Sélection manuelle, ordre conservé. Seules les boutiques avec l&rsquo;entitlement <span className="font-mono">sponsored.eligible</span> (Catch Max) sont éligibles. Ces produits restent étiquetés « Sponsorisé » et n&rsquo;influencent jamais le classement organique. Permission : finance.settings.</p>
          <div className="space-y-1 max-h-56 overflow-auto">
            {(data.products || []).filter((p: any) => p.status === "active").map((p: any) => {
              const mm = (data.merchants || []).find((x: any) => x.id === p.merchantId);
              const elig = (data.subscriptionPlans || []).some((pl: any) => pl.id === mm?.subscriptionPlanId && pl.active && (pl.entitlements || []).includes("sponsored.eligible") && ["trial", "active", "comped"].includes(mm?.subscriptionStatus || ""));
              return <label key={p.id} className={"flex items-center gap-2 text-sm rounded-xl px-2 py-1.5 " + (elig ? "hover:bg-sand" : "opacity-45")}><input type="checkbox" disabled={!elig} checked={sponsored.includes(p.id)} onChange={(e) => setSponsored(e.target.checked ? [...sponsored, p.id] : sponsored.filter((x) => x !== p.id))} className="accent-[#0E5A46]" /><span><b>{p.name}</b> <span className="text-stone-400 text-xs">· {mm?.name} {!elig ? "· non éligible" : ""}</span></span></label>;
            })}
          </div>
          <button className="mt-3 rounded-full bg-ink text-white px-5 py-2 text-sm font-bold" onClick={() => act("admin:sponsoredSave", { productIds: sponsored })}>Enregistrer les placements sponsorisés</button>
        </div>
        <div className="rounded-3xl bg-white border border-line p-5">
          <h3 className="font-bold mb-1">Catch Max — plans & entitlements</h3>
          <p className="text-[11px] text-stone-400 mb-2">Architecture configurable uniquement : <b>facturation désactivée</b> — aucun plan ne prélève quoi que ce soit tant que les règles de paiement ne sont pas définies. Statuts possibles : trial / comped (offert) / active (affichage).</p>
          <div className="space-y-1.5 mb-3">
            {(data.subscriptionPlans || []).map((pl: any) => <p key={pl.id} className="text-sm rounded-xl bg-sand/70 px-3 py-2"><b>{pl.name}</b> · {pl.priceCentsMonthly === 0 ? "gratuit" : madShort(pl.priceCentsMonthly) + " / mois (indicatif)"} · commission plan {pl.commissionPercentOverride ?? "—"} % · <span className="font-mono text-[11px]">{(pl.entitlements || []).join(", ") || "aucun entitlement"}</span> · facturation : <b>désactivée</b></p>)}
            {(data.subscriptionPlans || []).length === 0 && <p className="text-sm text-stone-400">Aucun plan (permission finance.settings requise pour les voir).</p>}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input placeholder="Nom du plan (ex. Catch Max Plus)" className={inputCls} value={planForm.name} onChange={(e) => setPlanForm({ ...planForm, name: e.target.value })} />
            <input placeholder="Prix indicatif (MAD/mois)" inputMode="decimal" className={inputCls} value={planForm.priceMad} onChange={(e) => setPlanForm({ ...planForm, priceMad: e.target.value })} />
            <input placeholder="Commission plan % (vide = défaut)" inputMode="decimal" className={inputCls} value={planForm.commissionPercentOverride} onChange={(e) => setPlanForm({ ...planForm, commissionPercentOverride: e.target.value })} />
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={planForm.active} onChange={(e) => setPlanForm({ ...planForm, active: e.target.checked })} className="accent-[#0E5A46]" /> Plan actif</label>
          </div>
          <div className="flex flex-wrap gap-1.5 mt-2">
            {[{ k: "promotions.unlimited", l: "promotions.unlimited" }, { k: "analytics.advanced", l: "analytics.advanced" }, { k: "sponsored.eligible", l: "sponsored.eligible" }, { k: "commission.reduced", l: "commission.reduced" }].map((e) => <label key={e.k} className="inline-flex items-center gap-1 text-[11px] font-semibold bg-sand rounded-full px-2 py-0.5 border border-line"><input type="checkbox" checked={planForm.entitlements.includes(e.k)} onChange={(ev) => setPlanForm({ ...planForm, entitlements: ev.target.checked ? [...planForm.entitlements, e.k] : planForm.entitlements.filter((x) => x !== e.k) })} className="accent-[#0E5A46]" /><span className="font-mono">{e.l}</span></label>)}
          </div>
          <button disabled={!planForm.name.trim()} onClick={() => void act(async () => { await act("admin:planSave", { name: planForm.name, priceCentsMonthly: Math.round(parseFloat(planForm.priceMad || "0") * 100), entitlements: planForm.entitlements, commissionPercentOverride: planForm.commissionPercentOverride === "" ? null : Number(planForm.commissionPercentOverride), active: planForm.active }); setPlanForm({ name: "", priceMad: "149", entitlements: ["promotions.unlimited", "analytics.advanced", "sponsored.eligible"], commissionPercentOverride: "8", active: true }); })} className="mt-3 rounded-full bg-ink text-white px-5 py-2 text-sm font-bold disabled:opacity-40">Créer le plan</button>
          <div className="mt-4 border-t border-line pt-3">
            <p className="font-bold text-sm mb-1">Affecter un plan à une boutique</p>
            {(data.merchants || []).filter((mm: any) => mm.status === "active").slice(0, 30).map((mm: any) => <MerchantPlanRow key={mm.id} mm={mm} plans={data.subscriptionPlans || []} act={act} />)}
          </div>
        </div>
        <div className="rounded-3xl bg-white border border-line p-5 text-sm text-stone-600">
          <h3 className="font-bold text-stone-900 mb-1">Gouvernance des administrateurs</h3>
          <p>La gestion des comptes administrateurs (invitations, rôles, permissions, suspension, suppression) se fait dans l&rsquo;onglet <b>Administrateurs</b>, sous les règles de gouvernance : hiérarchie Boss &gt; Super &gt; spécialistes, aucun auto-service, pas d&rsquo;octroi au-delà de ses propres permissions, et protection du dernier Boss Admin actif. Chaque action est journalisée dans l&rsquo;audit.</p>
        </div>
      </div>
        <div className="rounded-3xl bg-white border border-line p-5">
          <h3 className="font-bold">Comptes — statut (suspension immédiate, sessions tuées)</h3>
          <p className="text-[11px] text-stone-400 mt-0.5">Permission requise : accounts.manage (Super/Boss Admin par défaut). Enregistré dans le journal d&rsquo;audit.</p>
          <div className="mt-2 space-y-1.5 max-h-80 overflow-auto">
            {(data.allUsers || []).map((a: any) => (
              <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-sand/70 px-3 py-2 text-sm">
                <span><b>{a.name}</b> <span className="text-stone-400 text-xs" dir="ltr">{a.email}</span> <span className="rounded-full bg-white border border-line px-2 text-[10px] font-bold">{a.role}{a.adminRole ? " · " + a.adminRole : ""}</span></span>
                <span className="flex items-center gap-2">
                  <span className={"rounded-full px-2 text-[10px] font-bold " + (a.status === "active" ? "bg-pine/15 text-pine" : "bg-red-100 text-red-700")}>{a.status}</span>
                  {a.id !== meId && <button className={"rounded-full px-3 py-1 text-xs font-bold " + (a.status === "active" ? "border border-red-300 text-red-700" : "bg-pine text-white")} onClick={() => act("admin:userStatus", { userId: a.id })}>{a.status === "active" ? "Suspendre" : "Réactiver"}</button>}
                </span>
              </div>
            ))}
            {!(data.allUsers || []).length && <p className="text-stone-400 text-sm">— (mode Supabase : la liste complète se lit depuis la table profiles)</p>}
          </div>
        </div>
    </div>
  );
}
function AdminPermRow({ a, act }: any) {
  const [perms, setPerms] = useState<string[]>(a.permissions || ADMIN_ROLE_PERMS[a.adminRole] || []);
  const [role, setRole] = useState(a.adminRole || "Analyst");
  return (
    <div className="rounded-2xl bg-sand/70 p-3">
      <div className="flex flex-wrap justify-between gap-2 items-center">
        <span className="text-sm"><b>{a.name}</b> <span className="text-stone-400 text-xs" dir="ltr">{a.email}</span> <span className={"rounded-full px-2 text-[10px] font-bold " + (a.status === "active" ? "bg-pine/15 text-pine" : "bg-red-100 text-red-700")}>{a.status}</span></span>
        <span className="flex gap-1 items-center">
          <select value={role} onChange={(e) => { setRole(e.target.value); setPerms(ADMIN_ROLE_PERMS[e.target.value] || []); }} className="rounded-full border border-line bg-white px-2 py-1 text-xs font-bold">{ADMIN_ROLES.map((r) => <option key={r}>{r}</option>)}</select>
          <button className="rounded-full bg-pine text-white px-3 py-1 text-xs font-bold" onClick={() => act("admin:setAdminPerms", { userId: a.id, permissions: perms, adminRole: role })}>Appliquer</button>
          <button className="rounded-full border border-red-300 text-red-700 px-3 py-1 text-xs font-bold" onClick={() => act("admin:toggleAdminStatus", { userId: a.id })}>{a.status === "active" ? "Suspendre" : "Réactiver"}</button>
          <button className="rounded-full bg-red-600 text-white px-3 py-1 text-xs font-bold" onClick={() => { if (window.confirm("Supprimer définitivement ce compte administrateur ? Cette action est journalisée et irréversible.")) void act("admin:removeAdmin", { userId: a.id }); }}>Supprimer</button>
        </span>
      </div>
      <div className="flex flex-wrap gap-1.5 mt-2">
        {ADMIN_PERMISSIONS.map((p) => <label key={p} className="inline-flex items-center gap-1 text-[11px] font-semibold bg-white rounded-full px-2 py-0.5 border border-line"><input type="checkbox" checked={perms.includes(p)} onChange={(e) => setPerms(e.target.checked ? [...perms, p] : perms.filter((x) => x !== p))} className="accent-[#0E5A46]" /><span className="font-mono">{p}</span></label>)}
      </div>
    </div>
  );
}

function SettlementRow({ st, orderCode, merchantName, act }: { st: any; orderCode: string; merchantName: string; act: (a: string, b?: any) => Promise<any> }) {
  const [ref, setRef] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <div className="flex flex-wrap justify-between gap-2 py-2 border-b border-line text-sm items-center">
      <span>{merchantName} · commande <span dir="ltr" className="font-mono text-xs">{orderCode}</span> · modèle {st.model} · <b>{st.status}</b>
        {st.status === "settled" && <span className="block text-[11px] text-stone-400">{st.settledAt ? new Date(st.settledAt).toLocaleString("fr-FR", { timeZone: "Africa/Casablanca" }) : ""}{st.reference ? " · réf. " + st.reference : ""}</span>}
      </span>
      <span className="font-bold">{madShort(st.amountCents)}</span>
      {st.status === "pending" && (
        <span className="flex gap-1.5 items-center">
          <input value={ref} onChange={(e) => setRef(e.target.value)} placeholder="Réf. virement (optionnel)" className={inputCls + " max-w-[180px] text-xs"} />
          <button disabled={busy} className="rounded-full bg-pine text-white px-4 py-1.5 text-xs font-bold disabled:opacity-40" onClick={async () => { setBusy(true); try { await act("admin:settle", { settlementId: st.id, reference: ref || undefined }); } catch {} setBusy(false); }}>Marquer réglé</button>
        </span>
      )}
    </div>
  );
}
function CodReconciliation({ codReport, paymentStatus, act }: { codReport: any; paymentStatus: any; act: (a: string, b?: any) => Promise<any> }) {
  if (!codReport) return null;
  const T = codReport.totals;
  const money = (c: number) => madShort(c || 0);
  return (
    <div className="rounded-3xl bg-white border border-line p-4 space-y-3">
      <h3 className="font-bold flex items-center gap-1"><Scale size={17} className="text-pine" /> Réconciliation COD — montants séparés</h3>
      {paymentStatus && <p className="text-xs rounded-xl bg-sand px-3 py-2 text-stone-600">Paiement en ligne : <b>{paymentStatus.configured ? paymentStatus.provider : "non activé (adapter non branché)"}</b> — mode actuel : {paymentStatus.mode}. Catch ne détient ni ne transfère de fonds clients sans approbation légale/prestataire.</p>}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-2 text-sm">
        {[
          ["Encaissé COD (total)", money(T.codCollectedCents)], ["Remis à Catch", money(T.codRemittedCents)],
          ["Reste à remettre", money(T.codOutstandingCents)], ["Valeur marchandises (payout base)", money(T.productCents)],
          ["Frais de livraison clients", money(T.deliveryCents)], ["Commissions plateforme", money(T.commissionCents)],
          ["Frais livreurs (courierFee)", money(T.courierFeeCents)], ["Payouts marchands dus", money(T.merchantPayoutCents)],
          ["Settlements réglés", money(codReport.settlements.settledCents) + " (" + codReport.settlements.settledCount + ")"],
        ].map(([l, v]) => <div key={l} className="rounded-2xl bg-sand/60 p-3"><p className="text-[11px] font-bold uppercase text-stone-400">{l}</p><p className="font-black mt-0.5">{v}</p></div>)}
      </div>
      {codReport.byCourier?.length > 0 && (
        <div>
          <p className="text-xs font-bold text-stone-500 mb-1">Solde par collecteur (livreurs indépendants / boutiques)</p>
          <div className="space-y-1 text-sm">
            {codReport.byCourier.map((r: any) => (
              <div key={r.key} className="flex flex-wrap justify-between gap-2 border-b border-line/60 py-1.5">
                <span>{r.type === "courier" ? "Livreur" : "Boutique"} · {r.label} <span className="text-stone-400 text-xs">({r.count} encaissement{r.count > 1 ? "s" : ""})</span></span>
                <span>Encaissé <b>{money(r.collectedCents)}</b> · remis <b>{money(r.remittedCents)}</b> · reste dû <b className={r.outstandingCents > 0 ? "text-red-600" : "text-pine"}>{money(r.outstandingCents)}</b></span>
              </div>
            ))}
          </div>
        </div>
      )}
      <div>
        <p className="text-xs font-bold text-stone-500 mb-1">Détail par paiement — enregistrer une remise COD</p>
        {codReport.detail?.length === 0 && <p className="text-sm text-stone-400">Aucun encaissement COD enregistré.</p>}
        <div className="space-y-1">
          {codReport.detail?.map((d: any) => <RemitRow key={d.paymentId} d={d} act={act} money={money} />)}
        </div>
      </div>
    </div>
  );
}
function RemitRow({ d, act, money }: { d: any; act: (a: string, b?: any) => Promise<any>; money: (c: number) => string }) {
  const [amt, setAmt] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const cents = Math.round(parseFloat((amt || "").replace(",", ".")) * 100);
  const remit = async () => {
    setBusy(true); setErr("");
    try { await act("cod:remit", { paymentId: d.paymentId, amountCents: cents }); }
    catch (e: any) { setErr(e.message); }
    setBusy(false);
  };
  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-line/60 py-1.5 text-sm">
      <span className="font-mono text-xs" dir="ltr">{d.orderCode}</span>
      <span className="text-stone-500">{d.merchantName}</span>
      <span>encaissé <b>{money(d.collectedCents)}</b> ({d.collectedByType === "courier" ? "livreur" : "boutique"}) · remis {money(d.remittedCents)} · <b className={d.outstandingCents > 0 ? "text-red-600" : "text-pine"}>reste {money(d.outstandingCents)}</b></span>
      {d.outstandingCents > 0 && (
        <span className="flex gap-1.5 items-center ms-auto">
          <input value={amt} onChange={(e) => setAmt(e.target.value)} inputMode="decimal" placeholder="MAD" className={inputCls + " max-w-[100px] text-xs"} aria-label="Montant remis en MAD" />
          <button disabled={busy || !(cents > 0)} onClick={() => void remit()} className="rounded-full bg-pine text-white px-3 py-1.5 text-xs font-bold disabled:opacity-40">Enregistrer la remise</button>
        </span>
      )}
      {err && <span className="text-red-600 text-xs font-bold w-full">{err}</span>}
    </div>
  );
}

function DeliveriesTab({ data }: any) {
  const [filter, setFilter] = useState("");
  const statuses = ["", "awaiting_courier", "awaiting_merchant", "courier_assigned", "picked_up", "in_transit", "failed", "delivered", "returned", "cancelled"];
  const list = (data.deliveries || []).filter((d: any) => !filter || d.status === filter);
  const DFR: Record<string, string> = { awaiting_courier: "En attente livreur", awaiting_merchant: "Boutique", courier_assigned: "Assignée", picked_up: "Enlevée", in_transit: "En transit", failed: "Échec", delivered: "Livrée", returned: "Retournée", cancelled: "Annulée", requested: "Demandée" };
  return (
    <div className="mt-5 space-y-4">
      <div className="flex flex-wrap gap-1.5">
        {statuses.map((st) => <button key={st || "all"} onClick={() => setFilter(st)} className={"rounded-full px-3 py-1.5 text-xs font-bold border " + (filter === st ? "bg-ink text-white border-ink" : "bg-white border-line")}>{st ? (DFR[st] || st) : "Toutes"}</button>)}
      </div>
      <div className="rounded-3xl bg-white border border-line p-4 overflow-x-auto">
        <table className="w-full text-sm min-w-[860px]"><thead><tr className="text-xs text-stone-400 border-b border-line"><th className="py-2 text-start">Commande</th><th className="text-start">Boutique</th><th className="text-start">Mode</th><th className="text-start">Livreur</th><th className="text-start">Statut</th><th className="text-start">Tentatives</th><th className="text-start">Échec / note</th><th className="text-start">Mise à jour</th></tr></thead>
          <tbody>{list.map((d: any) => { const o = (data.orders || []).find((x: any) => x.id === d.orderId); const m = (data.merchants || []).find((x: any) => x.id === d.merchantId); return (
            <tr key={d.id} className="border-b border-line/60"><td className="py-2 font-mono text-xs" dir="ltr">{o?.code || "—"}</td><td>{m?.name || "—"}</td><td className="text-xs">{d.provider}</td><td className="text-xs">{d.courierName || "—"}</td>
              <td><span className={"rounded-full px-2 py-0.5 text-[11px] font-bold " + (d.status === "failed" ? "bg-red-100 text-red-700" : d.status === "delivered" ? "bg-pine/15 text-pine" : "bg-sand")}>{DFR[d.status] || d.status}</span></td>
              <td>{d.attempts || 1}</td><td className="text-xs text-red-600 max-w-[220px] truncate">{d.failureReason || ""}</td>
              <td className="text-xs whitespace-nowrap">{d.updatedAt ? new Date(d.updatedAt).toLocaleString("fr-FR", { timeZone: "Africa/Casablanca" }) : "—"}</td></tr>); })}
          </tbody></table>
        {list.length === 0 && <p className="text-stone-400 text-sm py-3">Aucune livraison pour ce filtre.</p>}
      </div>
      <p className="text-[11px] text-stone-400">Supervision en lecture : les transitions restent réservées au livreur assigné et à l&rsquo;équipe de la boutique (OTP client requis). Total livraisons : {(data.deliveries || []).length} · échecs actifs : {(data.deliveries || []).filter((d: any) => d.status === "failed").length}.</p>
    </div>
  );
}

function AdminsTab({ data, act, meId, t }: any) {
  const [inv, setInv] = useState({ name: "", email: "", adminRole: "Analyst" });
  const [custom, setCustom] = useState(false);
  const [invPerms, setInvPerms] = useState<string[]>([...(ADMIN_ROLE_PERMS["Analyst"] || [])]);
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const sendInvite = async () => {
    setBusy(true);
    try {
      const r = await act("admin:inviteCreate", { ...inv, permissions: custom ? invPerms : undefined });
      if (r?.token) setToken(r.token);
    } catch { /* error shown by page banner */ }
    setBusy(false);
  };
  const DFR: Record<string, string> = { pending: "En attente", accepted: "Acceptée", revoked: "Révoquée", expired: "Expirée" };
  return (
    <div className="mt-5 space-y-4">
      <div className="rounded-2xl bg-sand p-4 text-xs text-stone-600">
        <b>Gouvernance (appliquée côté serveur) :</b> un administrateur ne peut gérer que des rangs inférieurs (Boss &gt; Super &gt; spécialistes), jamais son propre compte ; les rôles Boss/Super ne sont attribués que par un Boss Admin ; aucune permission accordée au-delà de celles que l&rsquo;accordant détient déjà ; le dernier Boss Admin actif est protégé (anti-verrouillage). Permissions vides = défauts du rôle. Toute action est inscrite dans le journal d&rsquo;audit append-only.
      </div>
      <div className="grid lg:grid-cols-2 gap-4 items-start">
        <div className="rounded-3xl bg-white border border-line p-5 space-y-3">
          <h3 className="font-bold">Administrateurs actuels</h3>
          {(data.users || []).map((a: any) => <AdminPermRow key={a.id} a={a} act={act} me={data} />)}
          {(data.users || []).length === 0 && <p className="text-stone-400 text-sm">Aucun administrateur visible avec vos permissions.</p>}
        </div>
        <div className="space-y-4">
          <div className="rounded-3xl bg-white border border-line p-5">
            <h3 className="font-bold">Inviter un administrateur</h3>
            <p className="text-[11px] text-stone-400 mt-0.5">Permission requise : admins.invite. L&rsquo;invité reçoit un token à usage unique (7 jours) pour définir son mot de passe — aucun compte admin public n&rsquo;est créé sans invitation.</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <input placeholder="Nom" className={inputCls} value={inv.name} onChange={(e) => setInv({ ...inv, name: e.target.value })} />
              <input placeholder="E-mail" className={inputCls} value={inv.email} onChange={(e) => setInv({ ...inv, email: e.target.value })} dir="ltr" />
            </div>
            <select className={inputCls + " mt-2"} value={inv.adminRole} onChange={(e) => { setInv({ ...inv, adminRole: e.target.value }); setInvPerms([...(ADMIN_ROLE_PERMS[e.target.value] || [])]); }}>{ADMIN_ROLES.map((r) => <option key={r}>{r}</option>)}</select>
            <label className="flex items-center gap-2 text-sm font-semibold mt-3"><input type="checkbox" checked={custom} onChange={(e) => setCustom(e.target.checked)} className="accent-[#0E5A46]" /> Permissions personnalisées (sinon : défauts du rôle)</label>
            {custom && <div className="flex flex-wrap gap-1.5 mt-2">{ADMIN_PERMISSIONS.map((p) => <label key={p} className="inline-flex items-center gap-1 text-[11px] font-semibold bg-sand rounded-full px-2 py-0.5 border border-line"><input type="checkbox" checked={invPerms.includes(p)} onChange={(e) => setInvPerms(e.target.checked ? [...invPerms, p] : invPerms.filter((x) => x !== p))} className="accent-[#0E5A46]" /><span className="font-mono">{p}</span></label>)}</div>}
            <button disabled={busy || !inv.email || !inv.name} onClick={() => void sendInvite()} className="mt-3 rounded-full bg-ink text-white px-5 py-2 text-sm font-bold disabled:opacity-40">Créer l&rsquo;invitation</button>
            {token && (
              <div className="mt-3 rounded-2xl bg-gold/15 border border-gold/40 p-3">
                <p className="text-xs font-bold text-yellow-900">Token d&rsquo;invitation (à transmettre à la personne invitée, visible une seule fois) :</p>
                <p className="font-mono text-xs break-all mt-1" dir="ltr">{token}</p>
                <p className="text-[11px] text-yellow-800 mt-1">La personne l&rsquo;utilise via l&rsquo;action « Accepter l&rsquo;invitation » avec son nom et son mot de passe. Valable 7 jours, usage unique.</p>
              </div>
            )}
          </div>
          <div className="rounded-3xl bg-white border border-line p-5">
            <h3 className="font-bold">Invitations</h3>
            <div className="mt-2 space-y-1.5">
              {(data.invitations || []).map((x: any) => (
                <div key={x.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-sand/70 px-3 py-2 text-sm">
                  <span><b>{x.name || x.email}</b> <span className="text-stone-400 text-xs" dir="ltr">{x.email}</span> <span className="rounded-full bg-white border border-line px-2 text-[10px] font-bold">{x.adminRole}</span> <span className="text-[11px] text-stone-500">invitée par {x.invitedByName} · expire {new Date(x.expiresAt).toLocaleDateString("fr-FR", { timeZone: "Africa/Casablanca" })}</span></span>
                  <span className="flex items-center gap-2">
                    <span className={"rounded-full px-2 text-[10px] font-bold " + (x.status === "pending" ? "bg-gold/30 text-yellow-800" : x.status === "accepted" ? "bg-pine/15 text-pine" : "bg-red-100 text-red-700")}>{DFR[x.status] || x.status}</span>
                    {x.status === "pending" && <button className="rounded-full border border-red-300 text-red-700 px-3 py-1 text-xs font-bold" onClick={() => act("admin:inviteRevoke", { invitationId: x.id })}>Révoquer</button>}
                  </span>
                </div>
              ))}
              {(data.invitations || []).length === 0 && <p className="text-stone-400 text-sm">Aucune invitation.</p>}
            </div>
          </div>
        </div>
      </div>
      <div className="rounded-3xl bg-white border border-line p-4 overflow-x-auto">
        <h3 className="font-bold mb-2">Matrice des rôles (8 rôles officiels)</h3>
        <table className="w-full text-xs min-w-[900px]">
          <thead><tr className="border-b border-line"><th className="py-2 text-start pe-2">Rôle</th>{ADMIN_PERMISSIONS.map((p) => <th key={p} className="py-2 px-1 font-mono font-normal text-stone-400" title={p}>{p.split(".")[0].slice(0, 4)}.{p.split(".")[1]?.slice(0, 3)}</th>)}</tr></thead>
          <tbody>{ADMIN_ROLES.map((r) => (
            <tr key={r} className="border-b border-line/60"><td className="py-1.5 pe-2 font-bold whitespace-nowrap">{r}</td>{ADMIN_PERMISSIONS.map((p) => <td key={p} className="text-center px-1">{(ADMIN_ROLE_PERMS[r] || []).includes(p) ? <span className="text-pine font-black">✓</span> : <span className="text-stone-300">·</span>}</td>)}</tr>
          ))}</tbody>
        </table>
        <p className="text-[11px] text-stone-400 mt-2">Boss Admin et Super Admin détiennent toutes les permissions ; ils se distinguent par la gouvernance (seul le Boss attribue les rôles Boss/Super et gère les Supers).</p>
      </div>
    </div>
  );
}

function MerchantPlanRow({ mm, plans, act }: { mm: any; plans: any[]; act: (a: string, b?: any) => Promise<any> }) {
  const [planId, setPlanId] = useState(mm.subscriptionPlanId || "");
  const [status, setStatus] = useState(mm.subscriptionStatus && mm.subscriptionStatus !== "none" ? mm.subscriptionStatus : "trial");
  return (
    <div className="flex flex-wrap items-center gap-2 py-1.5 border-b border-line/60 text-sm">
      <span className="font-semibold flex-1 min-w-[140px]">{mm.name}</span>
      <select value={planId} onChange={(e) => setPlanId(e.target.value)} className="rounded-full border border-line bg-white px-2 py-1 text-xs font-bold">
        <option value="">Aucun plan</option>
        {plans.map((pl: any) => <option key={pl.id} value={pl.id}>{pl.name}</option>)}
      </select>
      <select value={status} onChange={(e) => setStatus(e.target.value)} className="rounded-full border border-line bg-white px-2 py-1 text-xs font-bold">
        <option value="trial">trial</option><option value="comped">comped (offert)</option><option value="active">active (affichage)</option>
      </select>
      <button onClick={() => void act("admin:merchantPlan", { merchantId: mm.id, planId: planId || null, status })} className="rounded-full bg-pine text-white px-3 py-1 text-xs font-bold">Appliquer</button>
      <span className="text-[11px] text-stone-400">actuel : {mm.subscriptionPlanId ? (plans.find((x: any) => x.id === mm.subscriptionPlanId)?.name || "?") + " · " + (mm.subscriptionStatus || "") : "—"}</span>
    </div>
  );
}

/* ================= Catalogue & légal (catégories, pages légales, avis) ================= */

function CatalogTab({ data, act, canEdit, canModerate }: any) {
  return (
    <div className="mt-5 space-y-4">
      <CategoriesManager data={data} act={act} canEdit={canEdit} />
      <ReviewsModeration data={data} act={act} canModerate={canModerate} />
      <LegalManager data={data} act={act} canEdit={canEdit} />
    </div>
  );
}

type CatForm = { id?: string; nameFr: string; nameEn: string; nameAr: string; slug: string; parentId: string; icon: string; image: string; descFr: string; descEn: string; descAr: string; seoTitleFr: string; seoDescFr: string; active: boolean };
const emptyCat: CatForm = { nameFr: "", nameEn: "", nameAr: "", slug: "", parentId: "", icon: "•", image: "", descFr: "", descEn: "", descAr: "", seoTitleFr: "", seoDescFr: "", active: true };

function CategoriesManager({ data, act, canEdit }: any) {
  const [f, setF] = useState<CatForm>(emptyCat);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const cats: any[] = data.categories || [];
  const parents = cats.filter((c) => !c.parentId);
  const countOf = (id: string) => (data.products || []).filter((p: any) => p.categoryId === id).length;
  const set = (k: keyof CatForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.value });
  const edit = (c: any) => {
    setEditing(true);
    setF({ id: c.id, nameFr: c.name?.fr || "", nameEn: c.name?.en || "", nameAr: c.name?.ar || "", slug: c.slug || "", parentId: c.parentId || "", icon: c.icon || "•", image: c.image || "", descFr: c.description?.fr || "", descEn: c.description?.en || "", descAr: c.description?.ar || "", seoTitleFr: c.seoTitle?.fr || "", seoDescFr: c.seoDescription?.fr || "", active: c.active !== false });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const save = async () => {
    setBusy(true);
    const r = await act("admin:categorySave", {
      id: f.id, nameFr: f.nameFr, nameEn: f.nameEn, nameAr: f.nameAr, slug: f.slug, parentId: f.parentId || undefined, icon: f.icon, image: f.image || undefined,
      description: f.descFr || f.descEn || f.descAr ? { fr: f.descFr, en: f.descEn, ar: f.descAr } : undefined,
      seoTitle: f.seoTitleFr ? { fr: f.seoTitleFr } : undefined, seoDescription: f.seoDescFr ? { fr: f.seoDescFr } : undefined, active: f.active,
    });
    setBusy(false);
    if (r) { setF(emptyCat); setEditing(false); }
  };
  const uploadImg = async (file: File) => {
    try {
      const fd = new FormData(); fd.append("file", file);
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || "Envoi impossible.");
      setF((prev) => ({ ...prev, image: d.url }));
    } catch {}
  };
  const Row = ({ c, child }: any) => (
    <div className={"flex flex-wrap items-center gap-2 py-2 border-b border-line/70 " + (child ? "ps-8" : "")}>
      {c.image ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={c.image} alt="" className="h-9 w-9 rounded-xl object-cover border border-line" /> : <span className="text-xl w-9 text-center" aria-hidden>{c.icon}</span>}
      <div className="flex-1 min-w-40">
        <b className="text-sm">{c.name.fr}</b>
        <p className="text-[11px] text-stone-400"><span className="font-mono" dir="ltr">{c.slug}</span> · {c.name.en} · {c.name.ar} · {countOf(c.id)} produit(s)</p>
      </div>
      <span className={"chip " + (c.active === false ? "bg-red-100 text-red-700" : "bg-pine/10 text-pine")}>{c.active === false ? "inactive" : "active"}</span>
      {canEdit && <button className="text-xs font-bold text-pine hover:underline" onClick={() => edit(c)}>Modifier</button>}
      {canEdit && <button className="text-xs font-bold text-red-600 hover:underline" onClick={() => { if (window.confirm("Supprimer la catégorie « " + c.name.fr + " » ? (bloqué si produits/sous-catégories liés)")) void act("admin:categoryDelete", { id: c.id }); }}>Supprimer</button>}
    </div>
  );
  return (
    <section className="rounded-3xl bg-white border border-line shadow-card p-4 sm:p-5">
      <h2 className="font-display text-xl font-black">Catégories & sous-catégories</h2>
      <p className="text-xs text-stone-500 mt-0.5">Profondeur maximale : 1 niveau de sous-catégorie. Slugs uniques (URLs propres, ex. <span className="font-mono" dir="ltr">/shop?category=…</span>). Les catégories inactives disparaissent de la boutique.</p>
      <div className="mt-3">
        {parents.map((c: any) => (
          <div key={c.id}><Row c={c} />{cats.filter((s: any) => s.parentId === c.id).map((s: any) => <Row key={s.id} c={s} child />)}</div>
        ))}
        {cats.length === 0 && <p className="text-stone-400 text-sm py-3">Aucune catégorie.</p>}
      </div>
      {canEdit ? (
        <div className="mt-4 rounded-2xl bg-cream/60 border border-line p-4">
          <b className="text-sm">{editing ? "Modifier la catégorie" : "Nouvelle catégorie"}</b>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Nom FR *"><input className={inputCls} value={f.nameFr} onChange={set("nameFr")} /></Field>
            <Field label="Nom EN"><input className={inputCls} value={f.nameEn} onChange={set("nameEn")} /></Field>
            <Field label="Nom AR"><input className={inputCls} value={f.nameAr} onChange={set("nameAr")} dir="rtl" /></Field>
            <Field label="Slug (vide = auto)"><input className={inputCls + " font-mono"} value={f.slug} onChange={set("slug")} dir="ltr" placeholder="electronique-audio" /></Field>
            <Field label="Catégorie parente">
              <select className={inputCls} value={f.parentId} onChange={set("parentId")}>
                <option value="">— principale —</option>
                {parents.filter((c: any) => c.id !== f.id).map((c: any) => <option key={c.id} value={c.id}>{c.name.fr}</option>)}
              </select>
            </Field>
            <Field label="Icône (emoji)"><input className={inputCls} value={f.icon} onChange={set("icon")} maxLength={8} /></Field>
            <div className="lg:col-span-2"><Field label="Image (URL ou téléversement)">
              <span className="flex gap-2 items-center">
                <input className={inputCls + " flex-1"} value={f.image} onChange={set("image")} dir="ltr" placeholder="https://…" />
                <label className="btn-ghost btn-sm cursor-pointer shrink-0">Téléverser<input type="file" accept="image/*" className="sr-only" onChange={(e) => { const fl = e.target.files?.[0]; if (fl) void uploadImg(fl); e.target.value = ""; }} /></label>
              </span>
            </Field></div>
            <label className="flex items-center gap-2 text-sm font-bold pt-6"><input type="checkbox" checked={f.active} onChange={set("active")} className="h-4 w-4 accent-pine" /> Active (visible en boutique)</label>
            <Field label="Description FR"><textarea rows={2} className={inputCls} value={f.descFr} onChange={set("descFr")} /></Field>
            <Field label="Description EN"><textarea rows={2} className={inputCls} value={f.descEn} onChange={set("descEn")} /></Field>
            <Field label="Description AR"><textarea rows={2} className={inputCls} value={f.descAr} onChange={set("descAr")} dir="rtl" /></Field>
            <Field label="Titre SEO (FR)"><input className={inputCls} value={f.seoTitleFr} onChange={set("seoTitleFr")} /></Field>
            <div className="lg:col-span-2"><Field label="Meta description SEO (FR)"><input className={inputCls} value={f.seoDescFr} onChange={set("seoDescFr")} /></Field></div>
          </div>
          <div className="mt-3 flex gap-2">
            <button disabled={busy || !f.nameFr.trim()} onClick={() => void save()} className="btn-primary btn-sm disabled:opacity-40">{busy ? "Enregistrement…" : editing ? "Enregistrer" : "+ Créer"}</button>
            {editing && <button onClick={() => { setF(emptyCat); setEditing(false); }} className="btn-ghost btn-sm">Annuler</button>}
          </div>
        </div>
      ) : <p className="mt-3 text-xs text-stone-400">Permission settings.edit requise pour modifier les catégories.</p>}
    </section>
  );
}

function ReviewsModeration({ data, act, canModerate }: any) {
  const [filter, setFilter] = useState("all");
  const reviews: any[] = (data.reviews || []).filter((r: any) => filter === "all" || (r.status || "visible") === filter);
  const prodName = (id: string) => (data.products || []).find((p: any) => p.id === id)?.name || id.slice(0, 8) + "…";
  if (!canModerate) return null;
  return (
    <section className="rounded-3xl bg-white border border-line shadow-card p-4 sm:p-5">
      <h2 className="font-display text-xl font-black">Modération des avis</h2>
      <p className="text-xs text-stone-500 mt-0.5">
        Les marchands ne peuvent ni modifier ni supprimer un avis — ils peuvent seulement y répondre. Masquer/retirer conserve l&rsquo;historique (statut, modérateur, note) et recalcule la note du produit.
        {data.reviewOpenReports > 0 && <> <b className="text-clay">{data.reviewOpenReports} signalement(s) ouvert(s) au total.</b></>}
      </p>
      <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Filtre statut">
        {[["all", "Tous"], ["visible", "Visibles"], ["hidden", "Masqués"], ["removed", "Retirés"]].map(([v, l]) => (
          <button key={v} aria-pressed={filter === v} onClick={() => setFilter(v)} className={"chip transition " + (filter === v ? "bg-ink text-white" : "bg-sand text-stone-600 hover:bg-pine/10")}>{l}</button>
        ))}
      </div>
      <div className="mt-3 space-y-2">
        {reviews.map((r: any) => <ReviewAdminRow key={r.id} r={r} act={act} productName={prodName(r.productId)} />)}
        {reviews.length === 0 && <p className="text-stone-400 text-sm py-2">Aucun avis dans ce filtre.</p>}
      </div>
    </section>
  );
}

function ReviewAdminRow({ r, act, productName }: any) {
  const [note, setNote] = useState("");
  const status = r.status || "visible";
  return (
    <div className="rounded-2xl border border-line p-3 bg-cream/40">
      <div className="flex flex-wrap items-center gap-2">
        <b className="text-sm">{productName}</b>
        <span className="text-gold" aria-label={r.rating + "/5"}>{"★".repeat(r.rating)}{"☆".repeat(5 - r.rating)}</span>
        <span className={"chip " + (status === "visible" ? "bg-pine/10 text-pine" : status === "hidden" ? "bg-yellow-100 text-yellow-900" : "bg-red-100 text-red-700")}>{status}</span>
        {r.verifiedPurchase && <span className="chip bg-pine/10 text-pine border border-pine/20">✓ achat vérifié</span>}
        {r.variantName && <span className="chip bg-sand text-stone-600">{r.variantName}</span>}
        <span className="text-[11px] text-stone-400 ms-auto">{r.name} · {new Date(r.createdAt).toLocaleDateString()}</span>
      </div>
      <p className="text-sm mt-1">{r.comment || "—"}</p>
      {!!r.images?.length && <p className="text-[11px] text-stone-400">{r.images.length} photo(s) client</p>}
      {r.merchantResponse && <p className="text-xs mt-1 bg-white border border-line rounded-xl px-2.5 py-1.5"><b className="text-pine">Marchand :</b> {r.merchantResponse.body}</p>}
      {r.moderationNote && <p className="text-[11px] text-stone-400 mt-1">Note de modération : {r.moderationNote} ({r.moderatedAt ? new Date(r.moderatedAt).toLocaleString() : ""})</p>}
      <div className="mt-2 flex flex-wrap gap-1.5 items-center">
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note de modération (optionnel)…" className="rounded-full border border-line px-3 py-1.5 text-xs flex-1 min-w-44 bg-white" aria-label="Note de modération" />
        {status !== "visible" && <button className="btn-primary btn-sm" onClick={() => act("admin:reviewModerate", { reviewId: r.id, op: "restore", note })}>Restaurer</button>}
        {status === "visible" && <button className="btn-gold btn-sm" onClick={() => act("admin:reviewModerate", { reviewId: r.id, op: "hide", note })}>Masquer</button>}
        {status !== "removed" && <button className="btn-danger btn-sm" onClick={() => { if (window.confirm("Retirer définitivement cet avis ? L'historique de modération est conservé.")) void act("admin:reviewModerate", { reviewId: r.id, op: "remove", note }); }}>Retirer</button>}
      </div>
    </div>
  );
}

type LegalForm = { slug: string; titleFr: string; titleEn: string; titleAr: string; summaryFr: string; bodyFr: string; bodyEn: string; bodyAr: string; status: string; reviewStatus: string; validationNotes: string };
const emptyLegal: LegalForm = { slug: "", titleFr: "", titleEn: "", titleAr: "", summaryFr: "", bodyFr: "", bodyEn: "", bodyAr: "", status: "published", reviewStatus: "pending", validationNotes: "" };

function LegalManager({ data, act, canEdit }: any) {
  const [f, setF] = useState<LegalForm>(emptyLegal);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const pages: any[] = data.legalPages || [];
  const set = (k: keyof LegalForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const edit = (l: any) => {
    setEditing(true);
    setF({ slug: l.slug, titleFr: l.title?.fr || "", titleEn: l.title?.en || "", titleAr: l.title?.ar || "", summaryFr: l.summary?.fr || "", bodyFr: l.body?.fr || "", bodyEn: l.body?.en || "", bodyAr: l.body?.ar || "", status: l.status, reviewStatus: l.reviewStatus || "pending", validationNotes: l.validationNotes || "" });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const save = async () => {
    setBusy(true);
    const r = await act("admin:legalSave", { ...f });
    setBusy(false);
    if (r) { setF(emptyLegal); setEditing(false); }
  };
  return (
    <section className="rounded-3xl bg-white border border-line shadow-card p-4 sm:p-5">
      <h2 className="font-display text-xl font-black flex items-center gap-2"><Scale size={19} className="text-pine" /> Pages légales & centre de confiance</h2>
      <p className="text-xs text-stone-500 mt-0.5">Éditables ici sans déploiement (versions conservées). <b>Ne publiez aucune affirmation de conformité</b> tant que le conseil juridique marocain n&rsquo;a pas validé : gardez « en attente » et utilisez les notes de validation pour lister les points à faire valider.</p>
      <div className="mt-3 space-y-1.5">
        {pages.map((l: any) => (
          <div key={l.slug} className="flex flex-wrap items-center gap-2 rounded-2xl border border-line px-3 py-2 bg-cream/40">
            <b className="text-sm flex-1 min-w-44">{l.title.fr}<span className="block text-[11px] font-mono font-normal text-stone-400" dir="ltr">/legal/{l.slug}</span></b>
            <span className={"chip " + (l.status === "published" ? "bg-pine/10 text-pine" : "bg-sand text-stone-500")}>{l.status === "published" ? "publiée" : "brouillon"}</span>
            <span className={"chip " + (l.reviewStatus === "validated" ? "bg-pine text-white" : "bg-gold/25 text-yellow-900 border border-gold/50")}>{l.reviewStatus === "validated" ? "validée (conseil)" : "relecture juridique en attente"}</span>
            <span className="text-[11px] text-stone-400">maj {new Date(l.updatedAt).toLocaleDateString()} · {l.updatedBy} · {(l.revisions || []).length} révis.</span>
            {l.status === "published" && <Link href={"/legal/" + l.slug} className="text-xs font-bold text-pine hover:underline">Voir</Link>}
            {canEdit && <button className="text-xs font-bold text-pine hover:underline" onClick={() => edit(l)}>Modifier</button>}
          </div>
        ))}
        {pages.length === 0 && <p className="text-stone-400 text-sm py-2">Aucune page légale.</p>}
      </div>
      {canEdit ? (
        <div className="mt-4 rounded-2xl bg-cream/60 border border-line p-4">
          <b className="text-sm">{editing ? "Modifier la page" : "Nouvelle page légale"}</b>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Slug (URL) *"><input className={inputCls + " font-mono"} value={f.slug} onChange={set("slug")} dir="ltr" disabled={editing} placeholder="conditions-generales" /></Field>
            <Field label="Statut"><select className={inputCls} value={f.status} onChange={set("status")}><option value="published">Publiée</option><option value="draft">Brouillon</option></select></Field>
            <Field label="Revue juridique"><select className={inputCls} value={f.reviewStatus} onChange={set("reviewStatus")}><option value="pending">En attente de relecture (conseil marocain)</option><option value="validated">Validée par le conseil</option></select></Field>
            <Field label="Titre FR *"><input className={inputCls} value={f.titleFr} onChange={set("titleFr")} /></Field>
            <Field label="Titre EN"><input className={inputCls} value={f.titleEn} onChange={set("titleEn")} /></Field>
            <Field label="Titre AR"><input className={inputCls} value={f.titleAr} onChange={set("titleAr")} dir="rtl" /></Field>
          </div>
          <div className="mt-3"><Field label="Résumé FR (optionnel)"><input className={inputCls} value={f.summaryFr} onChange={set("summaryFr")} /></Field></div>
          <p className="mt-3 text-[11px] text-stone-400">Format : « ## Titre de section » pour les intertitres, « - … » pour les listes, « 1. … » pour les listes numérotées, lignes vides entre paragraphes. Aucun HTML brut.</p>
          <div className="mt-2 grid gap-3 lg:grid-cols-3">
            <Field label="Contenu FR *"><textarea rows={12} className={inputCls + " font-mono text-xs"} value={f.bodyFr} onChange={set("bodyFr")} /></Field>
            <Field label="Contenu EN"><textarea rows={12} className={inputCls + " font-mono text-xs"} value={f.bodyEn} onChange={set("bodyEn")} /></Field>
            <Field label="Contenu AR"><textarea rows={12} className={inputCls + " font-mono text-xs"} value={f.bodyAr} onChange={set("bodyAr")} dir="rtl" /></Field>
          </div>
          <div className="mt-3 rounded-2xl border border-gold/60 bg-gold/10 p-3">
            <Field label="Notes de validation — ADMIN UNIQUEMENT (jamais publiées) : points à faire valider par le conseil (CNDP/Loi 09-08, CGV, RC/IF, licences…)">
              <textarea rows={3} className={inputCls} value={f.validationNotes} onChange={set("validationNotes")} placeholder="Ex. : valider la clause de responsabilité Catch/marchand ; confirmer le délai de rétractation applicable aux produits alimentaires…" />
            </Field>
          </div>
          <div className="mt-3 flex gap-2">
            <button disabled={busy || !f.slug.trim() || !f.titleFr.trim() || !f.bodyFr.trim()} onClick={() => void save()} className="btn-primary btn-sm disabled:opacity-40">{busy ? "Enregistrement…" : editing ? "Enregistrer (nouvelle révision)" : "+ Créer la page"}</button>
            {editing && <button onClick={() => { setF(emptyLegal); setEditing(false); }} className="btn-ghost btn-sm">Annuler</button>}
          </div>
        </div>
      ) : <p className="mt-3 text-xs text-stone-400">Permission settings.edit requise pour éditer les pages légales.</p>}
    </section>
  );
}
