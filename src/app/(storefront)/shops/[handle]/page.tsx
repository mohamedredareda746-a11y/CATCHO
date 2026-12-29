import { notFound, permanentRedirect } from "next/navigation";
import { catalog } from "@/lib/server";
import { activeAlias, storeHref } from "@/lib/storeUrl";

/**
 * Short share link `/shops/{handle}` → canonical `/{city}/shops/{handle}`.
 * Handy for print/QR and for people who type the username only.
 */
export const dynamic = "force-dynamic";

export default function ShortStoreLink({ params }: { params: { handle: string } }) {
  const { db } = catalog();
  const wanted = params.handle.toLowerCase();
  const m = db.merchants.find((x) => x.status === "active" && ((x.handle || x.slug || "").toLowerCase() === wanted || activeAlias(x, wanted)));
  if (!m) notFound();
  permanentRedirect(storeHref(m));
}
