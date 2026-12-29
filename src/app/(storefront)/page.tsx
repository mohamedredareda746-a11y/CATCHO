import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { catalog, catName } from "@/lib/server";
import { DICTS } from "@/lib/i18n";
import { ProductCard } from "@/components/ui";
import { RecentlyViewed } from "@/components/RecentlyViewed";
import { CategoryLoop } from "@/components/CategoryLoop";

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
  // ---- trending rail: 4 products ----
  const rail: any[] = ranked.slice(0, 4);

  // ---- category loop: 10 big-picture cards (top-level first, then sub-categories) ----
  const subCats = db.categories.filter((c) => c.parentId && c.active !== false);
  const loopCats = [...topCats, ...subCats].slice(0, 10);
  const loopItems = loopCats.map((c) => ({
    id: c.id,
    href: "/shop?category=" + c.id,
    name: cn(c.id),
    count: scopeCount(c.id),
    img: catImage(c),
    fallback: fbForCat(c.id),
    icon: c.icon,
  }));

  return (
    <div className="mx-auto max-w-7xl px-3 sm:px-6 pb-4">
      {/* CATEGORY LOOP — 10 big-picture cards, one step to the left every 5s */}
      <section className="mt-6">
        <CategoryLoop items={loopItems} resultLabel={t.results} />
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
