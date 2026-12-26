import Link from "next/link";
import CampaignVisit from "@/components/CampaignVisit";
import { notFound } from "next/navigation";
import { MapPin, Clock, Phone, Mail, RotateCcw } from "lucide-react";
import { catalog } from "@/lib/server";
import { DICTS } from "@/lib/i18n";
import { ProductCard, VerifiedBadge } from "@/components/ui";
import { sellerTypeLabel } from "@/lib/logic";
import { ShareStore, PingStoreView } from "@/components/ShareStore";
import { ReportButton } from "@/components/ProductClient";
import { SmartImage } from "@/components/ui/SmartImage";
import { getStoreBySlug } from "@/lib/catalogQuery";
import type { Metadata } from "next";

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  const m = await getStoreBySlug(params.slug).catch(() => null);
  if (!m) return { title: "Boutique | Catch Tanger" };
  return {
    title: `${m.name} — ${m.city} | Catch Tanger`,
    description: (m.description || m.name).slice(0, 160),
    alternates: { canonical: "/store/" + m.slug },
    openGraph: { title: m.name, description: (m.description || "").slice(0, 160), type: "website", images: m.cover ? [{ url: m.cover, alt: m.name }] : undefined },
  };
}

export const dynamic = "force-dynamic";

export default function StorePage({ params, searchParams }: { params: { slug: string }; searchParams?: { c?: string } }) {
  const { db, merchants, products, lang } = catalog();
  const t = DICTS[lang];
  const m = db.merchants.find((x) => x.slug === params.slug);
  if (!m || m.status !== "active") notFound();
  const mine = products.filter((p) => p.merchantId === m.id);
  return (
    <div className="mx-auto max-w-7xl px-3 sm:px-6 py-6">
      {searchParams?.c && <CampaignVisit code={searchParams.c} />}
      <PingStoreView merchantId={m.id} />
      <div className="rounded-[2rem] overflow-hidden bg-ink text-white relative">
        <div className="relative h-44 sm:h-56 bg-pine"><SmartImage src={m.cover || "https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=1600&q=60"} alt={m.name} fill priority sizes="100vw" className="object-cover opacity-70" /></div>
        <div className="p-5 sm:p-8 -mt-14 relative">
          <div className="w-20 h-20 rounded-3xl bg-white text-pine grid place-items-center font-display font-black text-3xl shadow-pop border-4 border-white overflow-hidden">{m.logo ? <img src={m.logo} className="h-full w-full object-cover" alt="" /> : m.name.replace(/^Demo\s—\s/, "")[0]}</div>
          <h1 className="font-display text-3xl sm:text-4xl font-black mt-3">{m.name}</h1>
          <div className="mt-2"><VerifiedBadge merchant={m} /></div>
          <p className="mt-2 text-white/75 max-w-2xl text-sm leading-relaxed">{m.description}</p>
          <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-white/80">
            <span className="inline-flex items-center gap-1"><MapPin size={13} /> {m.address} · {m.district} · {m.city}</span>
            <span className="inline-flex items-center gap-1"><Clock size={13} /> {m.openingHours}</span>
            <span className="inline-flex items-center gap-1"><Phone size={13} /> {m.phone}</span>
            <span className="inline-flex items-center gap-1"><Mail size={13} /> {m.email}</span>
          </div>
          <p className="mt-2 text-xs font-bold text-gold">{sellerTypeLabel(m.type, lang)} · {m.category}</p>
        </div>
      </div>

      <div className="mt-5 grid sm:grid-cols-3 gap-3 text-sm">
        <div className="rounded-2xl bg-white border border-line p-4"><b className="flex items-center gap-1"><Clock size={15} className="text-pine" /> {t.openingHours}</b><p className="text-stone-600 mt-1">{m.openingHours}</p></div>
        <div className="rounded-2xl bg-white border border-line p-4"><b className="flex items-center gap-1"><RotateCcw size={15} className="text-pine" /> {t.returns}</b><p className="text-stone-600 mt-1">{m.returnPolicy}</p></div>
        <div className="rounded-2xl bg-white border border-line p-4"><b>{t.delivery}</b><p className="text-stone-600 mt-1">{m.deliveryMethods.map((x) => x === "pickup" ? t.pickup : x).join(" · ")}</p><div className="mt-2"><ReportButton targetType="merchant" targetId={m.id} label={t.report} /></div></div>
      </div>

      <h2 className="font-display text-2xl font-black mt-10 mb-4">{mine.length} · {t.results}</h2>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {mine.map((p) => <ProductCard key={p.id} product={p} merchant={m} />)}
      </div>
      {mine.length === 0 && <p className="text-stone-500">{t.noProducts}</p>}

      <div className="mt-10"><ShareStore qrCode={m.qrCode} storeName={m.name} /></div>
      <p className="mt-4 text-xs text-stone-400">{t.followNote} · <Link href="/shop?store=" className="text-pine font-bold">{t.shop}</Link></p>
    </div>
  );
}
