import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { catalog, catName } from "@/lib/server";
import { DICTS } from "@/lib/i18n";
import { ProductCard } from "@/components/ui";
import { RecentlyViewed } from "@/components/RecentlyViewed";
import { SafeImg } from "@/components/SafeImg";

export const dynamic = "force-dynamic";

export default function Home() {
  const { db, merchants, products, ranked, lang } = catalog();
  const t = DICTS[lang];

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

  // ---- unique-image allocation: a photo (and product) is shown in ONE card tile only ----
  const usedImg = new Set<string>();
  const usedProd = new Set<string>();
  const take = (url?: string | null): string | undefined => {
    if (url && !usedImg.has(url)) { usedImg.add(url); return url; }
    return undefined;
  };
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

  return (
    <div className="mx-auto max-w-7xl px-3 sm:px-6 pb-4">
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
