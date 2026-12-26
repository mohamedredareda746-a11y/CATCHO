import { NextRequest, NextResponse } from "next/server";
import { loadDB, mutate } from "@/lib/db";
import { uid } from "@/lib/logic";
import { QR_COOKIE, CAMPAIGN_COOKIE, cookieSecure } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** Catch QR entry point: records the scan, sets attribution cookie, redirects to the storefront. */
export async function GET(req: NextRequest, { params }: { params: { code: string } }) {
  const db = loadDB();
  const code = decodeURIComponent(params.code);
  const m = db.merchants.find((x) => x.qrCode === code);
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host") || "localhost:3000";
  const base = "http://" + host;
  if (!m) {
    // Campaign QR entry point (/s/<CAMPAIGN-CODE>): scan attributed to the campaign.
    const c = (db.qrCampaigns || []).find((x) => x.code === code && x.active);
    const cm = c ? db.merchants.find((x) => x.id === c.merchantId) : undefined;
    if (c && cm) {
      mutate((d) => { d.analytics.push({ id: uid(), type: "qr_scan", merchantId: cm.id, qrCode: cm.qrCode, campaignId: c.id, createdAt: new Date().toISOString() }); });
      const res = NextResponse.redirect(base + "/store/" + cm.slug);
      res.cookies.set(QR_COOKIE, cm.qrCode, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 30, secure: cookieSecure() });
      res.cookies.set(CAMPAIGN_COOKIE, c.code, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 30, secure: cookieSecure() });
      return res;
    }
    return NextResponse.redirect(base + "/stores");
  }
  mutate((d) => { d.analytics.push({ id: uid(), type: "qr_scan", merchantId: m.id, qrCode: m.qrCode, createdAt: new Date().toISOString() }); });
  const res = NextResponse.redirect(base + "/store/" + m.slug);
  res.cookies.set(QR_COOKIE, m.qrCode, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 30, secure: cookieSecure() });
  return res;
}
