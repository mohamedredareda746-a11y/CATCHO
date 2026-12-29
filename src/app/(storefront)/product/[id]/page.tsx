import Link from "next/link";
import { notFound } from "next/navigation";
import { ShieldCheck, Store as StoreIcon, Banknote, MapPin, BadgeCheck } from "lucide-react";
import { catalog, catName, reviewsFor, ratingOf } from "@/lib/server";
import { DICTS, isLang } from "@/lib/i18n";
import { cookies } from "next/headers";
import { ProductSection, ProductReviews, WriteReview, ReportButton } from "@/components/ProductClient";
import { ProductTabs } from "@/components/ProductTabs";
import { summarizeReviews, joinAspects } from "@/lib/reviewSummary";
import { ProductCard, Stars } from "@/components/ui";
import { Reveal } from "@/components/ui/anim";
import { madShort, productStock, attributeLabel } from "@/lib/logic";
import { ChevronDown, Heart, Share2, Info } from "lucide-react";
import { loadDB } from "@/lib/db";
import { cleanBrandName, usableDescription, stripDemoTag, productName, productText } from "@/lib/displayText";
import { SmartImage } from "@/components/ui/SmartImage";
import { BundleAddButton } from "@/components/BundleAddButton";
import { getProductById } from "@/lib/catalogQuery";
import type { Metadata } from "next";

export const dynamic = "force-dynamic";

const canonicalOf = (p: { slug?: string; id: string }) => "/product/" + (p.slug || p.id);

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const p = await getProductById(params.id).catch(() => null);
  if (!p) return { title: "Produit | Catch Tanger" };
  // never leak demo wording into <title>, meta description or share cards
  const metaLang = (() => { try { const v = cookies().get("catch_lang")?.value; return v === "fr" || v === "en" ? v : "ar"; } catch { return "ar"; } })();
  const name = productName(p, metaLang);
  const lang = metaLang;
  const desc = (usableDescription(p.metaDescription) || productText(p, "short", lang) || productText(p, "long", lang) || name).slice(0, 160);
  const img = p.gallery?.[0]?.url || p.images[0];
  const kw = [p.brand, ...(p.keywords || []), ...(p.tags || [])].filter(Boolean).join(", ");
  return {
    title: p.seoTitle || `${name} — ${madShort(p.priceCents)} | Catch Tanger`,
    description: desc,
    keywords: kw || undefined,
    alternates: { canonical: canonicalOf(p) },
    openGraph: {
      title: stripDemoTag(p.seoTitle) || name,
      description: desc,
      type: "website",
      images: img ? [{ url: img, alt: stripDemoTag(p.gallery?.[0]?.alt) || name }] : undefined,
    },
  };
}

export default function ProductPage({ params }: { params: { id: string } }) {
  const { db, merchants, products, lang } = catalog();
  const t = DICTS[lang];
  const p = products.find((x) => x.id === params.id || x.slug === params.id) || db.products.find((x) => (x.id === params.id || x.slug === params.id) && x.status === "active");
  if (!p) notFound();
  const name = productName(p, lang);
  const m = merchants.get(p.merchantId);
  const cat = db.categories.find((c) => c.id === p.categoryId);
  const parent = cat?.parentId ? db.categories.find((c) => c.id === cat.parentId) : undefined;
  // Related: same category scope (parent includes subcategories), preferring same store → brand → in stock → proven sales.
  const scopeIds = new Set<string>([p.categoryId]);
  if (parent) { scopeIds.add(parent.id); db.categories.filter((c) => c.parentId === parent.id).forEach((c) => scopeIds.add(c.id)); }
  else db.categories.filter((c) => c.parentId === p.categoryId).forEach((c) => scopeIds.add(c.id));
  const related = products
    .filter((x) => x.id !== p.id && scopeIds.has(x.categoryId))
    .sort((a, b) => {
      const score = (x: typeof a) =>
        (x.merchantId === p.merchantId ? 4 : 0) + (x.brand === p.brand ? 2 : 0) +
        (productStock(x) > 0 ? 2 : 0) + Math.min(x.salesCount, 20) * 0.1;
      return score(b) - score(a);
    })
    .slice(0, 4);
  const reviews = reviewsFor(p.id);
  const avg = ratingOf(p);
  const settings = (db as any).settings || {};
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name,
    description: productText(p, "short", lang) || productText(p, "long", lang),
    sku: p.sku,
    brand: { "@type": "Brand", name: p.brand },
    ...(p.gallery?.[0]?.url || p.images[0] ? { image: [p.gallery?.[0]?.url || p.images[0]] } : {}),
    ...(p.ratingCount > 0 ? { aggregateRating: { "@type": "AggregateRating", ratingValue: avg.toFixed(1), reviewCount: p.ratingCount } } : {}),
    offers: {
      "@type": "Offer",
      url: canonicalOf(p),
      priceCurrency: "MAD",
      price: (p.priceCents / 100).toFixed(2),
      availability: productStock(p) > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      ...(m ? { seller: { "@type": "Organization", name: cleanBrandName(m.name) } } : {}),
    },
  };
  // ---- delivery window + "customers say" summary + bundles (Amazon-style layers)
  const lang2 = lang; // language comes from the app cookie, already resolved
  const fmtDate = (days: number) =>
    new Intl.DateTimeFormat(lang2 === "ar" ? "ar-MA" : lang2 === "en" ? "en-GB" : "fr-MA", { day: "numeric", month: "short" }).format(
      new Date(Date.now() + days * 86400000)
    );
  const deliveryFrom = fmtDate(m?.city === "Tanger" ? 2 : 4);
  const deliveryTo = fmtDate(m?.city === "Tanger" ? 4 : 7);
  const deliverToCity = (() => {
    try { const c = cookies().get("catch_city")?.value; return c ? decodeURIComponent(c) : "Tanger"; } catch { return "Tanger"; }
  })();
  const deliveryFeeDh = (() => {
    const st: any = (db as any).settings || {};
    const fee = deliverToCity === "Tanger" ? st.deliveryFeeTangierCents : st.deliveryFeeOtherCents;
    return typeof fee === "number" ? Math.round(fee / 100) : undefined;
  })();
  const galleryImages = [...new Set([...(p.gallery || []).map((g) => g.url), ...(p.images || [])].filter(Boolean))].slice(0, 10);
  const summary = summarizeReviews(reviews as any[], lang2);
  const bundle = related.slice(0, 3);
  const bundleTotal = [p, ...bundle].reduce((sum, x) => sum + x.priceCents, 0);
  // three different shelves, never the same cards twice on one page
  const bundleIds = new Set(bundle.map((x) => x.id));
  const alsoBought = related.filter((x) => !bundleIds.has(x.id)).slice(0, 6);
  const shownIds = new Set([...bundleIds, ...alsoBought.map((x) => x.id)]);
  const similarRest = related.filter((x) => !shownIds.has(x.id));
  const similar = (similarRest.length >= 4 ? similarRest : related.filter((x) => !bundleIds.has(x.id))).slice(0, 8);

  const specs: [string, string][] = [
    ...(p.brand ? [[lang === "ar" ? "العلامة" : lang === "en" ? "Brand" : "Marque", p.brand] as [string, string]] : []),
    ...(cat ? [[lang === "ar" ? "الفئة" : lang === "en" ? "Category" : "Catégorie", cat.name[lang]] as [string, string]] : []),
    ...(p.sku ? [[t.skuLabel, p.sku] as [string, string]] : []),
    ...Object.entries(p.attributes || {}).filter(([, v]) => String(v).trim()).map(([k, v]) => [attributeLabel(k, lang), stripDemoTag(String(v))] as [string, string]).filter(([, v]) => v),
  ];
  return (
    <div className="mx-auto max-w-7xl px-3 sm:px-6 pt-6 pb-28 lg:pb-8">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <ProductTabs />
      <nav aria-label="Breadcrumb" className="mt-3 text-xs text-stone-500 flex gap-1 flex-wrap items-center">
        <Link href="/shop" className="hover:text-pine font-semibold">{t.shop}</Link> ›{" "}
        {parent && <><Link href={"/shop?category=" + parent.id} className="hover:text-pine font-semibold">{catName(parent.name, lang)}</Link> ›{" "}</>}
        {cat && <><Link href={"/shop?category=" + cat.id} className="hover:text-pine font-semibold">{catName(cat.name, lang)}</Link> ›{" "}</>}
        <span className="text-ink font-semibold line-clamp-1">{name}</span>
      </nav>

      <section id="top" className="scroll-mt-32">
      <ProductSection product={p} freeAboveDh={settings.freeDeliveryAboveCents ? Math.round(settings.freeDeliveryAboveCents / 100) : undefined}
        deliveryFrom={deliveryFrom} deliveryTo={deliveryTo} deliverTo={deliverToCity} deliveryFeeDh={deliveryFeeDh}
>
        <div className="flex items-center gap-2 text-xs text-stone-500 flex-wrap">
          <span className="chip bg-sand font-bold">{p.brand}</span>
          {cat && <Link href={"/shop?category=" + cat.id} className="chip bg-pine/10 text-pine hover:bg-pine/20 transition">{catName(cat.name, lang)}</Link>}
        </div>
        <h1 className="font-display text-3xl sm:text-4xl font-black mt-2 leading-tight">{name}</h1>
        {productText(p, "short", lang) && <p className="mt-2 text-stone-600 leading-relaxed">{productText(p, "short", lang)}</p>}
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
          <Stars avg={avg} count={p.ratingCount} />
          <a href="#reviews" className="text-xs text-stone-400 hover:text-pine font-semibold">{p.ratingCount > 0 ? `${p.ratingCount} ${t.ratingsFromOrders}` : t.noReviewsYet}</a>
          <span className="text-xs text-stone-400">· {p.sku}</span>
        </div>
      </ProductSection>
      </section>

      {m && (() => {
        const storeName = cleanBrandName(m.name);
        const initials = storeName.split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
        return (
          <section aria-label={t.soldBy} className="mt-6 max-w-sm rounded-2xl bg-sun border border-[#E8C40C] shadow-soft text-ink overflow-hidden">
            {/* header strip: who sells, and the verified tick */}
            <div className="flex items-center gap-1.5 px-3 py-1.5 bg-ink/[0.06] border-b border-ink/10">
              <StoreIcon size={12} className="text-ink/70" />
              <span className="text-[10px] font-black uppercase tracking-wide text-ink/70">{t.soldBy}</span>
              {m.verificationStatus === "verified" && (
                <BadgeCheck size={13} className="ms-auto text-pine" aria-label={t.verifiedSeller} />
              )}
            </div>

            <div className="p-3">
              {/* store identity: monogram + name + where it is */}
              <div className="flex items-center gap-2.5">
                <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white border border-ink/10 font-display text-[13px] font-black text-pine">
                  {initials}
                </span>
                <div className="min-w-0 flex-1">
                  <Link href={"/store/" + m.slug} className="block truncate font-bold text-[13.5px] leading-tight text-ink hover:underline">{storeName}</Link>
                  <p className="mt-0.5 flex items-center gap-1 text-[10.5px] font-semibold text-ink/70">
                    <MapPin size={11} className="text-pine shrink-0" /> {m.city} · {m.district}
                  </p>
                </div>
              </div>

              {/* actions: one primary, one quiet */}
              <div className="mt-2.5 flex items-center gap-2">
                <Link href={"/store/" + m.slug} className="rounded-full bg-ink px-3 py-1.5 text-[11px] font-bold text-white hover:bg-pine transition min-h-[30px] inline-flex items-center">{t.visitStore}</Link>
                <span className="text-[10.5px] font-semibold text-ink/60 hover:text-ink">
                  <ReportButton targetType="merchant" targetId={m.id} label={t.report} />
                </span>
              </div>

              {/* payment, separated by a rule so it reads as a fact not a button */}
              <div className="mt-2.5 flex items-center gap-1.5 border-t border-ink/10 pt-2 text-[10.5px] font-bold text-ink/80">
                <Banknote size={12} className="text-pine shrink-0" /> {t.cod}
              </div>
            </div>
          </section>
        );
      })()}

      {/* ---------------------------------------------------------------- DETAILS */}
      <section id="details" className="mt-10 scroll-mt-32">
        <h2 className="font-display text-2xl font-black">{t.productDetails}</h2>

        <details open className="group mt-4 rounded-2xl bg-white border border-line overflow-hidden">
          <summary className="flex items-center justify-between gap-2 px-4 py-3 cursor-pointer list-none font-bold min-h-[48px]">
            {t.topHighlights}
            <ChevronDown size={18} className="text-stone-400 transition group-open:rotate-180" aria-hidden />
          </summary>
          <div className="px-4 pb-4 border-t border-line/70 pt-3">
            <dl className="divide-y divide-line/60 text-[13px]">
              {specs.map(([k, v], i) => (
                <div key={i} className="flex gap-3 py-1.5">
                  <dt className="w-32 shrink-0 font-bold text-stone-500">{k}</dt>
                  <dd className="min-w-0 text-ink">{v}</dd>
                </div>
              ))}
            </dl>
            {productText(p, "short", lang) && (
              <p className="mt-3 text-[13px] leading-relaxed text-stone-700">{productText(p, "short", lang)}</p>
            )}
          </div>
        </details>

        {p.specs && (
          <details className="group mt-3 rounded-2xl bg-white border border-line overflow-hidden">
            <summary className="flex items-center justify-between gap-2 px-4 py-3 cursor-pointer list-none font-bold min-h-[48px]">
              {t.specs}
              <ChevronDown size={18} className="text-stone-400 transition group-open:rotate-180" aria-hidden />
            </summary>
            <p className="px-4 pb-4 border-t border-line/70 pt-3 text-[13px] text-stone-700 whitespace-pre-wrap">{p.specs}</p>
          </details>
        )}

        {productText(p, "long", lang) && (
          <details className="group mt-3 rounded-2xl bg-white border border-line overflow-hidden">
            <summary className="flex items-center justify-between gap-2 px-4 py-3 cursor-pointer list-none font-bold min-h-[48px]">
              {t.productDesc}
              <ChevronDown size={18} className="text-stone-400 transition group-open:rotate-180" aria-hidden />
            </summary>
            <div className="px-4 pb-4 border-t border-line/70 pt-3">
              {productText(p, "short", lang) && <p className="text-[13px] font-semibold text-stone-800">{productText(p, "short", lang)}</p>}
              <p className="mt-1.5 text-[13px] leading-relaxed text-stone-700 whitespace-pre-wrap">{productText(p, "long", lang)}</p>
            </div>
          </details>
        )}

        {m && (
          <details className="group mt-3 rounded-2xl bg-white border border-line overflow-hidden">
            <summary className="flex items-center justify-between gap-2 px-4 py-3 cursor-pointer list-none font-bold min-h-[48px]">
              {t.aboutBrand}
              <ChevronDown size={18} className="text-stone-400 transition group-open:rotate-180" aria-hidden />
            </summary>
            <div className="px-4 pb-4 border-t border-line/70 pt-3 text-[13px] text-stone-700 space-y-1.5">
              <p className="font-bold text-ink">{cleanBrandName(m.name)}</p>
              {usableDescription(m.description) && <p className="leading-relaxed">{usableDescription(m.description)}</p>}
              <p className="text-stone-500">{m.city} · {m.district}</p>
            </div>
          </details>
        )}

        {galleryImages.length > 0 && (
          <details className="group mt-3 rounded-2xl bg-white border border-line overflow-hidden">
            <summary className="flex items-center justify-between gap-2 px-4 py-3 cursor-pointer list-none font-bold min-h-[48px]">
              {t.imageGallery}
              <ChevronDown size={18} className="text-stone-400 transition group-open:rotate-180" aria-hidden />
            </summary>
            <div className="px-4 pb-4 border-t border-line/70 pt-3 grid grid-cols-3 sm:grid-cols-5 gap-2">
              {galleryImages.map((src, i) => (
                <span key={i} className="relative aspect-square rounded-xl overflow-hidden border border-line bg-sand">
                  <SmartImage src={src} alt={name + " " + (i + 1)} fill sizes="120px" className="object-cover" />
                </span>
              ))}
            </div>
          </details>
        )}
      </section>

      {/* ---------------------------------------------------------------- EXPLORE */}
      <section id="explore" className="mt-10 scroll-mt-32">
        {bundle.length >= 2 && (
          <>
            <h2 className="font-display text-2xl font-black">{t.alsoBought}</h2>
            <p className="text-[12px] text-stone-500 mt-0.5">{t.buyTogether}</p>
            <div className="mt-3 rounded-2xl bg-white border border-line p-3 sm:p-4">
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                {[p, ...bundle].map((x, i) => (
                  <div key={x.id} className="flex items-center gap-2 shrink-0">
                    {i > 0 && <span className="text-stone-400 font-black text-lg" aria-hidden>+</span>}
                    <Link href={canonicalOf(x)} className="block w-24 shrink-0">
                      <span className="relative block w-24 h-24 rounded-xl overflow-hidden border border-line bg-sand">
                        {x.images[0] && <SmartImage src={x.images[0]} alt={productName(x, lang)} fill sizes="96px" className="object-cover" />}
                      </span>
                      <span className="mt-1 block text-[10.5px] font-semibold text-stone-600 line-clamp-2 leading-tight">{productName(x, lang)}</span>
                    </Link>
                  </div>
                ))}
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line/70 pt-3">
                <span className="text-[13px] font-bold">
                  {t.buyAllThree}: <b className="text-ink text-base">{madShort(bundleTotal)}</b>
                </span>
                <BundleAddButton items={[p, ...bundle].map((x) => ({ productId: x.id, variantId: (x.variants || []).find((v: any) => v.stock > 0)?.id || x.variants?.[0]?.id }))} />
              </div>
            </div>
          </>
        )}

        {alsoBought.length > 0 && (
          <div className="mt-8">
            <h2 className="font-display text-2xl font-black">{t.mightLike}</h2>
            <div className="mt-3 flex gap-3 overflow-x-auto no-scrollbar pb-2 -mx-3 px-3 sm:mx-0 sm:px-0">
              {alsoBought.map((x) => (
                <div key={x.id} className="shrink-0 w-[46%] sm:w-52">
                  <ProductCard product={x} merchant={merchants.get(x.merchantId)} compact />
                </div>
              ))}
            </div>
          </div>
        )}

        {similar.length > 0 && (
          <div className="mt-8">
            <h2 className="font-display text-2xl font-black">{t.related}</h2>
            <div className="mt-3 grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              {similar.map((x) => <ProductCard key={x.id} product={x} merchant={merchants.get(x.merchantId)} />)}
            </div>
          </div>
        )}
      </section>

      {/* ---------------------------------------------------------------- REVIEWS */}
      <Reveal>
      <section className="mt-10 scroll-mt-32" id="reviews">
        <h2 className="font-display text-2xl font-black">{t.tabReviews}</h2>

        {summary.total > 0 && (
          <div className="mt-3 rounded-2xl bg-white border border-line p-4">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-2xl font-black text-ink">{summary.average.toFixed(1)}</span>
              <Stars avg={summary.average} count={summary.total} />
              <span className="text-[12px] text-stone-500">{summary.total}</span>
            </div>
            <h3 className="mt-3 font-bold text-[14px]">{t.customersSay}</h3>
            <p className="mt-1 text-[12.5px] text-stone-600 leading-relaxed">
              {t.customersSayIntro} {joinAspects(summary.aspects.slice(0, 3).map((a) => a.label), lang)}.
            </p>
            {summary.aspects.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {summary.aspects.map((a) => (
                  <span key={a.key} className="rounded-full bg-sand border border-line px-2.5 py-1 text-[11.5px] font-bold text-stone-700">
                    ↗ {a.label} <span className="text-stone-400">({a.count})</span>
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="mt-3 rounded-2xl border border-line bg-white p-4 flex gap-2 items-start">
          <Info size={16} className="text-pine shrink-0 mt-0.5" aria-hidden />
          <div>
            <p className="font-bold text-[13px]">{t.reviewsHowWork}</p>
            <p className="mt-1 text-[12.5px] text-stone-600 leading-relaxed">{t.reviewsHowWorkBody}</p>
          </div>
        </div>

        <div className="mt-4">
          <ProductReviews product={p} reviews={reviews} />
          <WriteReview product={p} />
        </div>
      </section>
      </Reveal>

      {/* ---------------------------------------------------------------- you are here */}
      <nav aria-label={t.youAreHere} className="mt-10 border-t border-line pt-4 text-xs text-stone-500">
        <p className="font-bold text-ink mb-1">{t.youAreHere}</p>
        <div className="flex flex-wrap items-center gap-1">
          <Link href="/" className="hover:text-pine font-semibold">{t.home}</Link> ›
          <Link href="/shop" className="hover:text-pine font-semibold">{t.shop}</Link> ›
          {parent && <><Link href={"/shop?category=" + parent.id} className="hover:text-pine font-semibold">{catName(parent.name, lang)}</Link> ›</>}
          {cat && <><Link href={"/shop?category=" + cat.id} className="hover:text-pine font-semibold">{catName(cat.name, lang)}</Link> ›</>}
          <span className="text-ink font-semibold line-clamp-1">{name}</span>
        </div>
      </nav>

      <div className="mt-6 flex justify-between items-center">
        <ReportButton targetType="product" targetId={p.id} label={t.report} />
        <span className="text-[11px] text-stone-400">SKU {p.sku}</span>
      </div>
    </div>
  );
}
