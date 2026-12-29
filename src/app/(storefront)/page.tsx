import Link from "next/link";
import { Banknote, MapPin, ShieldCheck, ShoppingBag, Store, Truck } from "lucide-react";
import { catalog, catName } from "@/lib/server";
import { DICTS, headlineFor } from "@/lib/i18n";
import { RecentlyViewed } from "@/components/RecentlyViewed";
import { CategoryLoop } from "@/components/CategoryLoop";
import { CategoryWall } from "@/components/CategoryWall";
import { buildGallery, catShopHref } from "@/lib/homeGallery";

export const dynamic = "force-dynamic";

export default function Home() {
  const { db, merchants, products, lang } = catalog();
  const t = DICTS[lang];

  // ---- top strip: 10 categories, 5 visible, one step to the left every 5s ----
  const topCats = db.categories.filter((c) => !c.parentId && c.active !== false);
  const subCats = db.categories.filter((c) => c.parentId && c.active !== false);
  const scopeCount = (cid: string) =>
    products.filter((p) => p.categoryId === cid || db.categories.find((c) => c.id === p.categoryId)?.parentId === cid).length;
  const CAT_FALLBACK: Record<string, string> = {
    electronique: "/img/categories/electronique.jpg",
    mode: "/img/categories/mode.jpg",
    maison: "/img/categories/maison.jpg",
    cosmetique: "/img/categories/cosmetique.jpg",
    terroir: "/img/categories/terroir.jpg",
    artisanat: "/img/categories/artisanat.jpg",
  };
  const FALLBACK_IMG = CAT_FALLBACK.electronique;
  const catById = new Map(db.categories.map((c) => [c.id, c]));
  const catImage = (c: any): string | undefined =>
    c.image ||
    products.find((x) => x.categoryId === c.id)?.images[0] ||
    products.find((x) => db.categories.find((y) => y.id === x.categoryId)?.parentId === c.id)?.images[0] ||
    CAT_FALLBACK[c.slug] ||
    (c.parentId ? CAT_FALLBACK[db.categories.find((x) => x.id === c.parentId)?.slug || ""] : undefined);
  const cn = (cid?: string) => {
    const c = cid ? catById.get(cid) : undefined;
    return c ? catName(c.name, lang) : "";
  };
  const fbForCat = (cid?: string) => {
    const c = cid ? catById.get(cid) : undefined;
    const top = c?.parentId ? catById.get(c.parentId) : c;
    return (top && CAT_FALLBACK[top.slug]) || FALLBACK_IMG;
  };
  const loopItems = [...topCats, ...subCats].slice(0, 10).map((c) => ({
    id: c.id,
    href: catShopHref(c.id, cn(c.id)),
    name: cn(c.id),
    count: scopeCount(c.id),
    img: catImage(c),
    fallback: fbForCat(c.id),
    icon: c.icon,
  }));

  // ---- category wall: 15 big cards × 4 pictures (60 photos, none repeated) ----
  const wall = buildGallery({ categories: db.categories, products, merchants: db.merchants, lang, catName }).map((g) => ({
    ...g,
    // Amazon-style: the big title is a headline, the four pictures below just illustrate it
    title: headlineFor(g.slug, lang) || (g.title === "localStores" ? t.localStores : g.title),
  }));

  return (
    <div className="mx-auto max-w-7xl px-3 sm:px-6 pb-4">
      {/* HERO — the brand promise, then proof. Solid band, never text over photos. */}
      <section className="mt-3 sm:mt-5 rounded-3xl border border-line bg-gradient-to-b from-sand to-white p-4 sm:p-7">
        <p className="text-[10.5px] font-black uppercase tracking-[0.18em] text-pine">{t.heroEyebrow}</p>
        <h1 className="mt-1.5 font-display text-[26px] sm:text-4xl font-black leading-tight text-ink max-w-3xl">{t.heroTitle}</h1>
        <p className="mt-2 text-[13px] sm:text-[15px] leading-relaxed text-stone-600 max-w-2xl">{t.heroSub}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link href="/shop" className="btn-sun px-5 py-2.5 text-[13.5px] font-black min-h-[44px] inline-flex items-center gap-1.5"><ShoppingBag size={16} /> {t.shopNow}</Link>
          <Link href="/stores" className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-5 py-2.5 text-[13.5px] font-bold text-ink hover:border-pine transition min-h-[44px]"><Store size={16} className="text-pine" /> {t.browseStores}</Link>
          <Link href="/sell" className="inline-flex items-center gap-1.5 rounded-full px-4 py-2.5 text-[13px] font-bold text-pine hover:underline min-h-[44px]">{t.becomeSeller}</Link>
        </div>
        <ul className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-2 text-[11.5px] font-bold text-stone-600">
          {[[Banknote, t.trustCod], [ShieldCheck, t.trustVerified], [Truck, t.trustDelivery], [MapPin, t.trustLocal]].map(([Icon, label], i) => {
            const I = Icon as typeof Banknote;
            return <li key={i} className="flex items-center gap-1.5"><I size={15} className="text-pine shrink-0" /> <span>{label as string}</span></li>;
          })}
        </ul>
      </section>

      {/* CATEGORY STRIP — 5 big cards in view, one step to the left every 5s */}
      <section className="mt-6">
        <CategoryLoop items={loopItems} resultLabel={t.results} />
      </section>

      {/* CATEGORY WALL — 15 big cards × 4 pictures = 60 photos, text under each picture */}
      <section className="mt-8">
        <CategoryWall groups={wall} fallback={FALLBACK_IMG} />
      </section>

      <RecentlyViewed merchants={Object.fromEntries([...merchants.entries()].map(([k, v]) => [k, v]))} />
    </div>
  );
}
