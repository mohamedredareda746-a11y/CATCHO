"use client";
import React from "react";
import Link from "next/link";
import { ShoppingBag, Star, BadgeCheck, Truck } from "lucide-react";
import { useApp } from "./AppProvider";
import { madShort, productStock } from "@/lib/logic";
import { cleanBrandName, usableDescription, stripDemoTag, productName } from "@/lib/displayText";
import { SmartImage } from "@/components/ui/SmartImage";
import type { Product, Merchant } from "@/lib/types";
import { storeHref } from "@/lib/storeUrl";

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
  const name = productName(product, lang);
  const sellerName = cleanBrandName(merchant?.name);
  const description = usableDescription(lang === "ar" ? product.shortDescriptionAr || product.shortDescription : product.shortDescription) || usableDescription(lang === "ar" ? product.descriptionAr || product.description : product.description);
  const href = "/product/" + (product.slug || product.id);

  const add = async (e: React.MouseEvent) => {
    e.preventDefault();
    try {
      const firstBuyable = product.variants.find((v) => v.active !== false && v.stock > 0) || product.variants[0];
      await api("cart:add", { productId: product.id, variantId: firstBuyable?.id, qty: 1 });
      await refreshCart();
      setMsg("✓");
      setTimeout(() => setMsg(""), 1600);
      toast("✓ " + name + " — " + t.addedToCart, "ok");
    } catch (err: any) {
      setMsg(err.message);
      setTimeout(() => setMsg(""), 3000);
      toast(err.message, "err");
    }
  };

  return (
    <article className="rounded-2xl bg-white border border-line shadow-card overflow-hidden p-3 sm:p-4 flex gap-3 sm:gap-4">
      <Link href={href} className="relative shrink-0 w-[46%] max-w-[200px] sm:w-48 self-start aspect-[3/4] rounded-xl overflow-hidden bg-sand">
        {product.images[0]
          ? <SmartImage src={product.images[0]} alt={name} fill sizes="200px" className="object-cover" />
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
          <Link href={storeHref(merchant)} className="text-[10.5px] font-semibold text-ink hover:underline truncate">
            {t.soldBy} {sellerName}
            {merchant.verificationStatus === "verified" && <BadgeCheck size={12} className="inline-block ms-1 -mt-0.5" aria-label={t.verifiedSeller} />}
          </Link>
        )}

        <Link href={href} className="focus-visible:ring-2 focus-visible:ring-pine rounded">
          <h3 className="mt-0.5 font-bold leading-snug text-[13.5px] sm:text-[15px] text-ink line-clamp-2">{name}</h3>
        </Link>

        {/* rating + how many sold */}
        <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px]">
          {product.ratingCount > 0 ? (
            <>
              <span className="inline-flex items-center gap-0.5 text-gold font-bold"><Star size={13} fill="currentColor" />{avg.toFixed(1)}</span>
              <span className="text-stone-500">({product.ratingCount})</span>
            </>
          ) : (
            <span className="inline-flex items-center gap-0.5" aria-label="0 / 5">
              {[1, 2, 3, 4, 5].map((n) => <Star key={n} size={13} className="text-stone-300" fill="#FFFFFF" strokeWidth={1.5} />)}
            </span>
          )}
          {product.salesCount > 0 && <span className="text-stone-500">· {product.salesCount}+ {t.boughtRecently}</span>}
        </div>

        {description && <p className="mt-1 text-[11.5px] text-stone-500 leading-snug line-clamp-2">{description}</p>}

        {/* colours + sizes, only when the product really has them */}
        {(colorDots.length > 0 || sizes.length > 0) && (
          <div className="mt-1 flex flex-wrap items-center gap-2 text-[10.5px] text-stone-600">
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
          <span className="text-2xl sm:text-[26px] font-black text-ink leading-none">{madShort(product.priceCents)}</span>
          {product.compareAtCents && product.compareAtCents > product.priceCents && (
            <span className="text-[11.5px] text-stone-400 line-through">{madShort(product.compareAtCents)}</span>
          )}
          {off > 0 && <span className="text-[12px] font-bold text-clay">{t.discountLabel}</span>}
        </div>

        {/* stock status */}
        <p className={"mt-1 text-[11.5px] font-bold " + (stock === 0 ? "text-red-600" : stock <= lowThreshold ? "text-clay" : "text-pine")}>
          {stock === 0 ? t.outOfStock : stock <= lowThreshold ? `${t.lowStock} · ${stock}` : t.inStock}
        </p>

        {/* delivery time */}
        <p className="mt-0.5 flex items-center gap-1 text-[11px] text-stone-600">
          <Truck size={13} className="shrink-0 text-pine" aria-hidden />
          <span>{t.deliveryBy} <b className="text-ink">{eta}</b>{freeDelivery ? " · " + t.freeDeliveryYes : ""}</span>
        </p>

        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <button
            onClick={add}
            disabled={stock === 0}
            className="inline-flex items-center justify-center gap-1.5 rounded-full bg-sun text-ink border border-[#E8C40C] px-4 py-2 text-[13.5px] font-black hover:brightness-95 disabled:opacity-40 active:scale-[0.98] transition min-h-[38px] shadow-soft"
          >
            <ShoppingBag size={15} /> {msg || t.addToCart}
          </button>
        </div>
      </div>
    </article>
  );
}
