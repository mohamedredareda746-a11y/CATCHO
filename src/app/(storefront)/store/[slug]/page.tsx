import { notFound, permanentRedirect } from "next/navigation";
import { catalog } from "@/lib/server";
import { storeHref } from "@/lib/storeUrl";

/**
 * Legacy `/store/{slug}` links (bookmarks, QR codes, old campaigns) keep working:
 * they permanently redirect to the canonical `/{city}/shops/{handle}` URL.
 */
export const dynamic = "force-dynamic";

export default function LegacyStorePage({ params }: { params: { slug: string } }) {
  const { db } = catalog();
  const wanted = params.slug.toLowerCase();
  const m = db.merchants.find((x) => (x.slug || "").toLowerCase() === wanted || (x.handle || "").toLowerCase() === wanted);
  if (!m || m.status !== "active") notFound();
  permanentRedirect(storeHref(m));
}
