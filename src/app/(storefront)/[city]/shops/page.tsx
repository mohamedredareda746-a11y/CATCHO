import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { MapPin } from "lucide-react";
import { catalog } from "@/lib/server";
import { DICTS } from "@/lib/i18n";
import { storeHref, citySlug } from "@/lib/storeUrl";
import { ProductCard } from "@/components/ui";

/**
 * City directory: `/{city}/shops` — every verified store trading in that city.
 * Also the landing page that gives each city its own crawlable entry point.
 */
export const dynamic = "force-dynamic";

const storesOfCity = (city: string) => {
  const { db, products } = catalog();
  const wanted = city.toLowerCase();
  return db.merchants
    .filter((m) => m.status === "active" && citySlug(m.city) === wanted)
    .map((m) => ({ m, count: products.filter((p) => p.merchantId === m.id).length, sample: products.filter((p) => p.merchantId === m.id).slice(0, 4) }));
};

export function generateMetadata({ params }: { params: { city: string } }): Metadata {
  const stores = storesOfCity(params.city);
  const label = stores[0]?.m.city || params.city;
  return {
    title: `${label} — ${stores.length} · Catch`,
    description: `${stores.length} boutiques vérifiées à ${label}. Paiement à la livraison.`,
    alternates: { canonical: `/${citySlug(label)}/shops` },
  };
}

export default function CityShopsPage({ params }: { params: { city: string } }) {
  const stores = storesOfCity(params.city);
  if (!stores.length) notFound();
  const { lang } = catalog();
  const t = DICTS[lang];
  const city = stores[0].m.city;
  return (
    <div className="mx-auto max-w-7xl px-3 sm:px-6 py-6">
      <p className="text-[11px] font-black uppercase tracking-widest text-pine inline-flex items-center gap-1"><MapPin size={12} /> {city}</p>
      <h1 className="mt-1 font-display text-2xl sm:text-3xl font-black">{stores.length} · {t.stores}</h1>

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        {stores.map(({ m, count, sample }) => (
          <article key={m.id} className="rounded-3xl bg-white border border-line shadow-card overflow-hidden">
            <Link href={storeHref(m)} className="flex items-center gap-3 p-4 hover:bg-sand/60 transition">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-pine text-white font-display text-lg font-black">{m.name[0]}</span>
              <span className="min-w-0">
                <span className="block truncate font-black text-ink">{m.name}</span>
                <span className="block text-[11.5px] font-semibold text-stone-500">@{m.handle} · {m.district} · {count} {t.results}</span>
              </span>
            </Link>
            <div className="grid grid-cols-2 gap-1.5 px-4 pb-4">
              {sample.map((p) => <div key={p.id} className="pointer-events-none"><ProductCard product={p} merchant={m} compact /></div>)}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
