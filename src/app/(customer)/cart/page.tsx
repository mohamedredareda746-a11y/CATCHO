"use client";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Trash2, ShieldCheck } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { VerifiedBadge, Spinner } from "@/components/ui";
import { madShort } from "@/lib/logic";
import { storeHref } from "@/lib/storeUrl";

export default function CartPage() {
  const { t, api, refreshCart } = useApp();
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState("");
  const load = async () => { try { setData(await api("cart:get", {}, "GET")); } catch (e: any) { setError(e.message); } };
  useEffect(() => { load(); }, []); // eslint-disable-line
  const setQty = async (it: any, qty: number) => { try { setData(await api("cart:setQty", { productId: it.productId, variantId: it.variantId, qty })); await refreshCart(); } catch (e: any) { setError(e.message); } };
  const remove = async (it: any) => { try { setData(await api("cart:remove", { productId: it.productId, variantId: it.variantId })); await refreshCart(); } catch (e: any) { setError(e.message); } };
  if (!data) return <div className="mx-auto max-w-5xl px-4"><Spinner /></div>;
  return (
    <div className="mx-auto max-w-6xl px-3 sm:px-6 py-6">
      <h1 className="font-display text-3xl font-black">{t.cart}</h1>
      {error && <p className="mt-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm font-semibold px-3 py-2">{error}</p>}
      {!data.items?.length ? (
        <div className="mt-8 rounded-3xl bg-white border border-line p-10 text-center"><p className="text-5xl">🛒</p><p className="mt-3 text-stone-500">{t.emptyCart}</p><Link href="/shop" className="inline-block mt-4 rounded-full bg-pine text-white px-6 py-3 font-bold">{t.continueShopping}</Link></div>
      ) : (
        <div className="mt-5 space-y-5">
          {data.groups.map((g: any) => (
            <section key={g.merchant.id} className="rounded-3xl bg-white border border-line shadow-card p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div><Link href={storeHref(g.merchant)} className="font-extrabold hover:text-pine">{g.merchant.name}</Link> <VerifiedBadge merchant={g.merchant} /></div>
                <span className="text-sm text-stone-500">{t.subtotal}: <b className="text-ink">{madShort(g.subtotalCents)}</b></span>
              </div>
              <div className="mt-3 divide-y divide-line">
                {g.items.map((it: any) => (
                  <div key={it.productId + it.variantId} className="py-3 flex items-center gap-3">
                    <img src={it.product.images[0]} alt="" className="w-16 h-14 rounded-xl object-cover bg-sand" />
                    <div className="flex-1 min-w-0"><p className="font-bold truncate">{it.product.name}</p><p className="text-xs text-stone-500">{it.variant?.name} · {madShort(it.unitPriceCents)} × {it.qty}</p>
                      {!it.available && <p className="text-xs text-red-600 font-bold">{t.outOfStock}</p>}</div>
                    <div className="inline-flex items-center rounded-full border border-line">
                      <button className="px-2.5 py-1 font-black" onClick={() => setQty(it, it.qty - 1)}>−</button><span className="w-7 text-center text-sm font-bold">{it.qty}</span><button className="px-2.5 py-1 font-black" onClick={() => setQty(it, it.qty + 1)}>+</button>
                    </div>
                    <b className="w-24 text-end">{madShort(it.unitPriceCents * it.qty)}</b>
                    <button onClick={() => remove(it)} className="text-red-600 p-1"><Trash2 size={17} /></button>
                  </div>
                ))}
              </div>
            </section>
          ))}
          <div className="rounded-3xl bg-ink text-white p-5 flex flex-wrap items-center justify-between gap-3">
            <p className="inline-flex items-center gap-2 text-sm text-white/80"><ShieldCheck size={17} className="text-gold" /> {t.deliveryFeeNote}</p>
            <div className="flex items-center gap-4"><span className="text-sm">{t.subtotal} <b className="text-xl">{madShort(data.totalCents)}</b></span><Link href="/checkout" className="rounded-full bg-gold text-ink px-6 py-3 font-extrabold">{t.checkout}</Link></div>
          </div>
        </div>
      )}
    </div>
  );
}
