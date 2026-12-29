import Link from "next/link";
import { cleanBrandName, usableDescription } from "@/lib/displayText";
import { catalog } from "@/lib/server";
import { DICTS } from "@/lib/i18n";
import { VerifiedBadge } from "@/components/ui";
import { sellerTypeLabel, merchantCategoryLabel } from "@/lib/logic";
import { storeHref } from "@/lib/storeUrl";

export const dynamic = "force-dynamic";

export default function StoresPage({ searchParams }: { searchParams: { q?: string; city?: string } }) {
  const { db, products, lang } = catalog();
  const t = DICTS[lang];
  let list = db.merchants.filter((m) => m.status === "active" && m.verificationStatus === "verified");
  if (searchParams.q) list = list.filter((m) => (m.name + m.category + m.description).toLowerCase().includes(searchParams.q!.toLowerCase()));
  if (searchParams.city) list = list.filter((m) => m.city === searchParams.city);
  const cities = [...new Set(db.merchants.map((m) => m.city))];
  return (
    <div className="mx-auto max-w-7xl px-3 sm:px-6 py-6">
      <h1 className="font-display text-3xl font-black">{t.localStores} {t.inCity}</h1>
      <form method="GET" action="/stores" className="mt-4 flex flex-wrap gap-2">
        <input name="q" defaultValue={searchParams.q || ""} placeholder={t.search} className="flex-1 min-w-[200px] rounded-full border border-line bg-white px-4 py-2.5 text-sm" />
        <select name="city" defaultValue={searchParams.city || ""} className="rounded-full border border-line bg-white px-4 py-2.5 text-sm font-semibold"><option value="">—</option>{cities.map((c) => <option key={c}>{c}</option>)}</select>
        <button className="rounded-full bg-pine text-white px-5 py-2.5 font-bold text-sm">{t.apply}</button>
      </form>
      <div className="mt-6 grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {list.map((m) => (
          <Link key={m.id} href={storeHref(m)} className="rounded-3xl bg-white border border-line shadow-card overflow-hidden card-hover">
            <div className="h-32 bg-sand overflow-hidden">{m.cover ? <img src={m.cover} className="h-full w-full object-cover" alt="" /> : <img src="/img/covers/medina-crafts-tanger.jpg" className="h-full w-full object-cover" alt="" />}</div>
            <div className="p-4">
              <p className="font-extrabold text-lg">{cleanBrandName(m.name)}</p><div className="mt-1"><VerifiedBadge merchant={m} /></div>
              <p className="text-xs text-stone-500 mt-1">{sellerTypeLabel(m.type, lang)} · {merchantCategoryLabel(m.category, lang)} · {m.city} — {m.district}</p>
              {usableDescription(m.description) && <p className="text-sm text-stone-600 mt-2 line-clamp-2">{usableDescription(m.description)}</p>}
              <p className="text-xs font-bold text-pine mt-3">{products.filter((p) => p.merchantId === m.id).length} · {t.results} →</p>
            </div>
          </Link>
        ))}
      </div>
      {list.length === 0 && <p className="mt-8 text-stone-500">{t.empty}</p>}
    </div>
  );
}
