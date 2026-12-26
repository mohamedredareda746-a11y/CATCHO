"use client";
import React, { useState } from "react";
import Link from "next/link";
import { ShieldCheck, Store, QrCode, Truck, Banknote } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { Field, inputCls, sellerTypeLabel } from "@/components/ui";

export default function SellPage() {
  const { t, api, user, lang } = useApp();
  const [f, setF] = useState({ name: "", type: "physical_store", category: "", description: "", city: "Tanger", district: "", address: "", phone: "", openingHours: "", returnPolicy: "" });
  const [methods, setMethods] = useState<string[]>(["pickup", "courier"]);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const submit = async () => {
    setError("");
    try { await api("merchant:apply", { ...f, deliveryMethods: methods }); setDone(true); }
    catch (e: any) { setError(e.message); }
  };
  return (
    <div className="mx-auto max-w-6xl px-3 sm:px-6 py-8">
      <div className="grid lg:grid-cols-2 gap-8 items-start">
        <div>
          <p className="text-[11px] font-bold tracking-[0.2em] uppercase text-clay">{t.sell}</p>
          <h1 className="font-display text-4xl font-black mt-2">{t.becomeSeller}</h1>
          <p className="mt-3 text-stone-600 leading-relaxed">{t.sellIntro}</p>
          <div className="mt-6 grid gap-3">
            {[
              { icon: <Store className="text-pine" />, title: "Votre propre boutique", body: "URL unique, QR code (vitrine, emballages, WhatsApp/Instagram), page avec vos horaires et vos politiques." },
              { icon: <ShieldCheck className="text-pine" />, title: "Confiance Catch", body: "Labels vérifiés uniquement après examen de preuves par un admin : Boutique vérifiée, Marque vérifiée, Distributeur autorisé, Top Seller." },
              { icon: <Truck className="text-pine" />, title: "Livraison flexible", body: "Retrait boutique, votre propre livraison, livreur local Catch assigné manuellement, ou société tierce." },
              { icon: <Banknote className="text-pine" />, title: "COD dès le départ", body: "Paiement à la livraison suivi séparément (produit, livraison, commission, reversement). Commission configurable, jamais codée en dur." },
            ].map((x) => (
              <div key={x.title} className="flex gap-3 rounded-2xl bg-white border border-line p-4 shadow-card"><span className="shrink-0">{x.icon}</span><div><b>{x.title}</b><p className="text-sm text-stone-500 mt-0.5">{x.body}</p></div></div>
            ))}
          </div>
          <div id="policies" className="mt-6 rounded-2xl bg-sand p-4 text-sm">
            <b>{t.policies}</b>
            <ul className="list-disc ps-5 mt-2 space-y-1 text-stone-600">
              <li>Produits contrefaits strictement interdits — signalement et modération.</li>
              <li>Chaque commande est rattachée à une boutique identifiable.</li>
              <li>Les coordonnées clients ne sont visibles que pour traiter la commande.</li>
            </ul>
          </div>
        </div>
        <div className="rounded-[2rem] bg-white border border-line shadow-card p-6">
          {done ? (
            <div className="text-center py-8"><span className="text-5xl">🎉</span><h2 className="font-display text-2xl font-black mt-3">{t.applicationSent}</h2><p className="text-sm text-stone-500 mt-2">Vous pourrez suivre votre boutique dans votre espace marchand une fois approuvée.</p><Link href="/merchant" className="inline-block mt-5 rounded-full bg-pine text-white px-6 py-3 font-bold">{t.merchantDash}</Link></div>
          ) : !user ? (
            <div className="text-center py-8"><QrCode className="mx-auto text-pine" size={36} /><h2 className="font-display text-2xl font-black mt-3">{t.login}</h2><p className="text-sm text-stone-500 mt-2">Créez d&rsquo;abord un compte, puis déposez votre candidature.</p><Link href="/register" className="inline-block mt-5 rounded-full bg-pine text-white px-6 py-3 font-bold">{t.register}</Link><p className="mt-2 text-sm"><Link href="/login" className="text-pine font-bold underline">{t.hasAccount} {t.login}</Link></p></div>
          ) : (
            <>
              <h2 className="font-display text-2xl font-black">{t.businessName}</h2>
              {error && <p className="mt-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm font-semibold px-3 py-2">{error}</p>}
              <div className="mt-4 space-y-3">
                <Field label={t.businessName}><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} className={inputCls} placeholder="SARL …, Boutique …" /></Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label={t.businessType}><select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })} className={inputCls}>{["physical_store", "online_brand", "manufacturer", "authorized_distributor", "producer_creator"].map((ty) => <option key={ty} value={ty}>{sellerTypeLabel(ty, lang)}</option>)}</select></Field>
                  <Field label={t.categories}><input value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} className={inputCls} placeholder="Mode, artisanat…" /></Field>
                </div>
                <Field label={t.description}><textarea value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} className={inputCls} rows={3} /></Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label={t.city}><input value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} className={inputCls} /></Field>
                  <Field label={t.district}><input value={f.district} onChange={(e) => setF({ ...f, district: e.target.value })} className={inputCls} /></Field>
                  <Field label={t.phone}><input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} className={inputCls} placeholder="0612345678" dir="ltr" /></Field>
                  <Field label={t.openingHours}><input value={f.openingHours} onChange={(e) => setF({ ...f, openingHours: e.target.value })} className={inputCls} placeholder="Lun–Sam 9h–19h" /></Field>
                </div>
                <Field label={t.address}><input value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} className={inputCls} /></Field>
                <Field label={t.returns}><textarea value={f.returnPolicy} onChange={(e) => setF({ ...f, returnPolicy: e.target.value })} className={inputCls} rows={2} placeholder="Retour sous 7 jours si défectueux…" /></Field>
                <div><p className="text-xs font-bold uppercase text-stone-500">{t.fulfilment}</p>
                  <div className="flex flex-wrap gap-2 mt-1">{["pickup", "merchant_delivery", "courier", "third_party"].map((mth) => (
                    <button key={mth} onClick={() => setMethods(methods.includes(mth) ? methods.filter((x) => x !== mth) : [...methods, mth])} className={"rounded-full px-3 py-1.5 text-xs font-bold border " + (methods.includes(mth) ? "bg-pine text-white border-pine" : "border-line bg-white")}>{mth === "pickup" ? t.pickup : mth}</button>
                  ))}</div></div>
              </div>
              <button onClick={submit} className="mt-5 w-full rounded-full bg-pine text-white py-3 font-extrabold hover:bg-pine2">{t.submitApplication}</button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
