import Link from "next/link";
import { ArrowRight, ChevronRight } from "lucide-react";
import { cookies } from "next/headers";
import { catalog, catName, ratingOf } from "@/lib/server";
import { sellerTypeLabel, bestSellerList } from "@/lib/logic";
import { DICTS } from "@/lib/i18n";
import { ProductCard } from "@/components/ui";
import { RecentlyViewed } from "@/components/RecentlyViewed";
import { SafeImg } from "@/components/SafeImg";
import { Reveal, Stagger } from "@/components/ui/anim";

export const dynamic = "force-dynamic";

type Tile = { label: string; img?: string; href: string; fallback: string };
type Card = { title: string; href: string; tiles: Tile[]; big?: boolean; empty?: string };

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
  const brands = db.merchants.filter((m) => m.labels.includes("brand_verified") && m.verificationStatus === "verified");
  const verifiedMerchants = db.merchants.filter((m) => m.status === "active" && m.verificationStatus === "verified");

  const topCats = db.categories.filter((c) => !c.parentId && c.active !== false);
  const subCats = db.categories.filter((c) => c.parentId && c.active !== false);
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
  const short = (s: string, n = 24) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);
  const imgOf = (p: any): string | undefined => p?.gallery?.[0]?.url || p?.images?.[0];
  const scopeProducts = (cid: string) => byPopularity.filter((p) => p.categoryId === cid || catById.get(p.categoryId)?.parentId === cid);

  // ---- unique-image allocation: a photo (and product) is shown in ONE card tile only ----
  const usedImg = new Set<string>();
  const usedProd = new Set<string>();
  const take = (url?: string | null): string | undefined => {
    if (url && !usedImg.has(url)) { usedImg.add(url); return url; }
    return undefined;
  };
  const prodTile = (p: any): Tile | undefined => {
    if (!p || usedProd.has(p.id)) return undefined;
    const u = take(imgOf(p));
    if (!u) return undefined;
    usedProd.add(p.id);
    return { label: short(p.name), img: u, href: "/product/" + (p.slug || p.id), fallback: fbForCat(p.categoryId) };
  };
  const fill = (tiles: Tile[], list: any[], target: number) => {
    for (const p of list) { if (tiles.length >= target) break; const t = prodTile(p); if (t) tiles.push(t); }
  };
  const genericFill = (tiles: Tile[], target: number) => {
    for (const p of byPopularity) {
      if (tiles.length >= target) break;
      if (usedProd.has(p.id)) continue;
      const u = take(imgOf(p));
      if (!u) continue;
      usedProd.add(p.id);
      tiles.push({ label: short(cn(p.categoryId) || p.name), img: u, href: "/shop?category=" + p.categoryId, fallback: fbForCat(p.categoryId) });
    }
  };
  const merchTile = (m: any): Tile | undefined => {
    let u = take(m.cover);
    if (!u) {
      const p = products.find((x) => x.merchantId === m.id && imgOf(x) && !usedImg.has(imgOf(x) as string));
      if (p) { u = take(imgOf(p)); if (u) usedProd.add(p.id); }
    }
    return u ? { label: short(m.name.replace(/^Demo\s—\s/, "")), img: u, href: "/store/" + m.slug, fallback: STORE_FALLBACK } : undefined;
  };
  // Tiles for cards that must only ever show REAL signal-holders (best sellers,
  // rated products): no generic padding, and a clean empty state when none.
  const signalTiles = (list: any[], target = 2): Tile[] =>
    list.slice(0, target).map((p) => ({ label: short(p.name), img: imgOf(p), href: "/product/" + (p.slug || p.id), fallback: fbForCat(p.categoryId) }));
  const mk = (title: string, href: string, list: any[], target = 2): Card | null => {
    const tiles: Tile[] = [];
    fill(tiles, list, target);
    genericFill(tiles, target);
    return tiles.length ? { title, href, tiles } : null;
  };
  const merchCard = (title: string, href: string, list: any[], prods?: any[]): Card | null => {
    const tiles: Tile[] = [];
    for (const m of list) { if (tiles.length >= 2) break; const t = merchTile(m); if (t) tiles.push(t); }
    if (prods?.length) fill(tiles, prods, 2);
    genericFill(tiles, 2);
    return tiles.length ? { title, href, tiles } : null;
  };

  // ---- banner allocation (first claim on images) ----
  const heroProd = byPopularity[0];
  const heroImg = heroProd ? take(imgOf(heroProd)) : undefined;
  if (heroProd && heroImg) usedProd.add(heroProd.id);
  const bannerCats = topCats.slice(0, 4).map((c) => ({ c, img: take(catImage(c)) || catImage(c) }));

  // ---- structural cards: top categories (big 2×2) ----
  const topCards: (Card | null)[] = topCats.map((c) => {
    const tiles: Tile[] = [];
    for (const s of subCats.filter((x) => x.parentId === c.id)) {
      if (tiles.length >= 2) break;
      const u = take(s.image) || take(catImage(s));
      if (u) tiles.push({ label: catName(s.name, lang), img: u, href: "/shop?category=" + s.id, fallback: fbForCat(c.id) });
    }
    fill(tiles, scopeProducts(c.id), 2);
    genericFill(tiles, 2);
    return tiles.length ? { title: cn(c.id), href: "/shop?category=" + c.id, tiles } : null;
  });
  const subCards: (Card | null)[] = subCats.map((s) => {
    const tiles: Tile[] = [];
    fill(tiles, byPopularity.filter((p) => p.categoryId === s.id), 2);
    genericFill(tiles, 2);
    return tiles.length ? { title: cn(s.id), href: "/shop?category=" + s.id, tiles } : null;
  });

  // ---- global theme cards ----
  const prices = products.map((p) => p.priceCents).sort((a, b) => a - b);
  const dealCents = prices.length ? prices[Math.floor(prices.length * 0.3)] : 20000;
  const dealMax = Math.max(50, Math.round(dealCents / 100 / 10) * 10);
  const dealLabel = `${t.under} ${dealMax} ${t.currency}`;
  const dealList = [...products].filter((p) => p.priceCents <= dealMax * 100).sort((a, b) => a.priceCents - b.priceCents);
  const qOf = (f: number) => Math.max(10, Math.round(prices[Math.min(prices.length - 1, Math.floor(prices.length * f))] / 1000) * 10);
  const b1 = qOf(0.25);
  let b2 = qOf(0.5), b3 = qOf(0.75);
  if (b2 <= b1) b2 = b1 + 50;
  if (b3 <= b2) b3 = b2 + 50;
  const inBand = (lo: number, hi?: number) => byPopularity.filter((p) => p.priceCents >= lo * 100 && (hi == null || p.priceCents < hi * 100));

  const TYPE_ORDER = ["physical_store", "online_brand", "manufacturer", "producer_creator", "authorized_distributor"];
  const typeCards = TYPE_ORDER
    .filter((ty) => verifiedMerchants.some((m) => m.type === ty))
    .map((ty) => mk(sellerTypeLabel(ty, lang), "/shop?type=" + ty, byPopularity.filter((p) => merchants.get(p.merchantId)?.type === ty)));
  const cities = [...new Set(verifiedMerchants.map((m) => m.city))];
  const cityCards = cities.map((city) => {
    const ms = verifiedMerchants.filter((m) => m.city === city);
    return merchCard(city, "/shop?city=" + encodeURIComponent(city), ms, byPopularity.filter((p) => ms.some((m) => m.id === p.merchantId)));
  });

  const bestSellerCard: Card = bestSellers.length
    ? { title: t.bestSellers, href: "/shop?sort=best", tiles: signalTiles(bestSellers) }
    : { title: t.bestSellers, href: "/shop?sort=best", tiles: [], empty: t.noSalesYet };
  const bestRatedCard: Card = ratedList.length
    ? { title: t.bestRated, href: "/shop?rating=4", tiles: signalTiles(ratedList) }
    : { title: t.bestRated, href: "/shop?rating=4", tiles: [], empty: t.noReviewsYet };
  const topRatedList = ratedList.filter((p) => ratingOf(p) >= 4.5);
  const globalCards: (Card | null)[] = [
    bestSellerCard,
    mk(dealLabel, "/shop?max=" + dealMax, dealList),
    mk(t.newArrivals, "/shop?sort=newest", newestAll),
    bestRatedCard,
    mk(t.recommended, "/shop", ranked),
    mk(`${b1}–${b2} ${t.currency}`, `/shop?min=${b1}&max=${b2}`, inBand(b1, b2)),
    mk(`${b2}–${b3} ${t.currency}`, `/shop?min=${b2}&max=${b3}`, inBand(b2, b3)),
    mk(`${b3}+ ${t.currency}`, `/shop?min=${b3}`, inBand(b3)),
    ...(topRatedList.length ? [{ title: "★ 4.5+", href: "/shop?rating=4.5", tiles: signalTiles(topRatedList) }] : []),
    ...typeCards,
    ...cityCards,
    merchCard(t.localStores, "/stores", stores),
    merchCard(t.featuredBrands, "/stores", brands),
  ];

  // ---- reserve the bottom rail's products before per-category themes claim the pool ----
  const rail: any[] = ranked.filter((p) => !usedProd.has(p.id)).slice(0, 4);
  for (const p of ranked) { if (rail.length >= 4) break; if (!rail.includes(p)) rail.push(p); }
  for (const p of rail) { usedProd.add(p.id); take(imgOf(p)); }

  // ---- per-category themes ----
  const perCatBest: (Card | null)[] = topCats.map((c) => {
    const inCat = bestSellerList(scopeProducts(c.id));
    return inCat.length ? { title: `${t.bestSellers} · ${cn(c.id)}`, href: "/shop?category=" + c.id + "&sort=best", tiles: signalTiles(inCat) } : null;
  });
  const perCatDeals: (Card | null)[] = topCats.map((c) => {
    const inCat = scopeProducts(c.id);
    const pc = inCat.map((p) => p.priceCents).sort((a, b) => a - b);
    if (pc.length < 3) return null;
    const dm = Math.max(30, Math.round(pc[Math.floor(pc.length * 0.3)] / 100 / 10) * 10);
    const list = [...inCat].filter((p) => p.priceCents <= dm * 100).sort((a, b) => a.priceCents - b.priceCents);
    return mk(`${t.under} ${dm} ${t.currency} · ${cn(c.id)}`, "/shop?category=" + c.id + "&max=" + dm, list);
  });

  // ---- interleave buckets for an Amazon-like mixed grid ----
  const buckets: (Card | null)[][] = [topCards, globalCards, subCards, perCatBest, perCatDeals];
  const ordered: Card[] = [];
  let progress = true;
  while (progress) {
    progress = false;
    for (const b of buckets) {
      const c = b.shift();
      if (c) { ordered.push(c); progress = true; }
    }
  }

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
      <section className="mt-4 sm:mt-6 flex gap-3 overflow-x-auto no-scrollbar snap-x pb-1 -mx-3 px-3 sm:mx-0 sm:px-0 fade-up">
        <Link href="/shop?sort=best" className="group relative shrink-0 snap-start w-[78%] sm:w-[44%] lg:w-auto lg:flex-1 h-44 sm:h-52 rounded-3xl overflow-hidden bg-pine shadow-card card-shine focus-visible:ring-2 focus-visible:ring-gold">
          {heroImg && <SafeImg src={heroImg} fallback={heroProd ? fbForCat(heroProd.categoryId) : STORE_FALLBACK} eager className="opacity-70 transition duration-700 group-hover:scale-105" />}
          <span className="absolute inset-0 bg-gradient-to-tr from-pine via-pine/45 to-transparent" />
          <span className="absolute top-3 end-3 chip bg-white/92 text-pine shadow-card font-extrabold inline-flex items-center gap-1">{t.shopNow} <ArrowRight size={13} className="rtl:rotate-180" /></span>
          <span className="absolute bottom-4 start-4 end-4">
            <span className="block font-display text-2xl font-black text-white leading-tight drop-shadow">{t.navDeals}</span>
            <span className="block text-sm text-white/85 mt-0.5">{t.saveNow}</span>
          </span>
        </Link>
        {bannerCats.map(({ c, img }) => (
          <Link key={c.id} href={"/shop?category=" + c.id} className="group relative shrink-0 snap-start w-[62%] sm:w-[36%] lg:w-auto lg:flex-1 h-44 sm:h-52 rounded-3xl overflow-hidden bg-sand shadow-card card-shine focus-visible:ring-2 focus-visible:ring-gold">
            {img ? <SafeImg src={img} alt={cn(c.id)} fallback={fbForCat(c.id)} className="transition duration-700 group-hover:scale-105" />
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
              {qt.img ? <SafeImg src={qt.img} alt="" fallback={qt.fallback} className="transition duration-500 group-hover:scale-110" />
                : <span className="h-full grid place-items-center text-xl">🛍️</span>}
            </span>
            <span className="block mt-1.5 text-[11px] font-bold text-stone-600 truncate group-hover:text-pine">{qt.label}</span>
          </Link>
        ))}
      </section>

      {/* CARD GRID — 40+ unique category & theme cards */}
      <section className="mt-6">
        <Stagger className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4" variant="up">
          {ordered.map((card, i) => (
            <article key={i} className="h-full rounded-3xl bg-white border border-line shadow-card p-4 flex flex-col card-hover">
              <Link href={card.href} className="group/title flex items-center justify-between gap-2 rounded-lg focus-visible:ring-2 focus-visible:ring-pine">
                <h3 className="font-extrabold text-[15px] leading-tight truncate">{card.title}</h3>
                <ChevronRight size={18} className="text-pine shrink-0 transition-transform group-hover/title:translate-x-0.5 rtl:-scale-x-100" />
              </Link>
              {card.empty && card.tiles.length === 0 && <p className="mt-3 flex-1 text-sm text-stone-500">{card.empty}</p>}
              <div className={"mt-3 flex-1 grid grid-cols-2 gap-3" + (card.big ? " content-start" : " auto-rows-fr")}>
                {card.tiles.map((tile, j) => (
                  <Link key={j} href={tile.href} className={"group/tile min-w-0 flex flex-col rounded-xl focus-visible:ring-2 focus-visible:ring-pine" + (card.tiles.length === 1 ? " col-span-2" : "")}>
                    <span className={"relative block rounded-2xl overflow-hidden bg-sand" + (card.big ? " aspect-[4/3]" : " flex-1 min-h-[92px]")}>
                      {tile.img ? <SafeImg src={tile.img} alt="" fallback={tile.fallback} className="transition duration-500 group-hover/tile:scale-105" />
                        : <span className="absolute inset-0 grid place-items-center text-2xl text-pine/50">✦</span>}
                    </span>
                    <span className="block mt-1.5 text-xs text-stone-600 truncate group-hover/tile:text-pine">{tile.label}</span>
                  </Link>
                ))}
              </div>
              <Link href={card.href} className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-pine underline-offset-2 hover:underline">
                {t.shopNow} <ArrowRight size={13} className="rtl:rotate-180" />
              </Link>
            </article>
          ))}
        </Stagger>
      </section>

      {/* TRENDING RAIL — reserved unique products */}
      {rail.length > 0 && (
        <section className="mt-12">
          <Reveal variant="blur">
            <div className="flex items-end justify-between gap-3">
              <h2 className="section-title">{t.trending}</h2>
              <Link href="/shop?sort=best" className="text-sm font-bold text-pine inline-flex items-center gap-1 shrink-0 hover:gap-2 transition-all">{t.shop} <ArrowRight size={15} className="rtl:rotate-180" /></Link>
            </div>
            <Stagger className="mt-4 grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4" variant="blur">
              {rail.map((p: any) => <ProductCard key={p.id} product={p} merchant={merchants.get(p.merchantId)} compact />)}
            </Stagger>
          </Reveal>
        </section>
      )}

      <RecentlyViewed merchants={Object.fromEntries([...merchants.entries()].map(([k, v]) => [k, v]))} />
    </div>
  );
}
