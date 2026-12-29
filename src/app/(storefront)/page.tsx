import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { cookies } from "next/headers";
import { catalog, catName, ratingOf } from "@/lib/server";
import { sellerTypeLabel, bestSellerList } from "@/lib/logic";
import { DICTS } from "@/lib/i18n";
import { ProductCard } from "@/components/ui";
import { RecentlyViewed } from "@/components/RecentlyViewed";
import { SafeImg } from "@/components/SafeImg";

export const dynamic = "force-dynamic";

type Tile = { label: string; img?: string; href: string; fallback: string };

export default function Home() {
  const cityCookie = cookies().get("catch_city")?.value;
  const nearbyCity = cityCookie ? decodeURIComponent(cityCookie) : "Tanger";
  const { db, merchants, products, ranked, lang } = catalog();
  const t = DICTS[lang];

  // AUD-02: sales/views/ratings on `products` are real signals only (orders,
  // product-view events, published reviews). Best sellers = products with at
  // least one real sale; ratings = products with at least one real review.
  const byPopularity = [...products].sort((a, b) => (b.salesCount * 10 + b.views) - (a.salesCount * 10 + a.views));
  const bestSellers = bestSellerList(products);
  const newestAll = [...products].sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
  const ratedList = products.filter((p) => ratingOf(p) > 0).sort((a, b) => ratingOf(b) - ratingOf(a));
  const stores = db.merchants
    .filter((m) => m.status === "active" && m.verificationStatus === "verified")
    .sort((a, b) => ((b.city.toLowerCase() === nearbyCity.toLowerCase() ? 1 : 0) - (a.city.toLowerCase() === nearbyCity.toLowerCase() ? 1 : 0)))
    .slice(0, 4);

  const topCats = db.categories.filter((c) => !c.parentId && c.active !== false);
  const scopeCount = (cid: string) => products.filter((p) => p.categoryId === cid || db.categories.find((c) => c.id === p.categoryId)?.parentId === cid).length;
  const CAT_FALLBACK: Record<string, string> = {
    electronique: "/img/categories/electronique.jpg",
    mode: "/img/categories/mode.jpg",
    maison: "/img/categories/maison.jpg",
    cosmetique: "/img/categories/cosmetique.jpg",
    terroir: "/img/categories/terroir.jpg",
    artisanat: "/img/categories/artisanat.jpg",
  };
  const FALLBACK_IMG = CAT_FALLBACK.electronique;
  const STORE_FALLBACK = "/img/covers/medina-crafts-tanger.jpg";
  const catImage = (c: any): string | undefined =>
    c.image ||
    products.find((x) => x.categoryId === c.id)?.images[0] ||
    products.find((x) => db.categories.find((y) => y.id === x.categoryId)?.parentId === c.id)?.images[0] ||
    CAT_FALLBACK[c.slug] ||
    (c.parentId ? CAT_FALLBACK[db.categories.find((x) => x.id === c.parentId)?.slug || ""] : undefined);

  const catById = new Map(db.categories.map((c) => [c.id, c]));
  const cn = (cid?: string) => {
    const c = cid ? catById.get(cid) : undefined;
    return c ? catName(c.name, lang) : "";
  };
  const fbForCat = (cid?: string) => {
    const c = cid ? catById.get(cid) : undefined;
    const top = c?.parentId ? catById.get(c.parentId) : c;
    return (top && CAT_FALLBACK[top.slug]) || FALLBACK_IMG;
  };
  const imgOf = (p: any): string | undefined => p?.gallery?.[0]?.url || p?.images?.[0];
  const scopeProducts = (cid: string) => byPopularity.filter((p) => p.categoryId === cid || catById.get(p.categoryId)?.parentId === cid);

  // ---- unique-image allocation: a photo (and product) is shown in ONE card tile only ----
  const usedImg = new Set<string>();
  const usedProd = new Set<string>();
  const take = (url?: string | null): string | undefined => {
    if (url && !usedImg.has(url)) { usedImg.add(url); return url; }
    return undefined;
  };
  // ---- banner allocation (first claim on images) ----
  const heroProd = byPopularity[0];
  const heroImg = heroProd ? take(imgOf(heroProd)) : undefined;
  if (heroProd && heroImg) usedProd.add(heroProd.id);
  // Banner tiles use a product photo from the category (the category cover is
  // reserved for the big showcase row below, so the same picture never appears twice).
  const bannerCats = topCats.slice(0, 4).map((c) => {
    const cover = catImage(c);
    let img: string | undefined;
    for (const p of scopeProducts(c.id)) { img = take(imgOf(p)); if (img) break; }
    if (!img) img = take(cover) || cover;
    return { c, img };
  });

  const prices = products.map((p) => p.priceCents).sort((a, b) => a - b);
  const dealCents = prices.length ? prices[Math.floor(prices.length * 0.3)] : 20000;
  const dealMax = Math.max(50, Math.round(dealCents / 100 / 10) * 10);
  const dealLabel = `${t.under} ${dealMax} ${t.currency}`;
  // ---- reserve the bottom rail's products before per-category themes claim the pool ----
  const rail: any[] = ranked.filter((p) => !usedProd.has(p.id)).slice(0, 4);
  for (const p of ranked) { if (rail.length >= 4) break; if (!rail.includes(p)) rail.push(p); }
  for (const p of rail) { usedProd.add(p.id); take(imgOf(p)); }

  // ---- category showcase: ONE row of 5 big-picture cards (no motion) ----
  const showcaseCats = topCats.slice(0, 5).map((c) => {
    const srcImg = catImage(c);
    const u = (srcImg && take(srcImg)) || srcImg;
    return { c, img: u };
  });

  // ---- quick tiles (claim leftover images, else reuse) ----
  const cheapest = [...products].sort((a, b) => a.priceCents - b.priceCents)[0];
  const qProd = (label: string, p: any, href: string): Tile | null => {
    if (!p) return null;
    const srcImg = imgOf(p);
    const u = (srcImg && take(srcImg)) || srcImg;
    return u ? { label, img: u, href, fallback: fbForCat(p.categoryId) } : null;
  };
  const quickTiles: Tile[] = ([
    qProd(dealLabel, cheapest, "/shop?max=" + dealMax),
    qProd(t.bestSellers, bestSellers[0], "/shop?sort=best"),
    qProd(t.newArrivals, newestAll[0], "/shop?sort=newest"),
    qProd(t.bestRated, ratedList[0], "/shop?rating=4"),
    ...topCats.slice(0, 4).map((c) => {
      const srcImg = catImage(c);
      const u = (srcImg && take(srcImg)) || srcImg;
      return u ? { label: cn(c.id), img: u, href: "/shop?category=" + c.id, fallback: fbForCat(c.id) } : null;
    }),
    stores[0] ? { label: t.localStores, img: take((stores[0] as any).cover) || (stores[0] as any).cover || imgOf(products.find((p) => p.merchantId === stores[0].id)), href: "/stores", fallback: STORE_FALLBACK } : null,
  ] as (Tile | null)[]).filter((x): x is Tile => !!x);

  return (
    <div className="mx-auto max-w-7xl px-3 sm:px-6 pb-4">
      {/* PROMO BANNERS — big image tiles */}
      <section className="mt-4 sm:mt-6 flex gap-3 overflow-x-auto no-scrollbar snap-x pb-1 -mx-3 px-3 sm:mx-0 sm:px-0">
        <Link href="/shop?sort=best" className="group relative shrink-0 snap-start w-[78%] sm:w-[44%] lg:w-auto lg:flex-1 h-44 sm:h-52 rounded-3xl overflow-hidden bg-pine shadow-card focus-visible:ring-2 focus-visible:ring-gold">
          {heroImg && <SafeImg src={heroImg} fallback={heroProd ? fbForCat(heroProd.categoryId) : STORE_FALLBACK} eager className="opacity-70" />}
          <span className="absolute inset-0 bg-gradient-to-tr from-pine via-pine/45 to-transparent" />
          <span className="absolute top-3 end-3 chip bg-white/92 text-pine shadow-card font-extrabold inline-flex items-center gap-1">{t.shopNow} <ArrowRight size={13} className="rtl:rotate-180" /></span>
          <span className="absolute bottom-4 start-4 end-4">
            <span className="block font-display text-2xl font-black text-white leading-tight drop-shadow">{t.navDeals}</span>
            <span className="block text-sm text-white/85 mt-0.5">{t.saveNow}</span>
          </span>
        </Link>
        {bannerCats.map(({ c, img }) => (
          <Link key={c.id} href={"/shop?category=" + c.id} className="group relative shrink-0 snap-start w-[62%] sm:w-[36%] lg:w-auto lg:flex-1 h-44 sm:h-52 rounded-3xl overflow-hidden bg-sand shadow-card focus-visible:ring-2 focus-visible:ring-gold">
            {img ? <SafeImg src={img} alt={cn(c.id)} fallback={fbForCat(c.id)} />
              : <span className="absolute inset-0 grid place-items-center text-6xl bg-gradient-to-br from-sand to-pine/15">{c.icon}</span>}
            <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink/70 via-ink/25 to-transparent p-4 pt-10">
              <span className="block text-white font-display font-black text-lg leading-tight drop-shadow">{cn(c.id)}</span>
              <span className="block text-[11px] font-bold text-white/85 mt-0.5">{scopeCount(c.id)} · {t.results}</span>
            </span>
          </Link>
        ))}
      </section>

      {/* QUICK TILES — deals & shortcuts */}
      <section className="mt-4 flex gap-3 overflow-x-auto no-scrollbar pb-1 -mx-3 px-3 sm:mx-0 sm:px-0">
        {quickTiles.map((qt, i) => (
          <Link key={i} href={qt.href} className="group shrink-0 w-24 text-center rounded-2xl focus-visible:ring-2 focus-visible:ring-pine">
            <span className="relative block h-[68px] rounded-2xl overflow-hidden bg-sand border border-line shadow-card">
              {qt.img ? <SafeImg src={qt.img} alt="" fallback={qt.fallback} />
                : <span className="h-full grid place-items-center text-xl">🛍️</span>}
            </span>
            <span className="block mt-1.5 text-[11px] font-bold text-stone-600 truncate group-hover:text-pine">{qt.label}</span>
          </Link>
        ))}
      </section>

      {/* CATEGORY SHOWCASE — one line, 5 cards, big pictures */}
      <section className="mt-6">
        <div className="flex items-end justify-between gap-3">
          <h2 className="section-title">{t.categories}</h2>
          <Link href="/shop" className="text-sm font-bold text-pine inline-flex items-center gap-1 shrink-0">{t.allCategories} <ArrowRight size={15} className="rtl:rotate-180" /></Link>
        </div>
        <div className="mt-3 flex gap-3 sm:gap-4 overflow-x-auto no-scrollbar snap-x pb-1 -mx-3 px-3 sm:mx-0 sm:px-0">
          {showcaseCats.map(({ c, img }) => (
            <Link key={c.id} href={"/shop?category=" + c.id} className="relative shrink-0 snap-start w-[74%] sm:w-[40%] lg:w-auto lg:flex-1 h-60 sm:h-80 rounded-3xl overflow-hidden bg-sand border border-line shadow-card focus-visible:ring-2 focus-visible:ring-pine">
              {img ? <SafeImg src={img} alt={cn(c.id)} fallback={fbForCat(c.id)} />
                : <span className="absolute inset-0 grid place-items-center text-6xl bg-gradient-to-br from-sand to-pine/15">{c.icon}</span>}
              <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink/80 via-ink/30 to-transparent p-4 pt-12">
                <span className="block text-white font-display font-black text-xl leading-tight drop-shadow">{cn(c.id)}</span>
                <span className="block text-xs font-bold text-white/85 mt-0.5">{scopeCount(c.id)} · {t.results}</span>
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* TRENDING RAIL — reserved unique products */}
      {rail.length > 0 && (
        <section className="mt-12">
          <div className="flex items-end justify-between gap-3">
            <h2 className="section-title">{t.trending}</h2>
            <Link href="/shop?sort=best" className="text-sm font-bold text-pine inline-flex items-center gap-1 shrink-0">{t.shop} <ArrowRight size={15} className="rtl:rotate-180" /></Link>
          </div>
          <div className="mt-4 grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {rail.map((p: any) => <ProductCard key={p.id} product={p} merchant={merchants.get(p.merchantId)} compact />)}
          </div>
        </section>
      )}

      <RecentlyViewed merchants={Object.fromEntries([...merchants.entries()].map(([k, v]) => [k, v]))} />
    </div>
  );
}
