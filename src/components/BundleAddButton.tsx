"use client";
import { useState } from "react";
import { Check, ShoppingBag } from "lucide-react";
import Link from "next/link";
import { useApp } from "./AppProvider";

/**
 * "Buy all three": adds every item of the bundle to the cart in one tap, then
 * opens the drawer — the label promises an action that really happens.
 */
export function BundleAddButton({ items }: { items: { productId: string; variantId?: string }[] }) {
  const { t, api, refreshCart, toast, openCart } = useApp();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const addAll = async () => {
    if (busy || !items.length) return;
    setBusy(true);
    try {
      for (const it of items) await api("cart:add", { productId: it.productId, variantId: it.variantId, qty: 1 });
      await refreshCart();
      setDone(true); setTimeout(() => setDone(false), 8000);
      toast("✓ " + t.addBundleDone, "ok");
      openCart();
    } catch (e: any) {
      toast(e?.message || t.addFailed, "err");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" onClick={() => void addAll()} disabled={busy} className="rounded-full bg-sun text-ink border border-[#E8C40C] px-4 py-2 text-[13px] font-black min-h-[38px] inline-flex items-center gap-1.5 disabled:opacity-60">
        {done ? <><Check size={15} /> {t.addBundleDone}</> : busy ? <><ShoppingBag size={15} className="animate-pulse" /> {t.addBundle}</> : <><ShoppingBag size={15} /> {t.addBundle}</>}
      </button>
      {done && <Link href="/cart" className="text-[12px] font-bold text-pine underline">{t.viewCart}</Link>}
    </div>
  );
}
