import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { cookies } from "next/headers";
import { catalog, catName } from "@/lib/server";
import { DICTS } from "@/lib/i18n";
import { ProductCard } from "@/components/ui";
import { RecentlyViewed } from "@/components/RecentlyViewed";
import { Reveal, Stagger, Parallax } from "@/components/ui/anim";
import { MediaShowcase, SectionDivider } from "@/components/ui/MediaShowcase";

export const dynamic = "force-dynamic";

export default function Home() {
  const cityCookie = cookies().get("catch_city")?.value;
  const nearbyCity = cityCookie ? decodeURIComponent(cityCookie) : "Tanger";
  const { db, merchants, products, ranked, sponsored, lang } = catalog();
  const t = DICTS[lang];
  const trending = [...products].sort((a, b) => (b.salesCount * 10 + b.views) - (a.salesCount * 10 + a.views)).slice(0, 4);
  const featured = products.filter((p) => p.featured).slice(0, 4);
  const newest = [...products].sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt)).slice(0, 4);
  const recommended = ranked.slice(0, 8);
  const stores = db.merchants
    .filter((m) => m.status === "active" && m.verificationStatus === "verified")
    .sort((a, b) => ((b.city.toLowerCase() === nearbyCity.toLowerCase() ? 1 : 0) - (a.city.toLowerCase() === nearbyCity.toLowerCase() ? 1 : 0)))
    .slice(0, 4);
  const brands = db.merchants.filter((m) => m.labels.includes("brand_verified") && m.verificationStatus === "verified");
  const showcaseItems = [...products]
    .filter((p) => p.gallery?.[0]?.url || p.images[0])
    .sort((a, b) => b.salesCount - a.salesCount)
    .slice(0, 10)
    .map((p) => ({ href: "/product/" + (p.slug || p.id), image: (p.gallery?.[0]?.url || p.images[0]) as string, name: p.name, priceCents: p.priceCents, alt: p.gallery?.[0]?.alt || p.name }));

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
  const Section = ({ title, href, children, variant = "up" }: any) => (
    <section className="mt-12">
      <Reveal variant={variant}>
        <div className="flex items-end justify-between gap-3"><h2 className="section-title">{title}</h2>{href && <Link href={href} className="text-sm font-bold text-pine inline-flex items-center gap-1 shrink-0 hover:gap-2 transition-all">{t.shop} <ArrowRight size={15} className="rtl:rotate-180" /></Link>}</div>
        <div className="mt-4">{children}</div>
      </Reveal>
    </section>
  );

  return (
    <div className="mx-auto max-w-7xl px-3 sm:px-6 pb-4">
      {/* HERO — image cards only */}
      <section className="mt-6 rounded-[2rem] overflow-hidden bg-ink relative fade-up">
        <div aria-hidden="true" className="absolute inset-0 pointer-events-none">
          <Parallax speed={0.28} className="absolute -top-20 -start-16"><div className="h-64 w-64 rounded-full bg-pine2/35 blur-3xl" /></Parallax>
          <Parallax speed={0.18} className="absolute -bottom-24 end-1/3"><div className="h-72 w-72 rounded-full bg-gold/20 blur-3xl" /></Parallax>
        </div>
        <div className="relative grid grid-cols-2 md:grid-cols-4 grid-rows-2 gap-3 p-3 sm:p-4 h-[320px] sm:h-[360px]">
          <Link href="/shop" className="group relative col-span-1 md:col-span-2 row-span-2 overflow-hidden rounded-3xl border border-white/15 card-shine focus-visible:ring-2 focus-visible:ring-gold">
            <Parallax speed={0.13} className="absolute inset-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="https://images.unsplash.com/photo-1483985988355-763728e1935b?auto=format&fit=crop&w=1100&q=70" alt={t.shop} className="h-full w-full object-cover scale-[1.15] transition duration-700 group-hover:scale-[1.22]" />
            </Parallax>
            <span className="absolute inset-0 bg-gradient-to-t from-ink/45 via-transparent to-transparent" />
            <span className="absolute bottom-3 start-3 chip bg-white/92 text-ink shadow-card font-extrabold">{t.shopNow} →</span>
          </Link>
          {topCats.slice(0, 4).map((c, i) => {
            const img = catImage(c);
            return (
              <Link key={c.id} href={"/shop?category=" + c.id} className={"group relative overflow-hidden rounded-3xl border border-white/15 card-shine focus-visible:ring-2 focus-visible:ring-gold" + (i > 1 ? " hidden md:block" : "")}>
                {img ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={img} alt={catName(c.name, lang)} loading="lazy" className="absolute inset-0 h-full w-full object-cover scale-[1.12] transition duration-700 group-hover:scale-[1.2]" />
                  : <span className="absolute inset-0 grid place-items-center bg-pine/30 text-5xl">{c.icon}</span>}
                <span className="absolute inset-0 bg-gradient-to-t from-ink/55 via-transparent to-transparent" />
                <span className="absolute bottom-3 start-3 chip bg-white/92 text-ink shadow-card font-bold">{catName(c.name, lang)}</span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* CATEGORIES */}
      <Section title={t.categories}>
        <Stagger className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4" variant="scale">
          {topCats.map((c) => {
            const img = catImage(c);
            return (
              <div key={c.id} className="h-full flex flex-col rounded-3xl bg-white border border-line shadow-card overflow-hidden card-hover card-shine group">
                <Link href={"/shop?category=" + c.id} className="relative block aspect-[16/10] overflow-hidden bg-sand focus-visible:ring-2 focus-visible:ring-pine">
                  {img ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={img} alt={catName(c.name, lang)} loading="lazy" className="absolute inset-0 h-full w-full object-cover transition duration-700 group-hover:scale-110" />
                    : <span className="absolute inset-0 grid place-items-center text-6xl bg-gradient-to-br from-sand to-pine/15">{c.icon}</span>}
                  <span className="absolute inset-0 bg-gradient-to-t from-ink/55 via-transparent to-transparent" />
                  <span className="absolute bottom-3 start-3 end-3 flex items-end justify-between gap-2">
                    <span className="text-white font-display font-black text-lg leading-tight drop-shadow">{catName(c.name, lang)}</span>
                    <span className="chip bg-white/92 text-ink shadow-card shrink-0">{scopeCount(c.id)} · {t.results}</span>
                  </span>
                </Link>
              </div>
            );
          })}
        </Stagger>
      </Section>

      {/* MEDIA SHOWCASE — real catalog imagery, section-transition band */}
      <div className="mt-14">
        <Reveal variant="blur">
          <SectionDivider className="text-pine/15" />
          <MediaShowcase items={showcaseItems} title={t.showcaseTitle} ctaLabel={t.shop} ctaHref="/shop" />
          <SectionDivider flip className="text-pine/15" />
        </Reveal>
      </div>

      <Section title={t.trending} href="/shop?sort=best" variant="blur">
        {trending.length ? <Stagger className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">{trending.map((p) => <ProductCard key={p.id} product={p} merchant={merchants.get(p.merchantId)} compact />)}</Stagger> : <p className="text-stone-500">{t.noProducts}</p>}
      </Section>

      {/* FEATURED BRANDS */}
      {brands.length > 0 && <Section title={t.featuredBrands} href="/stores">
        <div className="flex gap-3 overflow-x-auto no-scrollbar pb-2">
          {brands.map((m) => (
            <Link key={m.id} href={"/store/" + m.slug} className="group min-w-[230px] block rounded-3xl bg-white border border-line shadow-card overflow-hidden card-hover card-shine">
              <div className="relative h-32 bg-sand overflow-hidden">{m.cover ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={m.cover} className="h-full w-full object-cover transition duration-500 group-hover:scale-105" alt="" loading="lazy" /> : <div className="h-full grid place-items-center font-display font-black text-3xl text-pine">{m.name.replace(/^Demo\s—\s/, "")[0]}</div>}</div>
              <div className="p-3 flex items-center justify-between gap-2"><p className="font-bold text-sm truncate">{m.name}</p><span className="text-[11px] text-stone-400 shrink-0">{m.city}</span></div>
            </Link>
          ))}
        </div>
      </Section>}

      <Section title={t.localStores + " — " + nearbyCity} href="/stores" variant="left">
        <Stagger className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4" variant="left">
          {stores.map((m) => (
            <Link key={m.id} href={"/store/" + m.slug} className="rounded-3xl bg-white border border-line shadow-card overflow-hidden card-hover">
              <div className="h-28 bg-sand overflow-hidden">{m.cover ? <img src={m.cover} className="h-full w-full object-cover" alt="" /> : <img src="https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=800&q=60" className="h-full w-full object-cover" alt="" />}</div>
              <div className="p-3 flex items-center justify-between gap-2"><p className="font-bold text-sm truncate">{m.name}</p><p className="text-[11px] font-bold text-pine shrink-0">{products.filter((p) => p.merchantId === m.id).length} · {t.results} — {m.city}</p></div>
            </Link>
          ))}
        </Stagger>
      </Section>

      <Section title={t.newArrivals} href="/shop?sort=newest" variant="right">
        <Stagger className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4" variant="scale">{newest.map((p) => <ProductCard key={p.id} product={p} merchant={merchants.get(p.merchantId)} compact />)}</Stagger>
      </Section>

      {sponsored.length > 0 && (
        <Section title={t.sponsored} href="/shop">
          <Stagger className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">{sponsored.map((p) => <ProductCard key={p.id} product={p} merchant={merchants.get(p.merchantId)} sponsored compact />)}</Stagger>
        </Section>
      )}

      <Section title={t.featured} href="/shop" variant="blur">
        <Stagger className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4" variant="blur">{featured.map((p) => <ProductCard key={p.id} product={p} merchant={merchants.get(p.merchantId)} compact />)}</Stagger>
      </Section>

      <Section title={t.recommended}>
        <Stagger className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">{recommended.map((p) => <ProductCard key={p.id} product={p} merchant={merchants.get(p.merchantId)} compact />)}</Stagger>
      </Section>

      <RecentlyViewed merchants={Object.fromEntries([...merchants.entries()].map(([k, v]) => [k, v]))} />
    </div>
  );
}
