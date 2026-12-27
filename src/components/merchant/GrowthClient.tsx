"use client";
import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { QrCode, Link2, Megaphone, TrendingUp, Boxes, Tag, Crown, Lock, Copy, Check } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { Field, inputCls } from "@/components/ui";
import { madShort } from "@/lib/logic";

function CopyBtn({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return <button onClick={() => { void navigator.clipboard?.writeText(text); setDone(true); setTimeout(() => setDone(false), 1500); }} className="inline-flex items-center gap-1 rounded-full bg-white border border-line px-3 py-1.5 text-xs font-bold">{done ? <Check size={13} className="text-pine" /> : <Copy size={13} />} {done ? "Copié" : "Copier le lien"}</button>;
}

export default function GrowthClient({ base, storeQr, campaigns, initialData }: { base: string; storeQr: { url: string; img: string; code: string }; campaigns: any[]; initialData: { products: { id: string; name: string }[] } }) {
  const { api } = useApp();
  const router = useRouter();
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState("");
  const [campName, setCampName] = useState("");
  const [campChannel, setCampChannel] = useState("");
  const [promo, setPromo] = useState({ name: "", kind: "percent", value: "10", scope: "store", productId: "", code: "", endsAt: "", usageLimit: "" });
  const [createdCode, setCreatedCode] = useState("");
  const load = async () => { try { setData(await api("merchant:growthOverview", {}, "GET")); } catch (e: any) { setError(e.message); } };
  useEffect(() => { void load(); }, []); // eslint-disable-line
  const act = async (fn: () => Promise<any>) => { setError(""); try { await fn(); await load(); router.refresh(); } catch (e: any) { setError(e.message); } };
  const card = "rounded-3xl bg-white border border-line shadow-card p-5";
  const h3 = "font-bold flex items-center gap-1.5 mb-2";
  return (
    <div className="space-y-4">
      {error && <p className="rounded-xl bg-red-50 border border-red-200 text-red-700 p-3 text-sm font-semibold">{error}</p>}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className={card}>
          <h3 className={h3}><QrCode size={17} className="text-pine" /> QR de la boutique (permanent)</h3>
          <div className="flex flex-wrap gap-4 items-start">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={storeQr.img} alt="QR boutique" className="h-36 w-36 rounded-2xl border border-line" />
            <div className="text-sm space-y-2 flex-1 min-w-[200px]">
              <p className="font-mono text-xs break-all" dir="ltr">{storeQr.url}</p>
              <CopyBtn text={storeQr.url} />
              <p className="text-xs text-stone-500">Code boutique <b className="font-mono">{storeQr.code}</b> — chaque scan est enregistré et les commandes qui suivent vous sont attribuées (QR).</p>
              <p className="text-xs text-stone-500">Lien boutique partageable : <span className="font-mono break-all" dir="ltr">{base}/store/{data?.store?.slug || ""}</span></p>
            </div>
          </div>
        </section>
        <section className={card}>
          <h3 className={h3}><Crown size={17} className="text-gold" /> Catch Max</h3>
          {!data ? <p className="text-sm text-stone-400">Chargement…</p> : data.plan ? (
            <div className="text-sm space-y-1.5">
              <p>Plan : <b>{data.plan.name}</b> <span className="text-xs text-stone-400">· statut {data.planStatus} · facturation non activée (aucun prélèvement)</span></p>
              <ul className="space-y-1">
                {(["promotions.unlimited", "analytics.advanced", "sponsored.eligible", "commission.reduced"] as const).map((k) => (
                  <li key={k} className="flex items-center gap-1.5 text-xs"><Check size={13} className={data.entitlements.includes(k) ? "text-pine" : "text-stone-300"} /><span className={data.entitlements.includes(k) ? "font-semibold" : "text-stone-400"}>{k}</span></li>
                ))}
              </ul>
              <p className="text-[11px] text-stone-400">Les plans sont configurés par Catch (prix indicatif, facturation désactivée tant que les règles de paiement ne sont pas définies).</p>
            </div>
          ) : (
            <div className="text-sm space-y-1.5">
              <p>Plan actuel : <b>Starter (gratuit)</b> — 1 promotion active, analytics de base.</p>
              <p className="text-xs text-stone-500">Catch Max débloque promotions illimitées, analytics avancées (stock), éligibilité sponsorisée et commission réduite. Demandez la activation à l&rsquo;administration Catch — aucun abonnement payant n&rsquo;est prélevé à ce stade.</p>
            </div>
          )}
        </section>
      </div>

      <section className={card}>
        <h3 className={h3}><Megaphone size={17} className="text-pine" /> Campagnes QR & liens</h3>
        <div className="flex flex-wrap gap-2 mb-3">
          <input value={campName} onChange={(e) => setCampName(e.target.value)} placeholder="Nom (ex. Flyer été, Instagram…)" className={inputCls + " flex-1 min-w-[180px]"} />
          <input value={campChannel} onChange={(e) => setCampChannel(e.target.value)} placeholder="Canal (flyer, insta…)" className={inputCls + " max-w-[180px]"} />
          <button disabled={!campName.trim()} onClick={() => void act(async () => { const r = await api("merchant:campaignSave", { name: campName, channel: campChannel }); setCreatedCode(r.campaign?.code || ""); setCampName(""); setCampChannel(""); })} className="rounded-full bg-pine text-white px-5 py-2.5 text-sm font-bold disabled:opacity-40">Créer la campagne</button>
        </div>
        {createdCode && <p className="text-xs font-bold text-pine mb-2">Nouveau code campagne : <span className="font-mono">{createdCode}</span> — QR : {base}/s/{createdCode} · lien : {base}/store/{data?.store?.slug || ""}?c={createdCode}</p>}
        <div className="grid gap-3 sm:grid-cols-2">
          {campaigns.map((c: any) => {
            const st = (data?.campaigns || []).find((x: any) => x.id === c.id);
            return (
              <div key={c.id} className="rounded-2xl bg-sand/60 p-3 flex gap-3 items-start">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={c.qrImg} alt={"QR " + c.name} className="h-24 w-24 rounded-xl border border-line bg-white" />
                <div className="text-xs space-y-1 flex-1">
                  <p className="font-bold text-sm">{c.name} <span className="font-mono text-stone-400">{c.code}</span> {!c.active && <span className="text-red-600">(inactive)</span>}</p>
                  <p className="text-stone-500">{c.channel || "—"} · scans {st?.scans ?? 0} · visites lien {st?.visits ?? 0} · commandes attribuées {st?.attributedOrders ?? 0} · revenu {madShort(st?.attributedRevenueCents || 0)}</p>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <CopyBtn text={`${base}/s/${c.code}`} />
                    <CopyBtn text={`${base}/store/${data?.store?.slug || ""}?c=${c.code}`} />
                    <button onClick={() => void act(() => api("merchant:campaignSave", { id: c.id, active: !c.active }))} className="rounded-full bg-white border border-line px-3 py-1.5 text-xs font-bold">{c.active ? "Désactiver" : "Réactiver"}</button>
                  </div>
                </div>
              </div>
            );
          })}
          {campaigns.length === 0 && <p className="text-sm text-stone-400">Aucune campagne pour le moment. Créez-en une pour suivre vos flyers, vitrines et réseaux sociaux séparément.</p>}
        </div>
      </section>

      <section className={card}>
        <h3 className={h3}><Tag size={17} className="text-pine" /> Promotions (financées par la boutique)</h3>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2 mb-2">
          <Field label="Nom"><input value={promo.name} onChange={(e) => setPromo({ ...promo, name: e.target.value })} className={inputCls} placeholder="Soldes été" /></Field>
          <Field label="Type"><select value={promo.kind} onChange={(e) => setPromo({ ...promo, kind: e.target.value })} className={inputCls}><option value="percent">% de remise</option><option value="fixed">Montant fixe (MAD)</option></select></Field>
          <Field label={promo.kind === "percent" ? "Pourcentage (%)" : "Montant (MAD)"}><input value={promo.value} onChange={(e) => setPromo({ ...promo, value: e.target.value })} inputMode="decimal" className={inputCls} /></Field>
          <Field label="Portée"><select value={promo.scope} onChange={(e) => setPromo({ ...promo, scope: e.target.value })} className={inputCls}><option value="store">Toute la boutique</option><option value="product">Un produit</option></select></Field>
          {promo.scope === "product" && <Field label="Produit"><select value={promo.productId} onChange={(e) => setPromo({ ...promo, productId: e.target.value })} className={inputCls}><option value="">Choisir…</option>{initialData.products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>}
          <Field label="Code (optionnel)"><input value={promo.code} onChange={(e) => setPromo({ ...promo, code: e.target.value.toUpperCase() })} className={inputCls + " font-mono uppercase"} placeholder="Vide = automatique" /></Field>
          <Field label="Fin le"><input type="date" value={promo.endsAt} onChange={(e) => setPromo({ ...promo, endsAt: e.target.value })} className={inputCls} /></Field>
          <Field label="Limite d'utilisations"><input value={promo.usageLimit} onChange={(e) => setPromo({ ...promo, usageLimit: e.target.value })} inputMode="numeric" className={inputCls} placeholder="∞" /></Field>
        </div>
        <button disabled={!promo.name.trim()} onClick={() => void act(async () => {
          await api("merchant:promotionSave", {
            name: promo.name, kind: promo.kind, value: promo.kind === "fixed" ? Math.round(parseFloat(promo.value || "0") * 100) : Number(promo.value),
            scope: promo.scope, productId: promo.scope === "product" ? promo.productId : undefined,
            code: promo.code.trim() || null, endsAt: promo.endsAt ? new Date(promo.endsAt + "T23:59:59").toISOString() : undefined,
            usageLimit: promo.usageLimit ? Number(promo.usageLimit) : null,
          });
          setPromo({ name: "", kind: "percent", value: "10", scope: "store", productId: "", code: "", endsAt: "", usageLimit: "" });
        })} className="rounded-full bg-pine text-white px-5 py-2.5 text-sm font-bold disabled:opacity-40">Créer la promotion</button>
        <div className="mt-3 space-y-1.5">
          {(data?.promotions || []).map((pr: any) => (
            <div key={pr.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-sand/70 px-3 py-2 text-sm">
              <span><b>{pr.name}</b> · {pr.kind === "percent" ? pr.value + " %" : madShort(pr.value)} · {pr.scope === "store" ? "boutique" : "produit"} {pr.code ? <span className="font-mono font-bold">[{pr.code}]</span> : <span className="text-stone-400">(auto)</span>} · jusqu&rsquo;au {new Date(pr.endsAt).toLocaleDateString("fr-FR", { timeZone: "Africa/Casablanca" })} · usages {pr.usageCount}{pr.usageLimit ? "/" + pr.usageLimit : ""}</span>
              <button onClick={() => void act(() => api("merchant:promotionToggle", { id: pr.id, active: !pr.active }))} className={"rounded-full px-3 py-1 text-xs font-bold " + (pr.active ? "border border-red-300 text-red-700 bg-white" : "bg-pine text-white")}>{pr.active ? "Désactiver" : "Activer"}</button>
            </div>
          ))}
          {data && (data.promotions || []).length === 0 && <p className="text-sm text-stone-400">Aucune promotion.</p>}
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className={card}>
          <h3 className={h3}><TrendingUp size={17} className="text-pine" /> Performance produits (30 jours)</h3>
          {!data ? <p className="text-sm text-stone-400">Chargement…</p> : (
            <div className="overflow-x-auto"><table className="w-full text-sm min-w-[420px]"><thead><tr className="text-xs text-stone-400 border-b border-line"><th className="py-1.5 text-start">Produit</th><th className="text-start">Vues</th><th className="text-start">Vendues</th><th className="text-start">Revenu</th><th className="text-start">Conv.</th></tr></thead>
              <tbody>{data.productsPerf.map((r: any) => <tr key={r.productId} className="border-b border-line/60"><td className="py-1.5 font-semibold">{r.name}</td><td>{r.views30}</td><td>{r.unitsSold}</td><td><b>{madShort(r.revenueCents)}</b></td><td>{r.conversionPct} %</td></tr>)}</tbody></table></div>
          )}
          <p className="text-[11px] text-stone-400 mt-2">Vues = événements réels; vendues/revenu = commandes livrées uniquement.</p>
        </section>
        <section className={card}>
          <h3 className={h3}><Boxes size={17} className="text-pine" /> Performance stock</h3>
          {!data ? <p className="text-sm text-stone-400">Chargement…</p> : data.stockLocked ? (
            <p className="text-sm text-stone-500 flex items-start gap-1.5"><Lock size={15} className="mt-0.5 shrink-0 text-stone-400" /> L&rsquo;analyse de rotation de stock (écoulement %, jours de stock restants, ruptures) requiert l&rsquo;entitlement <b>analytics.advanced</b> (Catch Max). Demandez l&rsquo;activation à l&rsquo;administration Catch.</p>
          ) : (
            <div className="overflow-x-auto"><table className="w-full text-sm min-w-[460px]"><thead><tr className="text-xs text-stone-400 border-b border-line"><th className="py-1.5 text-start">Produit</th><th className="text-start">Stock</th><th className="text-start">Vendu 30 j</th><th className="text-start">Écoulé</th><th className="text-start">Jours restants</th><th className="text-start">Ruptures</th></tr></thead>
              <tbody>{data.stockPerf.map((r: any) => <tr key={r.productId} className="border-b border-line/60"><td className="py-1.5 font-semibold">{r.name}</td><td>{r.stockNow}</td><td>{r.sold30}</td><td>{r.sellThroughPct} %</td><td>{r.daysLeft ?? "—"}</td><td className={r.stockouts30 ? "text-red-600 font-bold" : ""}>{r.stockouts30}</td></tr>)}</tbody></table></div>
          )}
        </section>
      </div>
    </div>
  );
}
