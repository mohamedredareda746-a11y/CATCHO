import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { catalog, catName } from "@/lib/server";
import { DICTS } from "@/lib/i18n";
import { ProductCard } from "@/components/ui";
import { RecentlyViewed } from "@/components/RecentlyViewed";
import { CategoryWall } from "@/components/CategoryWall";
import { buildGallery } from "@/lib/homeGallery";

export const dynamic = "force-dynamic";

export default function Home() {
  const { db, merchants, products, ranked, lang } = catalog();
  const t = DICTS[lang];

  const FALLBACK_IMG = "/img/categories/electronique.jpg";

  // ---- trending rail: 4 products ----
  const rail: any[] = ranked.slice(0, 4);

  // ---- category wall: 15 big cards × 4 pictures (60 photos, none repeated) ----
  const wall = buildGallery({ categories: db.categories, products, merchants: db.merchants, lang, catName }).map((g) => ({
    ...g,
    title: g.title === "localStores" ? t.localStores : g.title, // i18n placeholder from the builder
  }));

  return (
    <div className="mx-auto max-w-7xl px-3 sm:px-6 pb-4">
      {/* CATEGORY WALL — 15 big cards × 4 pictures = 60 photos, text under each picture */}
      <section className="mt-6">
        <CategoryWall groups={wall} fallback={FALLBACK_IMG} />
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
