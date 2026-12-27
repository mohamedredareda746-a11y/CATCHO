import Link from "next/link";
import { ArrowRight, ChevronRight } from "lucide-react";
import { cookies } from "next/headers";
import { catalog, catName, ratingOf } from "@/lib/server";
import { DICTS } from "@/lib/i18n";
import { ProductCard } from "@/components/ui";
import { RecentlyViewed } from "@/components/RecentlyViewed";
import { Reveal, Stagger } from "@/components/ui/anim";

export const dynamic = "force-dynamic";

type Tile = { label: string; img?: string; href: string };
type Card = { title: string; href: string; tiles: Tile[] };

export default function Home() {
  const cityCookie = cookies().get("catch_city")?.value;
  const nearbyCity = cityCookie ? decodeURIComponent(cityCookie) : "Tanger";
  const { db, merchants, products, ranked, lang } = catalog();
  const t = DICTS[lang];

  const byPopularity = [...products].sort((a, b) => (b.salesCount * 10 + b.views) - (a.salesCount * 10 + a.views));
  const trending = byPopularity.slice(0, 4);
  const newest = [...products].sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt)).slice(0, 4);
  const topRated = [...products].filter((p) => ratingOf(p) > 0).sort((a, b) => ratingOf(b) - ratingOf(a)).slice(0, 4);
  const recommended = ranked.slice(0, 8);
  const stores = db.merchants
    .filter((m) => m.status === "active" && m.verificationStatus === "verified")
    .sort((a, b) => ((b.city.toLowerCase() === nearbyCity.toLowerCase() ? 1 : 0) - (a.city.toLowerCase() === nearbyCity.toLowerCase() ? 1 : 0)))
    .slice(0, 4);
  const brands = db.merchants.filter((m) => m.labels.includes("brand_verified") && m.verificationStatus === "verified");

  const topCats = db.categories.filter((c) => !c.parentId && c.active !== false);
  const scopeCount = (cid: string) => products.filter((p) => p.categoryId === cid || db.categories.find((c) => c.id === p.categoryId)?.parentId === cid).length;
  const CAT_FALLBACK: Record<string, string> = {
    electronique: "https://images.unsplash.com/photo-1498049794561-7780e7231661?auto=format&fit=crop&w=900&q=70",
    mode: "https://images.unsplash.com/photo-1445205170230-053b83016050?auto=format&fit=crop&w=900&q=70",
    maison: "https://images.unsplash.com/photo-1555041469-a586c61ea9bc?auto=format&fit=crop&w=900&q=70",
    cosmetique: "https://images.unsplash.com/photo-1596462502278-27bfdc403348?auto=format&fit=crop&w=900&q=70",
    terroir: "https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=900&q=70",
    artisanat: "https://images.unsplash.com/photo-1524758631624-e2822e304c36?auto=format&fit=crop&w=900&q=70",
  };
  const catImage = (c: any): string | undefined =>
    c.image ||
    products.find((x) => x.categoryId === c.id)?.images[0] ||
    products.find((x) => db.categories.find((y) => y.id === x.categoryId)?.parentId === c.id)?.images[0] ||
    CAT_FALLBACK[c.slug] ||
    (c.parentId ? CAT_FALLBACK[db.categories.find((x) => x.id === c.parentId)?.slug || ""] : undefined);

  const short = (s: string, n = 24) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);
  const imgOf = (p: any): string | undefined => p.gallery?.[0]?.url || p.images?.[0];
  const prodTile = (p: any): Tile => ({ label: short(p.name), img: imgOf(p), href: "/product/" + (p.slug || p.id) });
  const merchantImg = (m: any): string =>
    m.cover ||
    products.find((p) => p.merchantId === m.id && imgOf(p))?.images?.[0] ||
    "https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=800&q=60";
  const merchantTile = (m: any): Tile => ({ label: short(m.name.replace(/^Demo\s—\s/, "")), img: merchantImg(m), href: "/store/" + m.slug });

  // "Deals under X" — X from the real price distribution (30th percentile)
  const prices = products.map((p) => p.priceCents).sort((a, b) => a - b);
  const dealCents = prices.length ? prices[Math.floor(prices.length * 0.3)] : 20000;
  const dealMax = Math.max(50, Math.round(dealCents / 100 / 10) * 10);
  const dealTiles = products.filter((p) => p.priceCents <= dealMax * 100).sort((a, b) => a.priceCents - b.priceCents).slice(0, 4);
  const dealLabel = `${t.under} ${dealMax} ${t.currency}`;

  const catCard = (c: any): Card => {
    const subs = db.categories.filter((x) => x.parentId === c.id && x.active !== false);
    const tiles: Tile[] = subs.slice(0, 4).map((s) => ({ label: catName(s.name, lang), img: catImage(s), href: "/shop?category=" + s.id }));
    if (tiles.length < 4) {
      const inCat = byPopularity.filter((p) => p.categoryId === c.id || db.categories.find((x) => x.id === p.categoryId)?.parentId === c.id);
      for (const p of inCat) { if (tiles.length >= 4) break; tiles.push(prodTile(p)); }
    }
    if (tiles.length < 4) for (const p of byPopularity) { if (tiles.length >= 4) break; tiles.push(prodTile(p)); }
    return { title: catName(c.name, lang), href: "/shop?category=" + c.id, tiles };
  };
  const prodCard = (title: string, href: string, list: any[]): Card => ({ title, href, tiles: list.slice(0, 4).map(prodTile) });

  const cards: Card[] = ([
    topCats[0] ? catCard(topCats[0]) : undefined,
    trending.length ? prodCard(t.bestSellers, "/shop?sort=best", trending) : undefined,
    topCats[1] ? catCard(topCats[1]) : undefined,
    dealTiles.length ? prodCard(dealLabel, "/shop?max=" + dealMax, dealTiles) : undefined,
    newest.length ? prodCard(t.newArrivals, "/shop?sort=newest", newest) : undefined,
    topCats[2] ? catCard(topCats[2]) : undefined,
    topRated.length ? prodCard(t.bestRated, "/shop?rating=4", topRated) : undefined,
    topCats[3] ? catCard(topCats[3]) : undefined,
    stores.length ? { title: t.localStores, href: "/stores", tiles: stores.map(merchantTile) } : undefined,
    topCats[4] ? catCard(topCats[4]) : undefined,
    recommended.length ? prodCard(t.recommended, "/shop", recommended) : undefined,
    topCats[5] ? catCard(topCats[5]) : undefined,
    brands.length ? { title: t.featuredBrands, href: "/stores", tiles: brands.slice(0, 4).map(merchantTile) } : undefined,
    ...topCats.slice(6).map(catCard),
  ] as (Card | undefined)[]).filter((c): c is Card => !!c && c.tiles.length > 0).slice(0, 16);

  const quickTiles: Tile[] = ([
    dealTiles[0] ? { label: dealLabel, img: imgOf(dealTiles[0]), href: "/shop?max=" + dealMax } : undefined,
    trending[0] ? { label: t.bestSellers, img: imgOf(trending[0]), href: "/shop?sort=best" } : undefined,
    newest[0] ? { label: t.newArrivals, img: imgOf(newest[0]), href: "/shop?sort=newest" } : undefined,
    topRated[0] ? { label: t.bestRated, img: imgOf(topRated[0]), href: "/shop?rating=4" } : undefined,
    ...topCats.slice(0, 4).map((c) => ({ label: catName(c.name, lang), img: catImage(c), href: "/shop?category=" + c.id })),
    stores[0] ? { label: t.localStores, img: merchantImg(stores[0]), href: "/stores" } : undefined,
  ] as (Tile | undefined)[]).filter((x): x is Tile => !!x);

  const heroImg = trending[0] ? imgOf(trending[0]) : undefined;

  return (
    <div className="mx-auto max-w-7xl px-3 sm:px-6 pb-4">
      {/* PROMO BANNERS — big image tiles */}
      <section className="mt-4 sm:mt-6 flex gap-3 overflow-x-auto no-scrollbar snap-x pb-1 -mx-3 px-3 sm:mx-0 sm:px-0 fade-up">
        <Link href="/shop?sort=best" className="group relative shrink-0 snap-start w-[78%] sm:w-[44%] lg:w-auto lg:flex-1 h-44 sm:h-52 rounded-3xl overflow-hidden bg-pine shadow-card card-shine focus-visible:ring-2 focus-visible:ring-gold">
          {heroImg ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={heroImg} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover opacity-70 transition duration-700 group-hover:scale-105" /> : null}
          <span className="absolute inset-0 bg-gradient-to-tr from-pine via-pine/45 to-transparent" />
          <span className="absolute top-3 end-3 chip bg-white/92 text-pine shadow-card font-extrabold inline-flex items-center gap-1">{t.shopNow} <ArrowRight size={13} className="rtl:rotate-180" /></span>
          <span className="absolute bottom-4 start-4 end-4">
            <span className="block font-display text-2xl font-black text-white leading-tight drop-shadow">{t.navDeals}</span>
            <span className="block text-sm text-white/85 mt-0.5">{t.saveNow}</span>
          </span>
        </Link>
        {topCats.slice(0, 4).map((c) => {
          const img = catImage(c);
          return (
            <Link key={c.id} href={"/shop?category=" + c.id} className="group relative shrink-0 snap-start w-[62%] sm:w-[36%] lg:w-auto lg:flex-1 h-44 sm:h-52 rounded-3xl overflow-hidden bg-sand shadow-card card-shine focus-visible:ring-2 focus-visible:ring-gold">
              {img ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={img} alt={catName(c.name, lang)} loading="lazy" className="absolute inset-0 h-full w-full object-cover transition duration-700 group-hover:scale-105" />
                : <span className="absolute inset-0 grid place-items-center text-6xl bg-gradient-to-br from-sand to-pine/15">{c.icon}</span>}
              <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink/70 via-ink/25 to-transparent p-4 pt-10">
                <span className="block text-white font-display font-black text-lg leading-tight drop-shadow">{catName(c.name, lang)}</span>
                <span className="block text-[11px] font-bold text-white/85 mt-0.5">{scopeCount(c.id)} · {t.results}</span>
              </span>
            </Link>
          );
        })}
      </section>

      {/* QUICK TILES — deals & shortcuts */}
      <section className="mt-4 flex gap-3 overflow-x-auto no-scrollbar pb-1 -mx-3 px-3 sm:mx-0 sm:px-0">
        {quickTiles.map((qt, i) => (
          <Link key={i} href={qt.href} className="group shrink-0 w-24 text-center rounded-2xl focus-visible:ring-2 focus-visible:ring-pine">
            <span className="block h-[68px] rounded-2xl overflow-hidden bg-sand border border-line shadow-card">
              {qt.img ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={qt.img} alt="" loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-110" />
                : <span className="h-full grid place-items-center text-xl">🛍️</span>}
            </span>
            <span className="block mt-1.5 text-[11px] font-bold text-stone-600 truncate group-hover:text-pine">{qt.label}</span>
          </Link>
        ))}
      </section>

      {/* CARD GRID — category & theme cards with 2×2 image tiles */}
      <section className="mt-6">
        <Stagger className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4" variant="up">
          {cards.map((card, i) => (
            <article key={i} className="h-full rounded-3xl bg-white border border-line shadow-card p-4 flex flex-col card-hover">
              <Link href={card.href} className="group/title flex items-center justify-between gap-2 rounded-lg focus-visible:ring-2 focus-visible:ring-pine">
                <h3 className="font-extrabold text-[15px] leading-tight truncate">{card.title}</h3>
                <ChevronRight size={18} className="text-pine shrink-0 transition-transform group-hover/title:translate-x-0.5 rtl:-scale-x-100" />
              </Link>
              <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-3 flex-1">
                {card.tiles.map((tile, j) => (
                  <Link key={j} href={tile.href} className="group/tile min-w-0 rounded-xl focus-visible:ring-2 focus-visible:ring-pine">
                    <span className="block aspect-[4/3] rounded-2xl overflow-hidden bg-sand">
                      {tile.img ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={tile.img} alt="" loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover/tile:scale-105" />
                        : <span className="h-full grid place-items-center text-2xl text-pine/50">✦</span>}
                    </span>
                    <span className="block mt-1 text-xs text-stone-600 truncate group-hover/tile:text-pine">{tile.label}</span>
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

      {/* RECOMMENDED PRODUCTS */}
      {recommended.length > 0 && (
        <section className="mt-12">
          <Reveal variant="blur">
            <div className="flex items-end justify-between gap-3">
              <h2 className="section-title">{t.recommended}</h2>
              <Link href="/shop" className="text-sm font-bold text-pine inline-flex items-center gap-1 shrink-0 hover:gap-2 transition-all">{t.shop} <ArrowRight size={15} className="rtl:rotate-180" /></Link>
            </div>
            <Stagger className="mt-4 grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4" variant="blur">
              {recommended.map((p) => <ProductCard key={p.id} product={p} merchant={merchants.get(p.merchantId)} compact />)}
            </Stagger>
          </Reveal>
        </section>
      )}

      <RecentlyViewed merchants={Object.fromEntries([...merchants.entries()].map(([k, v]) => [k, v]))} />
    </div>
  );
}
