import { notFound, permanentRedirect } from "next/navigation";
import type { Metadata } from "next";
import CampaignVisit from "@/components/CampaignVisit";
import { PingStoreView } from "@/components/ShareStore";
import { StoreView } from "@/components/StoreView";
import { catalog } from "@/lib/server";
import { DICTS } from "@/lib/i18n";
import { activeAlias, storeCitySlug, storeHref } from "@/lib/storeUrl";

/**
 * Canonical store URL: `/{city}/shops/{handle}`.
 * The handle is the shop's unique username; the city is part of the address so a
 * shop keeps a stable, shareable link that also says where it trades. A wrong or
 * outdated city 308-redirects to the right one instead of 404-ing.
 */
export const dynamic = "force-dynamic";

function findStore(handle: string) {
  const { db, products } = catalog();
  const wanted = handle.toLowerCase();
  const direct = db.merchants.find((x) => (x.handle || x.slug || "").toLowerCase() === wanted && x.status === "active");
  // A renamed shop keeps answering on its old handle for 12 months.
  const m = direct || db.merchants.find((x) => x.status === "active" && activeAlias(x, wanted));
  if (!m) return null;
  return { m, products: products.filter((p) => p.merchantId === m.id), aliased: !direct };
}

export function generateMetadata({ params }: { params: { city: string; handle: string } }): Metadata {
  const found = findStore(params.handle);
  if (!found) return { title: "Boutique | Catch" };
  const { m } = found;
  const canonical = storeHref(m);
  return {
    title: `${m.name} — ${m.city} | Catch`,
    description: (m.description || m.name).slice(0, 160),
    alternates: { canonical },
    openGraph: {
      title: m.name,
      description: (m.description || "").slice(0, 160),
      type: "website",
      url: canonical,
      images: m.cover ? [{ url: m.cover, alt: m.name }] : undefined,
    },
  };
}

export default function StoreByCityPage({ params, searchParams }: { params: { city: string; handle: string }; searchParams?: { c?: string } }) {
  const found = findStore(params.handle);
  if (!found) notFound();
  const { m, products } = found;
  // `/ville/shops/handle` is canonical: a wrong city or an old handle sends the
  // visitor to the live URL instead of a 404.
  if (found.aliased || params.city !== storeCitySlug(m)) permanentRedirect(storeHref(m));
  const { lang } = catalog();
  const t = DICTS[lang];
  return (
    <div className="mx-auto max-w-7xl px-3 sm:px-6 py-6">
      {searchParams?.c && <CampaignVisit code={searchParams.c} />}
      <PingStoreView merchantId={m.id} />
      <StoreView m={m} products={products} t={t} lang={lang} />
    </div>
  );
}
