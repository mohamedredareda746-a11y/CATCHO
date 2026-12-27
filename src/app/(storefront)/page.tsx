import Link from "next/link";
import { ArrowRight, ShieldCheck, Truck, Banknote, Store, Sparkles } from "lucide-react";
import { cookies } from "next/headers";
import { catalog, catName } from "@/lib/server";
import { DICTS } from "@/lib/i18n";
import { ProductCard, VerifiedBadge } from "@/components/ui";
import { sellerTypeLabel } from "@/lib/logic";
import { RecentlyViewed } from "@/components/RecentlyViewed";
import { Reveal, Stagger, Parallax, Magnetic } from "@/components/ui/anim";
import { MediaShowcase, SectionDivider } from "@/components/ui/MediaShowcase";
import { Search } from "lucide-react";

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
  const freeAbove = parseInt(db.settings.freeDeliveryAboveCents || "50000") / 100;
  const showcaseItems = [...products]
    .filter((p) => p.gallery?.[0]?.url || p.images[0])
    .sort((a, b) => b.salesCount - a.salesCount)
    .slice(0, 10)
    .map((p) => ({ href: "/product/" + (p.slug || p.id), image: (p.gallery?.[0]?.url || p.images[0]) as string, name: p.name, priceCents: p.priceCents, alt: p.gallery?.[0]?.alt || p.name }));

  const topCats = db.categories.filter((c) => !c.parentId && c.active !== false);
  const scopeCount = (cid: string) => products.filter((p) => p.categoryId === cid || db.categories.find((c) => c.id === p.categoryId)?.parentId === cid).length;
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
      {/* HERO */}
      <section className="mt-6 rounded-[2rem] overflow-hidden bg-ink text-white relative fade-up">
        <div aria-hidden="true" className="absolute inset-0 pointer-events-none">
          <Parallax speed={0.28} className="absolute -top-20 -start-16"><div className="h-64 w-64 rounded-full bg-pine2/35 blur-3xl" /></Parallax>
          <Parallax speed={0.18} className="absolute -bottom-24 end-1/3"><div className="h-72 w-72 rounded-full bg-gold/20 blur-3xl" /></Parallax>
        </div>
        <div className="grid lg:grid-cols-2 relative">
          <div className="p-7 sm:p-12 relative z-10">
            <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-[11px] font-bold tracking-widest uppercase"><Sparkles size={13} className="text-gold" /> Tangier · Maroc · {t.cod}</p>
            <h1 className="font-display text-4xl sm:text-5xl font-black leading-[1.05] mt-4 fade-up" style={{ animationDelay: "120ms" }}>{lang === "ar" ? "كل تجارة طنجة، في مكان واحد." : lang === "en" ? "All of Tangier's commerce, in one place." : "Tout le commerce de Tanger, enfin réuni."}</h1>
            <p className="mt-4 text-white/75 max-w-lg fade-up" style={{ animationDelay: "210ms" }}>{t.heroSub}</p>
            <p className="mt-2 text-gold text-sm font-semibold italic fade-up" style={{ animationDelay: "270ms" }}>{t.mission}</p>
            <div className="mt-7 flex flex-wrap gap-3 fade-up" style={{ animationDelay: "340ms" }}>
              <Magnetic><Link href="/shop" className="rounded-full bg-gold text-ink px-6 py-3 font-extrabold hover:bg-yellow-300 active:scale-95 transition shadow-card">{t.shopNow}</Link></Magnetic>
              <Magnetic><Link href="/stores" className="rounded-full border border-white/40 px-6 py-3 font-extrabold hover:bg-white/10 active:scale-95 transition">{t.browseStores}</Link></Magnetic>
            </div>
            <form method="GET" action="/shop" className="mt-5 max-w-lg" role="search">
              <div className="relative">
                <Search size={18} className="absolute start-4 top-1/2 -translate-y-1/2 text-stone-400" />
                <input name="q" aria-label={t.search} placeholder={t.search} className="w-full rounded-full bg-white text-ink ps-11 pe-4 py-3.5 text-sm shadow-pop" />
              </div>
            </form>
            <div className="mt-8 grid grid-cols-3 gap-3 text-center text-xs">
              <div className="rounded-2xl bg-white/5 p-3"><ShieldCheck className="mx-auto text-gold" size={20} /><p className="mt-1 font-bold">{t.verifiedSeller}</p></div>
              <div className="rounded-2xl bg-white/5 p-3"><Truck className="mx-auto text-gold" size={20} /><p className="mt-1 font-bold">{t.freeDeliveryFrom} {freeAbove} MAD</p></div>
              <div className="rounded-2xl bg-white/5 p-3"><Banknote className="mx-auto text-gold" size={20} /><p className="mt-1 font-bold">{t.cod}</p></div>
            </div>
          </div>
          <div className="relative min-h-[260px] overflow-hidden">
            <Parallax speed={0.16} className="absolute inset-0">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="https://images.unsplash.com/photo-1483985988355-763728e1935b?auto=format&fit=crop&w=1400&q=70" alt="Shopping à Tanger" className="h-full w-full object-cover scale-[1.15]" />
            </Parallax>
            <div className="absolute inset-0 bg-gradient-to-t from-ink/60 via-transparent to-transparent" />
            <div className="absolute bottom-4 start-4 end-4 rounded-2xl bg-white/95 text-ink p-4 flex items-center gap-3 shadow-pop">
              <span className="grid place-items-center w-11 h-11 rounded-2xl bg-pine text-white"><Store size={20} /></span>
              <div><p className="font-bold text-sm">{t.qrTitle}</p><p className="text-xs text-stone-500">{t.followNote}</p></div>
            </div>
          </div>
        </div>
      </section>

      {/* PROMO */}
      {db.promotions.filter((p) => p.active).map((p) => (
        <section key={p.id} className="mt-6 rounded-3xl bg-gradient-to-r from-clay to-gold text-white p-5 sm:p-7 flex flex-wrap items-center justify-between gap-3">
          <div><p className="text-[11px] font-bold tracking-widest uppercase opacity-80">{t.mainPromo}</p><h3 className="font-display text-xl sm:text-2xl font-black mt-1">{p.title}</h3><p className="text-sm text-white/85 max-w-2xl">{p.description}</p></div>
          <Link href="/shop" className="rounded-full bg-white text-clay px-5 py-2.5 font-extrabold text-sm">{t.shopNow}</Link>
        </section>
      ))}

      {/* CATEGORIES */}
      <Section title={t.categories}>
        <Stagger className="grid grid-cols-3 sm:grid-cols-6 gap-3" variant="scale">
          {topCats.map((c) => (
            <div key={c.id} className="h-full rounded-3xl bg-white border border-line shadow-card p-4 text-center card-hover">
              <Link href={"/shop?category=" + c.id} className="block">
                {c.image ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={c.image} alt={catName(c.name, lang)} className="h-12 w-12 mx-auto rounded-2xl object-cover" /> : <span className="text-3xl">{c.icon}</span>}
                <p className="mt-2 font-bold text-sm">{catName(c.name, lang)}</p>
                <p className="text-[11px] text-stone-400">{scopeCount(c.id)} · {t.results}</p>
              </Link>
              {db.categories.filter((s) => s.parentId === c.id && s.active !== false).length > 0 && (
                <div className="mt-2 flex flex-wrap justify-center gap-1">
                  {db.categories.filter((s) => s.parentId === c.id && s.active !== false).slice(0, 3).map((s) => (
                    <Link key={s.id} href={"/shop?category=" + s.id} className="chip bg-sand text-stone-600 hover:bg-pine/10 hover:text-pine transition">{catName(s.name, lang)}</Link>
                  ))}
                </div>
              )}
            </div>
          ))}
        </Stagger>
      </Section>

      {/* MEDIA SHOWCASE — real catalog imagery, section-transition band */}
      <div className="mt-14">
        <Reveal variant="blur">
          <SectionDivider className="text-pine/15" />
          <MediaShowcase items={showcaseItems} title={t.showcaseTitle} subtitle={t.showcaseSub} ctaLabel={t.shop} ctaHref="/shop" />
          <SectionDivider flip className="text-pine/15" />
        </Reveal>
      </div>

      <Section title={t.trending} href="/shop?sort=best" variant="blur">
        {trending.length ? <Stagger className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">{trending.map((p) => <ProductCard key={p.id} product={p} merchant={merchants.get(p.merchantId)} />)}</Stagger> : <p className="text-stone-500">{t.noProducts}</p>}
      </Section>

      {/* FEATURED BRANDS */}
      {brands.length > 0 && <Section title={t.featuredBrands} href="/stores">
        <div className="flex gap-3 overflow-x-auto no-scrollbar pb-2">
          {brands.map((m) => (
            <Link key={m.id} href={"/store/" + m.slug} className="min-w-[220px] rounded-3xl bg-white border border-line shadow-card p-4 card-hover">
              <div className="h-20 rounded-2xl bg-sand overflow-hidden">{m.cover ? <img src={m.cover} className="h-full w-full object-cover" alt="" /> : <div className="h-full grid place-items-center font-display font-black text-2xl text-pine">{m.name.replace(/^Demo\s—\s/, "")[0]}</div>}</div>
              <p className="mt-3 font-bold">{m.name}</p><VerifiedBadge merchant={m} />
              <p className="text-xs text-stone-500 mt-1">{sellerTypeLabel(m.type, lang)} · {m.city}</p>
            </Link>
          ))}
        </div>
      </Section>}

      <Section title={t.localStores + " — " + nearbyCity} href="/stores" variant="left">
        <Stagger className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4" variant="left">
          {stores.map((m) => (
            <Link key={m.id} href={"/store/" + m.slug} className="rounded-3xl bg-white border border-line shadow-card overflow-hidden card-hover">
              <div className="h-28 bg-sand overflow-hidden">{m.cover ? <img src={m.cover} className="h-full w-full object-cover" alt="" /> : <img src="https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=800&q=60" className="h-full w-full object-cover" alt="" />}</div>
              <div className="p-4"><p className="font-bold">{m.name}</p><div className="mt-1"><VerifiedBadge merchant={m} /></div><p className="text-xs text-stone-500 mt-1.5 line-clamp-2">{m.description}</p><p className="text-xs font-bold text-pine mt-2">{products.filter((p) => p.merchantId === m.id).length} · {t.results} — {m.city}</p></div>
            </Link>
          ))}
        </Stagger>
      </Section>

      <Section title={t.newArrivals} href="/shop?sort=newest" variant="right">
        <Stagger className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4" variant="scale">{newest.map((p) => <ProductCard key={p.id} product={p} merchant={merchants.get(p.merchantId)} />)}</Stagger>
      </Section>

      {sponsored.length > 0 && (
        <Section title={t.sponsored} href="/shop">
          <Stagger className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">{sponsored.map((p) => <ProductCard key={p.id} product={p} merchant={merchants.get(p.merchantId)} sponsored />)}</Stagger>
          <p className="mt-3 text-[11px] text-yellow-800 bg-gold/15 border border-gold/40 rounded-xl px-3 py-2">{lang === "ar" ? "مواضع ممولة — تظهر عليها علامة «مممول». الترتيب العضوي أدناه مستقل تماماً ولا يمكن شراؤه." : lang === "en" ? "Sponsored placements — always labelled. Organic ranking below is completely separate and cannot be bought." : "Placements sponsorisés — toujours étiquetés « Sponsorisé ». Le classement organique ci-dessous est indépendant et ne peut pas être acheté."}</p>
        </Section>
      )}

      <Section title={t.featured} href="/shop" variant="blur">
        <Stagger className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4" variant="blur">{featured.map((p) => <ProductCard key={p.id} product={p} merchant={merchants.get(p.merchantId)} />)}</Stagger>
      </Section>

      <Section title={t.recommended}>
        <Stagger className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">{recommended.map((p) => <ProductCard key={p.id} product={p} merchant={merchants.get(p.merchantId)} />)}</Stagger>
        <p className="mt-3 text-[11px] text-stone-400">{lang === "ar" ? "الترتيب يعتمد على التوفر وجودة الخدمة وحداثة المنتجات — لا يمكن للبائعين شراء الترتيب العضوي." : lang === "en" ? "Ranking uses availability, fulfilment reliability and freshness — sellers cannot buy organic ranking." : "Le classement combine disponibilité, fiabilité de livraison et fraîcheur — les vendeurs ne peuvent pas acheter le classement organique."}</p>
      </Section>

      <RecentlyViewed merchants={Object.fromEntries([...merchants.entries()].map(([k, v]) => [k, v]))} />
    </div>
  );
}
