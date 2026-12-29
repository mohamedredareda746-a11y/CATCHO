import { catalog, catName } from "@/lib/server";
import { DICTS } from "@/lib/i18n";
import { RecentlyViewed } from "@/components/RecentlyViewed";
import { CategoryWall } from "@/components/CategoryWall";
import { buildGallery } from "@/lib/homeGallery";

export const dynamic = "force-dynamic";

export default function Home() {
  const { db, merchants, products, lang } = catalog();
  const t = DICTS[lang];

  const FALLBACK_IMG = "/img/categories/electronique.jpg";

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

      <RecentlyViewed merchants={Object.fromEntries([...merchants.entries()].map(([k, v]) => [k, v]))} />
    </div>
  );
}
