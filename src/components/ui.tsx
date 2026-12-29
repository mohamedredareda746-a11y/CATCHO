"use client";
import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ShoppingBag, ShieldCheck, Star, MapPin, BadgeCheck } from "lucide-react";
import { useApp } from "./AppProvider";
import { madShort, productStock } from "@/lib/logic";
import { SmartImage } from "@/components/ui/SmartImage";
export { sellerTypeLabel } from "@/lib/logic";
export { inputCls } from "@/lib/logic";
import type { Product, Merchant } from "@/lib/types";
import { cleanBrandName, stripDemoTag, productName } from "@/lib/displayText";

export function VerifiedBadge({ merchant, small, showDemo }: { merchant?: Merchant | null; small?: boolean; showDemo?: boolean }) {
  const { t } = useApp();
  if (!merchant) return null;
  const labels: Record<string, string> = { store_verified: t.verifyStore, brand_verified: t.verifyBrand, authorized_distributor: t.verifyDistributor, top_seller: t.verifyTop };
  return (
    <span className="inline-flex flex-wrap gap-1">
      {merchant.verificationStatus === "verified" && <span className="inline-flex items-center gap-1 rounded-full bg-pine/10 text-pine px-2 py-0.5 text-[11px] font-bold"><ShieldCheck size={12} /> {t.storeVerifiedBadge}</span>}
      {merchant.labels.map((l) => <span key={l} className="inline-flex items-center gap-1 rounded-full bg-gold/20 text-yellow-800 px-2 py-0.5 text-[11px] font-bold">★ {labels[l] || l}</span>)}
      {showDemo && merchant.isDemo && <span className="inline-flex rounded-full bg-clay/15 text-clay px-2 py-0.5 text-[11px] font-bold">{t.demoData}</span>}
      {small && merchant.city && <span className="inline-flex items-center gap-0.5 text-[11px] text-stone-500"><MapPin size={11} />{merchant.city}</span>}
    </span>
  );
}
export function Stars({ avg, count }: { avg: number; count: number }) {
  // nobody rated yet: show five empty (white) stars instead of a dash or words
  if (!count) return (
    <span className="inline-flex items-center gap-0.5" aria-label="0 / 5">
      {[1, 2, 3, 4, 5].map((n) => <Star key={n} size={13} className="text-stone-300" fill="#FFFFFF" strokeWidth={1.5} />)}
    </span>
  );
  return <span className="inline-flex items-center gap-0.5 text-gold text-xs font-bold"><Star size={13} fill="currentColor" />{avg.toFixed(1)}<span className="text-stone-400 font-normal">({count})</span></span>;
}
export function ProductCard({ product, merchant, sponsored, compact }: { product: Product; merchant?: Merchant | null; sponsored?: boolean; compact?: boolean }) {
  const { t, api, refreshCart, lang, toast } = useApp();
  const router = useRouter();
  const [msg, setMsg] = React.useState("");
  const stock = productStock(product);
  const avg = product.ratingCount ? product.ratingSum / product.ratingCount : 0;
  const add = async (e: React.MouseEvent) => {
    e.preventDefault();
    try {
      const firstBuyable = product.variants.find((v) => v.active !== false && v.stock > 0) || product.variants[0];
      await api("cart:add", { productId: product.id, variantId: firstBuyable?.id, qty: 1 }); await refreshCart();
      setMsg("✓"); setTimeout(() => setMsg(""), 1600);
      toast("✓ " + productName(product, lang) + " — " + t.addedToCart, "ok");
    }
    catch (err: any) { setMsg(err.message); setTimeout(() => setMsg(""), 3000); toast(err.message, "err"); }
  };
  const colorDots = [...new Map((product.variants || []).filter((v) => v.colorHex).map((v) => [v.colorName?.toLowerCase() || v.colorHex, v.colorHex as string])).values()].slice(0, 4);
  return (
    <Link href={"/product/" + (product.slug || product.id)} className="group block rounded-2xl bg-white shadow-card overflow-hidden border border-line hover:ring-2 hover:ring-pine/30 focus-visible:ring-2 focus-visible:ring-pine">
      <div className="relative aspect-[4/3] bg-sand overflow-hidden">
        {product.images[0] ? <SmartImage src={product.images[0]} alt={productName(product, lang)} fill sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw" className="object-cover" /> : <div className="h-full w-full grid place-items-center text-5xl">🛍️</div>}
        {product.compareAtCents && product.compareAtCents > product.priceCents && <span className="absolute top-2 start-2 rounded-full bg-clay text-white text-[11px] font-bold px-2 py-1">-{Math.round((1 - product.priceCents / product.compareAtCents) * 100)}%</span>}
        {sponsored && <span className="absolute top-2 end-2 rounded-full bg-gold text-ink text-[11px] font-black px-2 py-1 border border-yellow-600/40" title={t.sponsored}>{t.sponsored}</span>}
        {stock === 0 && <span className="absolute inset-0 bg-white/70 grid place-items-center font-bold text-stone-600">{t.outOfStock}</span>}
        {stock > 0 && stock <= 5 && <span className="absolute bottom-2 start-2 rounded-full bg-red-600 text-white text-[11px] font-bold px-2 py-1">{t.lowStock} · {stock}</span>}
      </div>
      <div className="p-3 sm:p-4">
        <p className="font-bold leading-snug line-clamp-2 min-h-[2.6em]">{productName(product, lang)}{compact && merchant?.verificationStatus === "verified" && <BadgeCheck size={14} className="inline-block ms-1 -mt-0.5 text-pine" aria-label={t.verifiedSeller} />}</p>
        {compact ? (
          <div className="mt-1"><Stars avg={avg} count={product.ratingCount} /></div>
        ) : (
          <div className="mt-1"><Stars avg={avg} count={product.ratingCount} /></div>
        )}
        {colorDots.length > 0 && (
          <div className="mt-1.5 flex items-center gap-1" aria-hidden="true">
            {colorDots.map((hex, i) => <span key={i} className="h-3.5 w-3.5 rounded-full border border-stone-300/70 shadow-inner" style={{ backgroundColor: hex }} />)}
          </div>
        )}
        {!compact && merchant && <div className="mt-1.5"><VerifiedBadge merchant={merchant} /></div>}
        <div className="mt-2 flex items-end justify-between gap-2">
          <div>
            <span className="text-lg font-extrabold text-pine">{madShort(product.priceCents)}</span>
            {product.compareAtCents && <span className="ms-2 text-sm text-stone-400 line-through">{madShort(product.compareAtCents)}</span>}
          </div>
          <button onClick={add} disabled={stock === 0} className="rounded-full bg-sun text-ink border border-[#E8C40C] px-3 py-2 text-xs font-black inline-flex items-center gap-1 hover:brightness-95 disabled:opacity-40">
            <ShoppingBag size={14} /> {msg || t.addToCart}
          </button>
        </div>
      </div>
    </Link>
  );
}
export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="block"><span className="text-xs font-bold text-stone-600 uppercase tracking-wide">{label}</span><div className="mt-1">{children}</div></label>;
}
export function Spinner({ label }: { label?: string }) { return <div className="py-16 text-center text-stone-500">{label || "…"}</div>; }
export function goSeller(router: ReturnType<typeof useRouter>, u: any) { router.push(u?.role === "admin" ? "/admin" : u?.role === "merchant" ? "/merchant" : "/"); }

/** Interactive star picker for review forms (keyboard accessible). */
export function StarPicker({ value, onChange, label }: { value: number; onChange: (n: number) => void; label?: string }) {
  return (
    <div className="inline-flex items-center gap-0.5" role="radiogroup" aria-label={label || "Note"}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={n + " / 5"} onClick={() => onChange(n)} className="p-0.5 rounded-full hover:scale-110 active:scale-95 transition">
          <Star size={24} className={n <= value ? "text-gold" : "text-stone-300"} fill={n <= value ? "currentColor" : "none"} />
        </button>
      ))}
    </div>
  );
}
/** Price block with optional compare-at and discount percentage. */
export function Price({ cents, compareAtCents, size = "lg" }: { cents: number; compareAtCents?: number; size?: "lg" | "sm" }) {
  const off = compareAtCents && compareAtCents > cents ? Math.round((1 - cents / compareAtCents) * 100) : 0;
  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-2">
      <span className={(size === "lg" ? "text-2xl" : "text-base") + " font-black text-pine"}>{madShort(cents)}</span>
      {compareAtCents && compareAtCents > cents && <>
        <span className="text-sm text-stone-400 line-through font-semibold">{madShort(compareAtCents)}</span>
        <span className="chip bg-clay text-white">-{off}%</span>
      </>}
    </span>
  );
}
