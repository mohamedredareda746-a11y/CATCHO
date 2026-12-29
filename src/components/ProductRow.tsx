"use client";
import React from "react";
import Link from "next/link";
import { ShoppingBag, Star, ShieldCheck, BadgeCheck, Truck, Check } from "lucide-react";
import { useApp } from "./AppProvider";
import { madShort, productStock, sellerTypeLabel } from "@/lib/logic";
import { SmartImage } from "@/components/ui/SmartImage";
import type { Product, Merchant } from "@/lib/types";

/**
 * Amazon-style product row used on /shop: the picture on one side, and on the
 * other EVERY piece of information a buyer needs before adding to the cart —
 * title, description, rating, stock status, colours, discount, delivery date and
 * the add-to-cart button. On phones the row stacks the picture above the text so
 * nothing gets squeezed.
 */
export function ProductRow({
  product,
  merchant,
  eta,
  freeDeliveryFromCents,
  sponsored,
}: {
  product: Product;
  merchant?: Merchant | null;
  /** delivery date already formatted on the server, so SSR and hydration agree */
  eta: string;
  freeDeliveryFromCents?: number;
  sponsored?: boolean;
}) {
  const { t, api, refreshCart, toast, lang } = useApp();
  const [msg, setMsg] = React.useState("");
  const stock = productStock(product);
  const avg = product.ratingCount ? product.ratingSum / product.ratingCount : 0;
  const lowThreshold = product.lowStockThreshold ?? 5;
  const off = product.compareAtCents && product.compareAtCents > product.priceCents
    ? Math.round((1 - product.priceCents / product.compareAtCents) * 100)
    : 0;
  const colorDots = [...new Map((product.variants || []).filter((v) => v.colorHex).map((v) => [v.colorName?.toLowerCase() || v.colorHex, v.colorHex as string])).values()];
  const sizes = [...new Set((product.variants || []).filter((v) => v.size && v.active !== false).map((v) => v.size as string))].slice(0, 4);
  const freeDelivery = !!freeDeliveryFromCents && product.priceCents >= freeDeliveryFromCents;
  /** demo catalogue names carry a "(démo)" suffix — never shown to buyers */
  const cleanName = (v: string) => String(v).replace(/\s*\((?:d[ée]mo|demo)\)\s*$/i, "").trim();
  const name = cleanName(product.name);
  const description = cleanName(product.shortDescription || product.description || "");
  const href = "/product/" + (product.slug || product.id);

  const add = async (e: React.MouseEvent) => {
    e.preventDefault();
    try {
      const firstBuyable = product.variants.find((v) => v.active !== false && v.stock > 0) || product.variants[0];
      await api("cart:add", { productId: product.id, variantId: firstBuyable?.id, qty: 1 });
      await refreshCart();
      setMsg("✓");
      setTimeout(() => setMsg(""), 1600);
      toast("✓ " + name + " — " + t.addToCart, "ok");
    } catch (err: any) {
      setMsg(err.message);
      setTimeout(() => setMsg(""), 3000);
      toast(err.message, "err");
    }
  };

  return (
    <article className="rounded-2xl bg-white border border-line shadow-card overflow-hidden p-3 sm:p-4 flex gap-3 sm:gap-4">
      <Link href={href} className="relative shrink-0 w-[38%] max-w-[160px] sm:w-40 self-start aspect-square rounded-xl overflow-hidden bg-sand">
        {product.images[0]
          ? <SmartImage src={product.images[0]} alt={name} fill sizes="160px" className="object-cover" />
          : <span className="h-full w-full grid place-items-center text-3xl" aria-hidden>🛍️</span>}
        {off > 0 && (
          <span className="absolute top-1.5 start-1.5 rounded-md bg-clay text-white text-[11px] font-black px-1.5 py-0.5">
            -{off}%
          </span>
        )}
        {sponsored && <span className="absolute bottom-1.5 start-1.5 rounded-md bg-gold text-ink text-[10px] font-black px-1.5 py-0.5 border border-yellow-600/40">{t.sponsored}</span>}
      </Link>

      <div className="min-w-0 flex-1 flex flex-col">
        {merchant && (
          <Link href={"/store/" + merchant.slug} className="text-[11.5px] font-semibold text-pine hover:underline truncate">
            {t.soldBy} {merchant.name}
            {merchant.verificationStatus === "verified" && <BadgeCheck size={12} className="inline-block ms-1 -mt-0.5" aria-label={t.verifiedSeller} />}
          </Link>
        )}

        <Link href={href} className="focus-visible:ring-2 focus-visible:ring-pine rounded">
          <h3 className="mt-0.5 font-bold leading-snug text-[15px] sm:text-lg text-ink line-clamp-2">{name}</h3>
        </Link>

        {/* rating + how many sold */}
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
          {product.ratingCount > 0 ? (
            <>
              <span className="inline-flex items-center gap-0.5 text-gold font-bold"><Star size={13} fill="currentColor" />{avg.toFixed(1)}</span>
              <span className="text-stone-500">({product.ratingCount})</span>
            </>
          ) : (
            <span className="text-stone-400">{lang === "ar" ? "لا توجد تقييمات بعد" : lang === "en" ? "No ratings yet" : "Pas encore d'avis"}</span>
          )}
          {product.salesCount > 0 && <span className="text-stone-500">· {product.salesCount}+ {t.boughtRecently}</span>}
        </div>

        {description && <p className="mt-1.5 text-[12.5px] sm:text-sm text-stone-500 leading-snug line-clamp-2">{description}</p>}

        {/* colours + sizes, only when the product really has them */}
        {(colorDots.length > 0 || sizes.length > 0) && (
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11.5px] text-stone-600">
            {colorDots.length > 0 && (
              <span className="inline-flex items-center gap-1.5">
                <span className="font-semibold">{t.colorsLabel}:</span>
                {colorDots.slice(0, 5).map((hex, i) => (
                  <span key={i} className="h-3.5 w-3.5 rounded-full border border-stone-300 shadow-inner" style={{ backgroundColor: hex }} aria-hidden />
                ))}
                {colorDots.length > 5 && <span className="text-stone-400">+{colorDots.length - 5}</span>}
              </span>
            )}
            {sizes.length > 0 && (
              <span className="inline-flex items-center gap-1">
                <span className="font-semibold">{t.size}:</span>
                <span className="text-stone-500">{sizes.join(" · ")}</span>
              </span>
            )}
          </div>
        )}

        {/* price + discount */}
        <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          {off > 0 && <span className="rounded-md bg-clay/10 text-clay text-[12px] font-black px-1.5 py-0.5">-{off}%</span>}
          <span className="text-xl font-black text-pine">{madShort(product.priceCents)}</span>
          {product.compareAtCents && product.compareAtCents > product.priceCents && (
            <span className="text-[12.5px] text-stone-400 line-through">{madShort(product.compareAtCents)}</span>
          )}
          {off > 0 && <span className="text-[12px] font-bold text-clay">{t.discountLabel}</span>}
        </div>

        {/* stock status */}
        <p className={"mt-1 text-[12.5px] font-bold " + (stock === 0 ? "text-red-600" : stock <= lowThreshold ? "text-clay" : "text-pine")}>
          {stock === 0 ? t.outOfStock : stock <= lowThreshold ? `${t.lowStock} · ${stock}` : t.inStock}
        </p>

        {/* delivery time */}
        <p className="mt-0.5 flex items-center gap-1 text-[12px] text-stone-600">
          <Truck size={13} className="shrink-0 text-pine" aria-hidden />
          <span>{t.deliveryBy} <b className="text-ink">{eta}</b>{freeDelivery ? " · " + t.freeDeliveryYes : ""}</span>
        </p>

        <div className="mt-2 flex flex-wrap items-center gap-2">
          <button
            onClick={add}
            disabled={stock === 0}
            className="inline-flex items-center justify-center gap-1.5 rounded-full bg-pine text-white px-4 py-2 text-sm font-bold hover:bg-pine2 disabled:opacity-40 active:scale-[0.98] transition min-h-[40px]"
          >
            <ShoppingBag size={15} /> {msg || t.addToCart}
          </button>
          <Link href={href} className="inline-flex items-center gap-1 rounded-full border border-line bg-white px-3 py-2 text-[12.5px] font-bold text-stone-700 hover:bg-sand min-h-[40px]">
            <Check size={14} className="text-pine" /> {sellerTypeLabel(merchant?.type || "physical_store", lang)}
          </Link>
          {merchant?.verificationStatus === "verified" && (
            <span className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-pine">
              <ShieldCheck size={13} /> {t.verifiedSeller}
            </span>
          )}
        </div>
      </div>
    </article>
  );
}
