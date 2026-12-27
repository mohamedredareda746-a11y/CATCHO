"use client";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Banknote, CreditCard, ShieldCheck, Lock } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { Field, inputCls, Spinner, VerifiedBadge } from "@/components/ui";
import { madShort } from "@/lib/logic";

const MOROCCAN_CITIES = ["Tanger", "Tétouan", "Casablanca", "Rabat", "Marrakech", "Agadir", "Fès", "Meknès", "Oujda", "Kénitra", "Autre"];
const TANGIER_DISTRICTS = ["Médina", "Kasbah", "Centre-ville", "Iberia", "Marshan", "Gzenaya", "Mghogha", "Drev", "Boubana", "Haï El Houda", "Val Fleuri", "Autre quartier"];

export default function CheckoutPage() {
  const { t, api, user, refreshCart } = useApp();
  const router = useRouter();
  const [cart, setCart] = useState<any>(null);
  // Public checkout settings (AUD-07: delivery threshold from admin settings;
  // AUD-04: the online option is only shown when a real gateway is configured).
  const [site, setSite] = useState<{ freeDeliveryAboveCents: number; onlinePaymentConfigured: boolean } | null>(null);
  const [f, setF] = useState({ name: "", phone: "", city: "Tanger", district: "", address: "", notes: "" });
  const [payment, setPayment] = useState<"cod" | "online">("cod");
  const [promoCode, setPromoCode] = useState("");
  const [fulfil, setFulfil] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { api("cart:get", {}, "GET").then((d) => { setCart(d); const init: any = {}; (d.groups || []).forEach((g: any) => { init[g.merchant.id] = g.merchant.deliveryMethods[0]; }); setFulfil(init); }).catch(() => {}); }, []); // eslint-disable-line
  useEffect(() => { api("site:settings", {}, "GET").then(setSite).catch(() => {}); }, []); // eslint-disable-line
  useEffect(() => { if (user) setF((s) => ({ ...s, name: s.name || user.name || "", phone: s.phone || user.phone || "" })); }, [user]);
  if (!cart) return <Spinner />;
  if (!cart.items?.length) return <div className="mx-auto max-w-3xl px-4 py-10 text-center"><p className="text-stone-500">{t.emptyCart}</p><Link href="/shop" className="inline-block mt-4 rounded-full bg-pine text-white px-6 py-3 font-bold">{t.continueShopping}</Link></div>;

  const place = async () => {
    if (busy) return;
    setError(""); setBusy(true);
    try {
      // Idempotency key: generated once per checkout attempt and kept across
      // retries — a double-click or a network retry replays the SAME parent
      // order instead of creating duplicates or reserving stock twice.
      let key = sessionStorage.getItem("catch_checkout_key");
      if (!key) { key = "ck-" + Math.random().toString(36).slice(2) + Date.now().toString(36); sessionStorage.setItem("catch_checkout_key", key); }
      const r = await api("checkout", { input: { ...f, paymentMethod: payment, fulfilmentByMerchant: fulfil, promoCode: promoCode.trim() || undefined }, idempotencyKey: key });
      sessionStorage.removeItem("catch_checkout_key");
      await refreshCart();
      router.push("/orders?placed=" + (r.parent?.code || (r.orders || []).map((o: any) => o.code).join(",")));
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };
  const Flabel: Record<string, string> = { pickup: t.pickup, merchant_delivery: t.delivery + " (vendeur)", courier: "Livreur local", third_party: "Société de livraison" };

  return (
    <div className="mx-auto max-w-6xl px-3 sm:px-6 py-6">
      <h1 className="font-display text-3xl font-black flex items-center gap-2"><Lock size={24} className="text-pine" /> {t.checkout}</h1>
      {error && <p className="mt-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm font-semibold px-3 py-2">{error}</p>}
      <div className="mt-5 grid lg:grid-cols-[1fr_380px] gap-6 items-start">
        <div className="space-y-5">
          <section className="rounded-3xl bg-white border border-line shadow-card p-5">
            <h2 className="font-bold">{t.name} & {t.delivery}</h2>
            <div className="mt-3 grid sm:grid-cols-2 gap-3">
              <Field label={t.name}><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} className={inputCls} required /></Field>
              <Field label={t.phone}><input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} className={inputCls} placeholder="0612345678" dir="ltr" inputMode="tel" /><p className="mt-1 text-[11px] text-stone-400">Numéro marocain requis (06/07…) — sert à la livraison et au suivi.</p></Field>
              <Field label={t.city}><select value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} className={inputCls}>{MOROCCAN_CITIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
              <Field label={t.district}><input value={f.district} onChange={(e) => setF({ ...f, district: e.target.value })} className={inputCls} list="catch-districts" placeholder="Médina, Iberia, Centre-ville…" /><datalist id="catch-districts">{TANGIER_DISTRICTS.map((d) => <option key={d} value={d} />)}</datalist></Field>
              <div className="sm:col-span-2"><Field label={t.address}><input value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} className={inputCls} placeholder="N° rue, immeuble, repère…" /></Field></div>
              <div className="sm:col-span-2"><Field label={t.notes}><textarea value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} className={inputCls} rows={2} /></Field></div>
            </div>
          </section>

          <section className="rounded-3xl bg-white border border-line shadow-card p-5">
            <h2 className="font-bold">{t.fulfilment}</h2>
            <div className="mt-3 space-y-3">
              {cart.groups.map((g: any) => (
                <div key={g.merchant.id} className="rounded-2xl bg-sand/60 p-3">
                  <p className="font-bold text-sm">{g.merchant.name} <VerifiedBadge merchant={g.merchant} /></p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {g.merchant.deliveryMethods.map((m: string) => (
                      <button key={m} onClick={() => setFulfil({ ...fulfil, [g.merchant.id]: m })} className={"rounded-full px-3 py-1.5 text-xs font-bold border " + (fulfil[g.merchant.id] === m ? "bg-pine text-white border-pine" : "bg-white border-line")}>{Flabel[m] || m}</button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-3xl bg-white border border-line shadow-card p-5">
            <h2 className="font-bold">{site?.onlinePaymentConfigured ? t.cod + " / " + t.onlinePay : t.cod}</h2>
            <div className="mt-3 grid sm:grid-cols-2 gap-3">
              <button onClick={() => setPayment("cod")} className={"rounded-2xl border-2 p-4 text-start " + (payment === "cod" ? "border-pine bg-pine/5" : "border-line")}>
                <Banknote className="text-pine" size={22} /><p className="font-bold mt-1">{t.cod}</p><p className="text-xs text-stone-500 mt-1">Payez en espèces à la livraison (ou au retrait). Un code OTP confirme la remise.</p>
              </button>
              {/* AUD-04: hidden while no real payment gateway is configured (and the server rejects it anyway). */}
              {site?.onlinePaymentConfigured && (
                <button onClick={() => setPayment("online")} className={"rounded-2xl border-2 p-4 text-start " + (payment === "online" ? "border-pine bg-pine/5" : "border-line")}>
                  <CreditCard className="text-stone-400" size={22} /><p className="font-bold mt-1">{t.onlinePay}</p><p className="text-xs text-stone-500 mt-1">{t.onlineUnavailable}</p>
                </button>
              )}
            </div>
            <div className="mt-4">
              <Field label="Code promotionnel (optionnel)"><input value={promoCode} onChange={(e) => setPromoCode(e.target.value.toUpperCase())} className={inputCls + " font-mono uppercase"} placeholder="Ex. TANGER500" /></Field>
              <p className="text-[11px] text-stone-400 mt-1">Les promotions automatiques des boutiques s&rsquo;appliquent sans code. La remise est calculée côté serveur, boutique par boutique.</p>
            </div>
          </section>
        </div>

        <aside className="rounded-3xl bg-ink text-white p-5 lg:sticky lg:top-32">
          <h2 className="font-bold">{t.cart}</h2>
          <div className="mt-3 space-y-2 text-sm max-h-64 overflow-auto">
            {cart.groups.map((g: any) => <div key={g.merchant.id}><p className="text-gold font-bold text-xs mt-2">{g.merchant.name}</p>{g.items.map((it: any) => <div key={it.productId} className="flex justify-between gap-2"><span className="truncate">{it.product.name} × {it.qty}</span><b>{madShort(it.unitPriceCents * it.qty)}</b></div>)}</div>)}
          </div>
          <div className="border-t border-white/15 mt-4 pt-3 space-y-1 text-sm">
            <div className="flex justify-between"><span>{t.subtotal}</span><span>{madShort(cart.totalCents)}</span></div>
            <div className="flex justify-between"><span>{t.delivery}</span><span className="text-white/60">calculée par boutique/ville à la confirmation</span></div>
            <div className="flex justify-between text-lg font-black"><span>{t.total}</span><span>{madShort(cart.totalCents)} <span className="text-xs font-semibold text-white/60">+ livraison</span></span></div>
          </div>
          <p className="mt-3 text-[11px] text-white/60 flex gap-1"><ShieldCheck size={13} className="text-gold shrink-0" /> {t.deliveryFeeNote}{site && site.freeDeliveryAboveCents > 0 ? " " + t.freeDeliveryFrom + " " + madShort(site.freeDeliveryAboveCents) + "." : ""}</p>
          <button disabled={busy} onClick={place} className="mt-4 w-full rounded-full bg-gold text-ink py-3.5 font-extrabold hover:bg-yellow-300 disabled:opacity-50">{busy ? "…" : t.placeOrder + " — " + madShort(cart.totalCents)}</button>
          {!user && <p className="mt-2 text-center text-xs text-white/60"><Link href="/login" className="underline font-bold">{t.login}</Link> · suivi par téléphone possible</p>}
        </aside>
      </div>
    </div>
  );
}
