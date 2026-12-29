"use client";
import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { stripDemoTag, productName } from "@/lib/displayText";
import { ShoppingBag, Zap, Flag, MessageCircleQuestion, ChevronLeft, ChevronRight, Banknote, Check, Maximize2, X, MapPin as Pin } from "lucide-react";
import { useApp } from "./AppProvider";
import { madShort, variantPrice, groupVariants, variantLabel } from "@/lib/logic";
import { Stars, StarPicker, Field, inputCls } from "./ui";
import { SmartImage } from "@/components/ui/SmartImage";
import type { Product } from "@/lib/types";
import { rememberProduct } from "./RecentlyViewed";

/**
 * Product hero: gallery (with hover zoom + thumbnails) synced with structured
 * color/size variant selection, per-variant stock and price, quantity, COD note.
 * `children` = server-rendered title/seller block; `galleryFoot` = trust badges.
 */
export function ProductSection({ product, children, galleryFoot, freeAboveDh, deliveryFrom, deliveryTo, deliverTo, deliveryFeeDh }: {
  product: Product;
  children: React.ReactNode;
  galleryFoot?: React.ReactNode;
  freeAboveDh?: number;
  /** formatted delivery window, e.g. "15 – 18 janvier" */
  deliveryFrom?: string;
  deliveryTo?: string;
  deliverTo?: string;
  /** delivery fee for the buyer's city, in dirhams (0 = free) */
  deliveryFeeDh?: number;
}) {
  const { t, api, refreshCart, toast, openCart, lang } = useApp();
  const router = useRouter();
  const groups = useMemo(() => groupVariants(product), [product]);
  const gallery: { url: string; alt?: string; colorName?: string }[] = useMemo(() => {
    const raw: { url: string; alt?: string; colorName?: string }[] = product.gallery?.length ? product.gallery : product.images.map((url) => ({ url, alt: productName(product, lang) }));
    // the same file can be listed twice ("other angle") — never show a fake gallery counter
    const seen = new Set<string>();
    return raw.filter((g) => (g?.url && !seen.has(g.url) ? (seen.add(g.url), true) : false));
  }, [product]);
  const [colorName, setColorName] = useState<string | undefined>(() => groups.colors.find((c) => c.variants.some((v) => v.active !== false && v.stock > 0))?.name || groups.colors[0]?.name);
  const [size, setSize] = useState<string | undefined>(undefined);
  const [variantId, setVariantId] = useState<string>(() => {
    const scoped = groups.colors.length ? (groups.colors.find((c) => c.name === (groups.colors.find((x) => x.variants.some((v) => v.active !== false && v.stock > 0))?.name || groups.colors[0]?.name))?.variants || []) : product.variants;
    return (scoped.find((v: any) => v.stock > 0) || scoped[0] || product.variants[0])?.id || "";
  });
  const [qty, setQty] = useState(1);
  const [imgIdx, setImgIdx] = useState(0);
  const [zoom, setZoom] = useState(false);
  const [origin, setOrigin] = useState("50% 50%");
  const [added, setAdded] = useState(false);
  const [adding, setAdding] = useState(false);
  const [lightbox, setLightbox] = useState(false);

  useEffect(() => { rememberProduct(product); api("product:view", { productId: product.id }).catch(() => {}); }, []); // eslint-disable-line

  const inColor = colorName ? groups.colors.find((c) => c.name === colorName)?.variants || [] : product.variants;
  const sizesInColor = [...new Set(inColor.map((v: any) => v.size).filter(Boolean))];
  const variant: any = product.variants.find((v) => v.id === variantId) || inColor.find((v: any) => v.stock > 0) || inColor[0] || product.variants[0];
  const stock = variant?.stock ?? 0;
  const purchasable = variant && variant.active !== false && stock > 0;
  const threshold = product.lowStockThreshold ?? 5;

  const pickColor = (name: string) => {
    setColorName(name);
    const vs = groups.colors.find((c) => c.name === name)?.variants || [];
    const keepSize = size && vs.some((v: any) => v.size === size && v.active !== false && v.stock > 0);
    const next = keepSize ? vs.find((v: any) => v.size === size) : vs.find((v: any) => v.active !== false && v.stock > 0) || vs[0];
    if (next) setVariantId(next.id);
    const gi = gallery.findIndex((g) => g.colorName?.toLowerCase() === name.toLowerCase());
    if (gi >= 0) setImgIdx(gi);
    setQty(1);
  };
  const pickSize = (s: string) => {
    setSize(s);
    const next = inColor.find((v: any) => v.size === s && v.active !== false && v.stock > 0) || inColor.find((v: any) => v.size === s);
    if (next) { setVariantId(next.id); if (next.image) { const gi = gallery.findIndex((g) => g.url === next.image); if (gi >= 0) setImgIdx(gi); } }
    setQty(1);
  };
  const pickPlain = (id: string) => { setVariantId(id); setQty(1); };
  const currentImg = gallery[Math.min(imgIdx, Math.max(0, gallery.length - 1))];
  const onZoomMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setOrigin(`${((e.clientX - r.left) / r.width) * 100}% ${((e.clientY - r.top) / r.height) * 100}%`);
  };
  const add = async (buyNow: boolean) => {
    if (adding) return;
    setAdding(true);
    try {
      await api("cart:add", { productId: product.id, variantId: variant?.id, qty });
      await refreshCart();
      if (buyNow) { router.push("/checkout"); return; }
      setAdded(true); setTimeout(() => setAdded(false), 8000);
      toast("✓ " + t.addedToCart + " · " + productName(product, lang) + (variant && variantLabel(variant) !== product.name ? " · " + variantLabel(variant) : ""), "ok");
      openCart();
    } catch (e: any) { toast(e?.message || t.addFailed, "err"); }
    finally { setAdding(false); }
  };
  const price = variantPrice(product, variant?.id);
  const compare = product.compareAtCents ? product.compareAtCents + (variant?.priceDeltaCents || 0) : undefined;
  const off = compare && compare > price ? Math.round((1 - price / compare) * 100) : 0;

  return (
    <>
    <div className="mt-5 grid lg:grid-cols-2 gap-8 items-start">
      <div>
        <div className="flex gap-3 items-start">
          {/* Amazon-style vertical thumbnail rail (desktop) */}
          {gallery.length > 1 && (
            <div className="hidden md:flex flex-col gap-2 max-h-[440px] overflow-y-auto no-scrollbar pb-1 shrink-0" role="tablist" aria-orientation="vertical" aria-label="Galerie">
              {gallery.map((g, i) => (
                <button key={i} role="tab" aria-selected={i === imgIdx} aria-label={(stripDemoTag(g.alt) || productName(product, lang)) + " " + (i + 1)} onClick={() => setImgIdx(i)}
                  className={"relative w-[68px] h-[68px] shrink-0 rounded-xl overflow-hidden border-2 bg-sand transition active:scale-95 " + (i === imgIdx ? "border-pine ring-2 ring-pine/25" : "border-line hover:border-pine/50")}>
                  <SmartImage src={g.url} alt={stripDemoTag(g.alt) || productName(product, lang)} fill sizes="68px" className="object-cover" />
                  {g.colorName && <span className="absolute bottom-0 inset-x-0 bg-black/55 text-white text-[8px] font-bold py-0.5 truncate px-1">{g.colorName}</span>}
                </button>
              ))}
            </div>
          )}
          <div className="flex-1 min-w-0">
            <div className="relative rounded-[2rem] overflow-hidden bg-white border border-line shadow-card aspect-[4/3] group [@media(pointer:fine)]:cursor-zoom-in"
              onMouseMove={onZoomMove}
              onMouseEnter={() => { if (window.matchMedia("(pointer: fine)").matches) setZoom(true); }}
              onMouseLeave={() => setZoom(false)}
              onClick={() => gallery.length > 0 && setLightbox(true)}
              role={gallery.length ? "button" : undefined} aria-label={lang === "ar" ? "تكبير الصورة" : lang === "en" ? "Zoom image" : "Zoomer l'image"}>
              {currentImg ? (
                <div className="h-full w-full transition-transform duration-200 ease-out" style={{ transform: zoom ? "scale(2.1)" : "scale(1)", transformOrigin: origin }}>
                  <SmartImage src={currentImg.url} alt={stripDemoTag(currentImg.alt) || productName(product, lang)} fill priority sizes="(max-width: 1024px) 100vw, 50vw" className="object-cover" />
                </div>
              ) : <div className="h-full grid place-items-center text-7xl bg-sand">🛍️</div>}
              {off > 0 && <span className="absolute top-3 start-3 chip bg-clay text-white shadow-card z-10">-{off}%</span>}
              {gallery.length > 1 && <span className="absolute bottom-3 start-3 chip bg-ink/70 text-white z-10" aria-hidden>{imgIdx + 1} / {gallery.length}</span>}
              {gallery.length > 0 && <span className="absolute bottom-3 end-3 icon-btn bg-white/92 shadow-card z-10" aria-hidden><Maximize2 size={16} /></span>}
              {gallery.length > 1 && <>
                <button aria-label={lang === "ar" ? "السابق" : lang === "en" ? "Previous image" : "Image précédente"} onClick={(e) => { e.stopPropagation(); setImgIdx((imgIdx - 1 + gallery.length) % gallery.length); }} className="absolute top-1/2 -translate-y-1/2 start-2 icon-btn bg-white/90 shadow-card lg:opacity-0 lg:group-hover:opacity-100 transition z-10"><ChevronLeft size={18} className="rtl:rotate-180" /></button>
                <button aria-label={lang === "ar" ? "التالي" : lang === "en" ? "Next image" : "Image suivante"} onClick={(e) => { e.stopPropagation(); setImgIdx((imgIdx + 1) % gallery.length); }} className="absolute top-1/2 -translate-y-1/2 end-2 icon-btn bg-white/90 shadow-card lg:opacity-0 lg:group-hover:opacity-100 transition z-10"><ChevronRight size={18} className="rtl:rotate-180" /></button>
              </>}
            </div>
            <p className="mt-2 text-center text-[11px] text-stone-400 hidden [@media(pointer:fine)]:block">{t.zoomHint}</p>
            <p className="mt-2 text-center text-[11px] text-stone-400 [@media(pointer:fine)]:hidden">{t.tapZoom}</p>
            {/* horizontal thumbnail strip (mobile) */}
            {gallery.length > 1 && (
              <div className="md:hidden mt-3 flex gap-2 overflow-x-auto no-scrollbar pb-1" role="tablist" aria-label="Galerie">
                {gallery.map((g, i) => (
                  <button key={i} role="tab" aria-selected={i === imgIdx} aria-label={(stripDemoTag(g.alt) || productName(product, lang)) + " " + (i + 1)} onClick={() => setImgIdx(i)}
                    className={"relative w-20 h-16 shrink-0 rounded-xl overflow-hidden border-2 bg-sand transition " + (i === imgIdx ? "border-pine ring-2 ring-pine/25" : "border-line hover:border-pine/50")}>
                    <SmartImage src={g.url} alt={stripDemoTag(g.alt) || productName(product, lang)} fill sizes="80px" className="object-cover" />
                    {g.colorName && <span className="absolute bottom-0 inset-x-0 bg-black/55 text-white text-[9px] font-bold py-0.5 truncate px-1">{g.colorName}</span>}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
        {galleryFoot}
      </div>

      <div>
        {children}
        {groups.colors.length > 0 && (
          <div className="mt-5">
            <p className="text-xs font-bold uppercase tracking-wide text-stone-500">{(t as any).color || "Couleur"} : <span className="text-ink normal-case">{colorName}</span></p>
            <div className="flex flex-wrap gap-2 mt-2" role="radiogroup" aria-label={(t as any).color || "Couleur"}>
              {groups.colors.map((c) => {
                const available = c.variants.some((v: any) => v.active !== false && v.stock > 0);
                const active = c.name === colorName;
                return (
                  <button key={c.name} role="radio" aria-checked={active} aria-label={c.name} onClick={() => pickColor(c.name)} title={c.name}
                    className={"relative h-10 w-10 rounded-full border-2 shadow-inner transition active:scale-90 " + (active ? "border-pine ring-2 ring-pine/30 scale-105" : "border-stone-300/70 hover:border-pine/60") + (available ? "" : " opacity-45")}
                    style={{ backgroundColor: c.hex || "#ddd" }}>
                    {active && <Check size={16} className="absolute inset-0 m-auto" style={{ color: ["#FFFFFF", "#E9C46A", "#D6C7A8", "#C0C4CC"].includes((c.hex || "").toUpperCase()) ? "#14201C" : "#fff" }} />}
                    {!available && <span className="absolute inset-0 grid place-items-center text-[9px] font-black text-red-600 bg-white/50 rounded-full">✕</span>}
                  </button>
                );
              })}
            </div>
          </div>
        )}
        {sizesInColor.length > 0 && (
          <div className="mt-4">
            <p className="text-xs font-bold uppercase tracking-wide text-stone-500">{(t as any).size || "Taille"}{variant?.size ? <> : <span className="text-ink normal-case">{variant.size}</span></> : ""}</p>
            <div className="mt-2 flex gap-2 overflow-x-auto no-scrollbar pb-1" role="radiogroup" aria-label={t.size}>
              {sizesInColor.map((s) => {
                const vs = inColor.filter((v: any) => v.size === s);
                const avail = vs.some((v: any) => v.active !== false && v.stock > 0);
                const active = variant?.size === s;
                const vPrice = variantPrice(product, vs[0]?.id);
                const vStock = vs.reduce((sum: number, v: any) => sum + (v.active === false ? 0 : v.stock), 0);
                return (
                  <button key={s} role="radio" aria-checked={active} disabled={!avail} onClick={() => pickSize(s)}
                    className={"shrink-0 w-[38%] min-w-[120px] rounded-2xl border-2 p-2.5 text-start transition active:scale-[0.98] " + (active ? "border-pine bg-pine/5 shadow-card" : "border-line bg-white hover:border-pine/50") + (avail ? "" : " opacity-45")}>
                    <span className="block text-[12.5px] font-bold text-ink leading-tight line-clamp-2">{s}</span>
                    <span className="mt-1 block text-[12.5px] font-black text-ink">{madShort(vPrice)}</span>
                    <span className={"mt-0.5 block text-[10.5px] font-bold " + (vStock === 0 ? "text-red-600" : vStock <= threshold ? "text-clay" : "text-pine")}>
                      {vStock === 0 ? t.outOfStock : vStock <= threshold ? `${t.lowStock} · ${vStock}` : t.inStock}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
        {groups.colors.length === 0 && sizesInColor.length === 0 && product.variants.length > 1 && (
          <div className="mt-4">
            <p className="text-xs font-bold uppercase tracking-wide text-stone-500">{groups.plain.length === product.variants.length ? "" : ""}</p>
            <div className="flex flex-wrap gap-2 mt-1.5" role="radiogroup" aria-label="Variante">
              {product.variants.map((v) => {
                const avail = v.active !== false && v.stock > 0; const active = variant?.id === v.id;
                return <button key={v.id} role="radio" aria-checked={active} disabled={!avail} onClick={() => pickPlain(v.id)}
                  className={"rounded-full px-3.5 py-2 text-sm font-bold border transition active:scale-95 " + (active ? "bg-pine text-white border-pine shadow-card" : "border-line bg-white hover:border-pine/50") + (avail ? "" : " opacity-40 line-through")}>{variantLabel(v)}{v.priceDeltaCents ? " (+" + madShort(v.priceDeltaCents) + ")" : ""}</button>;
              })}
            </div>
          </div>
        )}
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <span className={"chip " + (variant?.active === false ? "bg-red-100 text-red-700" : stock === 0 ? "bg-red-100 text-red-700" : stock <= threshold ? "bg-clay/15 text-clay" : "bg-pine/10 text-pine")}>
            {variant?.active === false ? (lang === "ar" ? "غير متاح" : lang === "en" ? "Unavailable" : "Indisponible") : stock === 0 ? t.outOfStock : stock <= threshold ? `${lang === "ar" ? "بقي" : lang === "en" ? "Only" : "Plus que"} ${stock} — ${t.lowStock}` : t.inStock}
          </span>
          <div className="inline-flex items-center gap-1 rounded-full border border-line bg-white px-1" role="group" aria-label={t.quantity}>
            <button type="button" aria-label="-" disabled={qty <= 1} className="h-8 w-8 grid place-items-center font-black hover:text-pine disabled:opacity-30" onClick={() => setQty(Math.max(1, qty - 1))}>−</button>
            <span className="w-7 text-center font-bold tabular-nums" aria-live="polite">{qty}</span>
            <button type="button" aria-label="+" disabled={qty >= Math.max(1, stock)} className="h-8 w-8 grid place-items-center font-black hover:text-pine disabled:opacity-30" onClick={() => setQty(Math.min(Math.max(1, stock), qty + 1))}>+</button>
          </div>
          <span className="text-[11px] text-stone-400">{t.skuLabel} <span dir="ltr">{variant?.sku || product.sku}</span></span>
        </div>
        <p className="mt-3 flex flex-wrap items-baseline gap-2">
          <span className="text-3xl font-black text-ink">{madShort(price)}</span>
          {compare && compare > price && <><span className="text-lg text-stone-400 line-through font-semibold">{madShort(compare)}</span><span className="chip bg-clay text-white">-{off}%</span></>}
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs font-semibold text-stone-600">
          <span className="chip bg-gold/20 text-yellow-900 border border-gold/50"><Banknote size={13} /> {t.cod}</span>
          {freeAboveDh != null && <span className="chip bg-pine/10 text-pine">{t.freeDeliveryFrom} {freeAboveDh} DH</span>}
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" disabled={!purchasable || adding} onClick={() => void add(false)} className="btn-sun px-6 py-3 text-base font-black disabled:opacity-60 disabled:cursor-not-allowed">
            {!purchasable ? <>{t.outOfStock}</> : added ? <><Check size={18} className="animate-check-pop" /> {t.addedToCart}</> : adding ? <><ShoppingBag size={18} className="animate-pulse" /> {t.addToCart}</> : <><ShoppingBag size={18} />{t.addToCart}</>}
          </button>
          <button type="button" disabled={!purchasable || adding} onClick={() => void add(true)} className="btn-dark px-6 py-3 text-base disabled:opacity-60"><Zap size={18} />{t.buyNow}</button>
        </div>
        {/* inline confirmation — the buyer always sees the result, even if the drawer is closed */}
        <div aria-live="polite" className="min-h-0">
          {added && (
            <div role="status" className="mt-2 flex flex-wrap items-center gap-2 rounded-xl border border-pine/30 bg-pine/10 px-3 py-2 text-[12.5px] font-bold text-pine animate-fade-in">
              <Check size={15} /> {t.addedToCart}
              <Link href="/cart" className="ms-auto inline-flex items-center gap-1 rounded-full bg-pine px-3 py-1.5 text-[12px] font-bold text-white">{t.viewCart}</Link>
            </div>
          )}
        </div>

        {/* delivery window + who ships / who sells / returns / payment (Amazon order) */}
        <dl className="mt-4 space-y-1.5 text-[12.5px]">
          {deliveryFeeDh != null && (
            <div className="flex gap-3">
              <dt className="w-32 shrink-0 font-bold text-stone-500">{t.deliveryFee}</dt>
              <dd className="min-w-0 text-ink">
                {deliveryFeeDh > 0
                  ? <b className="font-black">{deliveryFeeDh} DH</b>
                  : <b className="font-black text-pine">{t.deliveryFree}</b>}
                {freeAboveDh != null && deliveryFeeDh > 0 && (
                  <span className="text-[11.5px] text-stone-500"> · {t.freeDeliveryFrom} {freeAboveDh} DH</span>
                )}
              </dd>
            </div>
          )}
          {(deliveryFrom || deliveryTo) && (
            <div className="flex gap-3">
              <dt className="w-32 shrink-0 font-bold text-stone-500">{t.delivery}</dt>
              <dd className="min-w-0 text-ink">
                <b className="font-black">{deliveryFrom}</b>{deliveryTo ? " – " + deliveryTo : ""}
                {deliverTo ? <span className="mt-0.5 flex items-center gap-1 text-[11.5px] text-stone-500"><Pin size={12} className="text-pine" /> {t.deliverTo} {deliverTo}</span> : null}
              </dd>
            </div>
          )}
        </dl>
      </div>
      {lightbox && <GalleryLightbox images={gallery} index={imgIdx} onIndex={setImgIdx} onClose={() => setLightbox(false)} productName={productName(product, lang)} lang={lang} />}
    </div>

    {/* mobile sticky buy bar — the CTA is always one thumb away (Amazon parity) */}
    <div className="lg:hidden fixed bottom-0 inset-x-0 z-[60] border-t border-line bg-white/95 backdrop-blur px-3 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] flex items-center gap-2 shadow-[0_-6px_20px_rgba(0,0,0,0.07)]">
      <div className="min-w-0">
        <p className="text-base font-black text-ink leading-none">{madShort(price * qty)}</p>
        {compare && compare > price && <p className="text-[10.5px] text-stone-400 line-through font-semibold leading-tight">{madShort(compare)}</p>}
      </div>
      <button type="button" disabled={!purchasable || adding} onClick={() => void add(false)} className="btn-sun ms-auto px-4 py-2.5 text-[13.5px] font-black disabled:opacity-60 disabled:cursor-not-allowed flex-1 max-w-[62%] justify-center">
        {!purchasable ? t.outOfStock : added ? <><Check size={16} /> {t.addedToCart}</> : <><ShoppingBag size={16} />{t.addToCart}</>}
      </button>
    </div>
    </>
  );
}

/** Backwards-compatible alias (older imports). */
export function ProductActions({ product }: { product: Product }) {
  return <ProductSection product={product}>{null}</ProductSection>;
}

export function QandA({ productId, questions }: { productId: string; questions: any[] }) {
  const { t, api, user } = useApp();
  const [name, setName] = useState(user?.name || "");
  const [question, setQuestion] = useState("");
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const submit = async () => { try { await api("askQuestion", { productId, name, question }); setDone(true); setQuestion(""); } catch (e: any) { setError(e.message); } };
  return (
    <div>
      {questions.length ? questions.map((qv: any) => (
        <div key={qv.id} className="rounded-2xl bg-white border border-line p-4 mb-3">
          <p className="font-bold text-sm flex gap-2 items-center"><MessageCircleQuestion size={15} className="text-pine" /> {qv.question}</p>
          <p className="text-xs text-stone-400 mt-1">{qv.name} · {new Date(qv.createdAt).toLocaleDateString()}</p>
          {qv.answer ? <p className="mt-2 text-sm bg-sand rounded-xl p-3"><b>{t.answer}:</b> {qv.answer}</p> : <p className="text-xs text-stone-400 mt-1">…</p>}
        </div>
      )) : <p className="text-sm text-stone-500">—</p>}
      <div className="rounded-2xl bg-white border border-line p-4 grid gap-3 sm:grid-cols-[1fr_2fr_auto] items-end">
        <Field label={t.name}><input value={name} onChange={(e) => setName(e.target.value)} className={inputCls} /></Field>
        <Field label={t.askQuestion}><input value={question} onChange={(e) => setQuestion(e.target.value)} className={inputCls} placeholder="…" /></Field>
        <button onClick={submit} className="btn-primary btn-sm">{t.askQuestion}</button>
      </div>
      {done && <p className="mt-2 text-sm text-pine font-bold">✓</p>}{error && <p className="mt-2 text-sm text-red-600 font-bold">{error}</p>}
    </div>
  );
}

export function ReportButton({ targetType, targetId, label }: { targetType: string; targetId: string; label: string }) {
  const { t, api } = useApp();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("Produit suspect / contrefait possible");
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  if (done) return <p className="text-xs text-pine font-bold">✓ {t.reportSent}</p>;
  return (
    <div>
      <button onClick={() => setOpen(!open)} className="inline-flex items-center gap-1 text-xs font-bold text-stone-500 hover:text-red-600"><Flag size={13} /> {label}</button>
      {open && <div className="mt-2 rounded-2xl bg-white border border-line shadow-card p-3 grid gap-2 max-w-sm animate-fade-up">
        <select value={reason} onChange={(e) => setReason(e.target.value)} className={inputCls} aria-label={t.reportReason}>
          <option>{t.reportProductSuspicious}</option><option>{t.reportMerchantSuspicious}</option><option>{t.reportMisleading}</option><option>{t.reportInappropriate}</option><option>{t.reportOther}</option>
        </select>
        <button className="btn-danger w-full" onClick={async () => { try { await api("report", { targetType, targetId, reason }); setDone(true); } catch (e: any) { setError(e.message); } }}>{t.report}</button>
        {error && <p className="text-xs text-red-600">{error}</p>}
      </div>}
    </div>
  );
}
export { Stars };

/** Reviews section: distribution bars, verified-purchase badges, merchant
 *  responses, photo reviews, report links. Data is server-passed (visible only). */
export function ProductReviews({ product, reviews }: { product: Product; reviews: any[] }) {
  const { t, lang } = useApp();
  const dist = [5, 4, 3, 2, 1].map((s) => ({ s, n: reviews.filter((r) => r.rating === s).length }));
  const total = reviews.length;
  const avg = total ? reviews.reduce((a, r) => a + r.rating, 0) / total : 0;
  return (
    <div>
      {total > 0 ? (
        <div className="rounded-2xl bg-white border border-line p-4 flex flex-wrap gap-5 items-center">
          <div className="text-center">
            <p className="text-4xl font-black text-pine">{avg.toFixed(1)}</p>
            <Stars avg={avg} count={total} />
            <p className="text-[11px] text-stone-400 mt-0.5">{total} {t.reviewsTitle}</p>
          </div>
          <div className="flex-1 min-w-52 space-y-1" aria-hidden="true">
            {dist.map((d) => (
              <div key={d.s} className="flex items-center gap-2 text-[11px] font-bold text-stone-500">
                <span className="w-6">{d.s} ★</span>
                <div className="flex-1 h-2 rounded-full bg-sand overflow-hidden"><div className="h-full bg-gold rounded-full transition-all duration-500" style={{ width: (total ? (d.n / total) * 100 : 0) + "%" }} /></div>
                <span className="w-6 text-end">{d.n}</span>
              </div>
            ))}
          </div>
          <p className="text-[11px] text-stone-400 max-w-56">{t.ratingsFromOrders}</p>
        </div>
      ) : null}
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {reviews.map((r) => (
          <article key={r.id} className="rounded-2xl bg-white border border-line p-4 card-hover">
            <div className="flex items-center gap-2 flex-wrap">
              <Stars avg={r.rating} count={0} />
              {r.verifiedPurchase && <span className="chip bg-pine/10 text-pine border border-pine/20">✓ {t.verifiedPurchase}</span>}
              {r.variantName && <span className="chip bg-sand text-stone-600">{r.variantName}</span>}
            </div>
            <p className="text-sm mt-1.5 leading-relaxed">{r.comment}</p>
            {!!r.images?.length && (
              <div className="mt-2 flex gap-1.5">
                {r.images.map((src: string, i: number) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={i} src={src} alt={(lang === "ar" ? "صورة الزبون" : lang === "en" ? "Customer photo" : "Photo client") + " " + (i + 1)} loading="lazy" className="h-16 w-16 rounded-lg object-cover border border-line" />
                ))}
              </div>
            )}
            <p className="text-xs text-stone-400 mt-2">{r.name} · {new Date(r.createdAt).toLocaleDateString(lang === "ar" ? "ar-MA" : lang === "en" ? "en-GB" : "fr-MA")}</p>
            {r.merchantResponse && (
              <div className="mt-2 rounded-xl bg-sand/70 border border-line p-3 text-sm">
                <b className="text-xs text-pine">{t.merchantResponse} — {r.merchantResponse.byName}</b>
                <p className="mt-0.5">{r.merchantResponse.body}</p>
              </div>
            )}
            <div className="mt-2"><ReportButton targetType="review" targetId={r.id} label={t.report} /></div>
          </article>
        ))}
      </div>
      {!total && (
        <div className="rounded-2xl bg-white border border-line p-4">
          <p className="text-sm font-semibold text-stone-600">{t.noReviewsYet}</p>
          <p className="mt-1 text-xs text-stone-400">{t.leaveReviewAfterDelivery}</p>
        </div>
      )}
    </div>
  );
}

/** Write a review: only for delivered orders the signed-in user owns, one per
 *  order+product (enforced server-side). Optional photo upload. */
export function WriteReview({ product }: { product: Product }) {
  const { t, api, user, toast, lang } = useApp();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [orders, setOrders] = useState<any[] | null>(null);
  const [orderId, setOrderId] = useState("");
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [images, setImages] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  const load = async () => {
    setOpen(true); setMsg("");
    try {
      const d = await api("orders:mine", {}, "GET");
      const list = (d.orders || []).filter((o: any) => o.status === "delivered" && (o.items || []).some((i: any) => i.productId === product.id));
      setOrders(list); if (list[0]) setOrderId(list[0].id);
    } catch (e: any) { setMsg(e.message); setOrders([]); }
  };
  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    for (const f of Array.from(files).slice(0, 4 - images.length)) {
      try {
        const fd = new FormData(); fd.append("file", f);
        const res = await fetch("/api/upload", { method: "POST", body: fd });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(d.error || "Upload impossible.");
        setImages((prev) => [...prev, d.url].slice(0, 4));
      } catch (e: any) { toast(e.message, "err"); }
    }
  };
  const submit = async () => {
    if (!orderId) { setMsg("—"); return; }
    setBusy(true);
    try {
      await api("orders:review", { orderId, productId: product.id, rating, comment, images });
      toast("✓ Merci !", "ok"); setOpen(false); router.refresh();
    } catch (e: any) { setMsg(e.message); }
    setBusy(false);
  };
  if (!user) return null;
  if (!open) return <button onClick={() => void load()} className="btn-dark btn-sm mt-2">{t.writeReview}</button>;
  return (
    <div className="mt-3 rounded-2xl bg-white border border-line shadow-card p-4 space-y-3 animate-fade-up">
      {orders === null ? <p className="text-sm text-stone-500">…</p>
        : orders.length === 0 ? <p className="text-sm text-stone-500">{t.leaveReviewAfterDelivery}</p>
        : (
          <>
            <Field label={t.orders}>
              <select value={orderId} onChange={(e) => setOrderId(e.target.value)} className={inputCls}>
                {orders.map((o: any) => <option key={o.id} value={o.id}>{o.number || o.id} · {new Date(o.createdAt).toLocaleDateString()}</option>)}
              </select>
            </Field>
            <div>
              <p className="text-xs font-bold mb-1">{t.yourRating}</p>
              <StarPicker value={rating} onChange={setRating} />
            </div>
            <Field label={t.writeReview}>
              <textarea value={comment} onChange={(e) => setComment(e.target.value)} rows={3} maxLength={1000} className={inputCls} />
            </Field>
            <div>
              <label className="text-xs font-bold block mb-1">{ lang === "ar" ? "صور (اختياري)" : lang === "en" ? "Photos (optional)" : "Photos (optionnel)"}</label>
              <div className="flex flex-wrap gap-1.5 items-center">
                {images.map((u, i) => (
                  <span key={i} className="relative inline-block">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={u} alt="" className="h-14 w-14 rounded-lg object-cover border border-line" />
                    <button aria-label="×" onClick={() => setImages(images.filter((_, j) => j !== i))} className="absolute -top-1.5 -end-1.5 h-5 w-5 rounded-full bg-red-600 text-white text-[11px] font-black leading-none">×</button>
                  </span>
                ))}
                {images.length < 4 && <input type="file" accept="image/*" multiple aria-label="Photo" onChange={(e) => void upload(e.target.files)} className="text-xs" />}
              </div>
            </div>
            {msg && <p className="text-sm font-semibold text-red-600">{msg}</p>}
            <div className="flex gap-2">
              <button disabled={busy} onClick={() => void submit()} className="btn-primary btn-sm">{t.writeReview}</button>
              <button onClick={() => setOpen(false)} className="btn-ghost btn-sm">{t.cancel}</button>
            </div>
          </>
        )}
    </div>
  );
}


type GalImg = { url: string; alt?: string; colorName?: string };

/** Fullscreen gallery (Amazon-style): large image, click-to-zoom with
 *  cursor tracking, prev/next, counter, color caption, thumbnail strip,
 *  keyboard (Esc/Arrows, RTL-aware). Scroll locked while open. */
export function GalleryLightbox({ images, index, onClose, onIndex, productName, lang }: { images: GalImg[]; index: number; onClose: () => void; onIndex: (i: number) => void; productName: string; lang: string }) {
  const [zoomed, setZoomed] = useState(false);
  const [origin, setOrigin] = useState("50% 50%");
  const n = images.length;
  const cur = images[Math.min(index, Math.max(0, n - 1))];
  const prev = () => { setZoomed(false); onIndex((index - 1 + n) % n); };
  const next = () => { setZoomed(false); onIndex((index + 1) % n); };
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const rtl = lang === "ar";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight") rtl ? prev() : next();
      else if (e.key === "ArrowLeft") rtl ? next() : prev();
    };
    window.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = prevOverflow; window.removeEventListener("keydown", onKey); };
  }, [lang, index, n]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!cur) return null;
  const onMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setOrigin(`${((e.clientX - r.left) / r.width) * 100}% ${((e.clientY - r.top) / r.height) * 100}%`);
  };
  return (
    <div className="fixed inset-0 z-[80] bg-ink/92 backdrop-blur-sm animate-fade-in flex flex-col" role="dialog" aria-modal="true" aria-label={productName}>
      <div className="flex items-center justify-between p-3 sm:p-4 text-white">
        <span className="chip bg-white/15 text-white font-extrabold">{index + 1} / {n}</span>
        <b className="font-display hidden sm:block truncate max-w-md">{productName}</b>
        <button onClick={onClose} aria-label={lang === "ar" ? "إغلاق" : lang === "en" ? "Close" : "Fermer"} className="icon-btn bg-white/10 hover:bg-white/20 text-white"><X size={19} /></button>
      </div>
      <div className="relative flex-1 min-h-0 flex items-center justify-center px-12 sm:px-20 pb-2" onClick={() => setZoomed(false)}>
        <div className="relative max-h-full [@media(pointer:fine)]:cursor-zoom-in"
          onMouseMove={onMove}
          onClick={(e) => { e.stopPropagation(); setZoomed(!zoomed); }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={cur.url} alt={cur.alt || productName}
            className="max-h-[68vh] w-auto rounded-2xl shadow-pop transition-transform duration-200 ease-out"
            style={{ transform: zoomed ? "scale(2.1)" : "scale(1)", transformOrigin: origin }} />
        </div>
        {n > 1 && <>
          <button aria-label={lang === "ar" ? "السابق" : lang === "en" ? "Previous image" : "Image précédente"} onClick={(e) => { e.stopPropagation(); prev(); }} className="absolute top-1/2 -translate-y-1/2 start-2 sm:start-4 icon-btn bg-white/90 shadow-card z-10"><ChevronLeft size={20} className="rtl:rotate-180" /></button>
          <button aria-label={lang === "ar" ? "التالي" : lang === "en" ? "Next image" : "Image suivante"} onClick={(e) => { e.stopPropagation(); next(); }} className="absolute top-1/2 -translate-y-1/2 end-2 sm:end-4 icon-btn bg-white/90 shadow-card z-10"><ChevronRight size={20} className="rtl:rotate-180" /></button>
        </>}
      </div>
      {cur.colorName && <p className="text-center text-gold font-bold text-sm pb-1">{cur.colorName}</p>}
      {n > 1 && (
        <div className="flex justify-center gap-2 px-4 pb-4 overflow-x-auto no-scrollbar">
          {images.map((g, i) => (
            <button key={i} onClick={() => { setZoomed(false); onIndex(i); }} aria-label={`${lang === "ar" ? "صورة" : lang === "en" ? "Image" : "Image"} ${i + 1}`} aria-current={i === index ? "true" : undefined}
              className={"relative w-16 h-12 shrink-0 rounded-lg overflow-hidden border-2 transition " + (i === index ? "border-gold ring-2 ring-gold/40" : "border-white/25 hover:border-white/60")}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={g.url} alt="" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
