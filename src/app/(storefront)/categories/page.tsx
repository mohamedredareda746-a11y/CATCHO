import Link from "next/link";
import { catalog, catName } from "@/lib/server";
import { DICTS } from "@/lib/i18n";
import { EmptyState } from "@/components/ui/feedback";
import { SmartImage } from "@/components/ui/SmartImage";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Catégories | Catch Tanger",
  description: "Électronique, mode, maison, cosmétique, terroir et artisanat — boutiques vérifiées de Tanger.",
  alternates: { canonical: "/categories" },
};

export const dynamic = "force-dynamic";

export default function CategoriesPage() {
  const { db, products, lang } = catalog();
  const t = DICTS[lang];
  return (
    <div className="mx-auto max-w-7xl px-3 sm:px-6 py-6">
      <h1 className="font-display text-3xl font-black">{t.categories}</h1>
      <p className="mt-1 text-sm text-stone-500">{t.tagline}</p>
      {db.categories.length ? (
        <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
          {db.categories.map((c) => {
            const inCat = products.filter((p) => p.categoryId === c.id);
            const hero = inCat.find((p) => p.images[0])?.images[0];
            return (
              <Link key={c.id} href={"/shop?category=" + c.id} className="group rounded-3xl bg-white border border-line shadow-card overflow-hidden card-hover">
                <div className="relative h-28 bg-sand overflow-hidden">
                  {hero ? (
                    <SmartImage src={hero} alt="" fill sizes="(max-width: 640px) 50vw, 33vw" className="object-cover group-hover:scale-105 transition duration-500" />
                  ) : (
                    <div className="h-full grid place-items-center text-4xl">{c.icon}</div>
                  )}
                </div>
                <div className="p-4">
                  <p className="font-extrabold">{c.icon} {catName(c.name, lang)}</p>
                  <p className="text-xs text-stone-400 mt-0.5">{inCat.length} · {t.results}</p>
                </div>
              </Link>
            );
          })}
        </div>
      ) : (
        <div className="mt-6"><EmptyState icon="🗂️" title={t.noProducts} /></div>
      )}
    </div>
  );
}
