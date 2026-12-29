import { NextRequest, NextResponse } from "next/server";
import { handle } from "@/lib/handlers";
import { currentUser, guestId, qrCookieValue, campaignCookieValue, rateLimited, clientKey, CAMPAIGN_COOKIE, cookieSecure } from "@/lib/auth";
import { loadDB } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Read-only actions allowed over GET. Everything else is POST-only, so a
 *  plain cross-site <img>/link can never trigger a state change (CSRF-safe
 *  dispatch). growth:visit only records an anonymous visit event. */
const GET_ALLOWED = new Set(["store:handleAvailable", "me", "cart:get", "notifications", "orders:mine", "merchant:overview", "merchant:growthOverview", "merchant:reviewsList", "admin:overview", "admin:codReport", "growth:visit", "site:footer", "site:settings"]);
const MAX_BODY_BYTES = 1024 * 1024; // 1 MiB JSON guard (uploads use their own route)

async function dispatch(req: NextRequest) {
  const started = Date.now();
  const url = new URL(req.url);
  const action = url.searchParams.get("action") || (req.method === "POST" ? (await req.clone().json().catch(() => ({})))?.action : null);
  const log = (status: number, userRole?: string | null) =>
    console.log(JSON.stringify({ ts: new Date().toISOString(), evt: "api", action: action || "?", method: req.method, status, ms: Date.now() - started, role: userRole || null }));
  try {
    if (action === "health") {
      loadDB(); // ensures the adapter is alive (seeds on very first boot)
      const r = NextResponse.json({ ok: true, service: "catch-marketplace", db: "ok", ts: new Date().toISOString() });
      log(200); return r;
    }
    if (!action) { log(400); return NextResponse.json({ error: "action required" }, { status: 400 }); }
    if (req.method === "GET" && !GET_ALLOWED.has(action)) {
      log(405); return NextResponse.json({ error: "Méthode non autorisée pour cette action." }, { status: 405 });
    }
    if (req.method === "POST") {
      const len = Number(req.headers.get("content-length") || 0);
      if (len > MAX_BODY_BYTES) { log(413); return NextResponse.json({ error: "Corps de requête trop volumineux." }, { status: 413 }); }
    }
    const ipKey = clientKey(req);
    if ((action === "login" || action === "register") && rateLimited(ipKey)) {
      log(429); return NextResponse.json({ error: "Trop de tentatives. Réessayez dans quelques minutes." }, { status: 429 });
    }
    const user = await currentUser();
    if (action === "checkout" && rateLimited("co:" + (user?.id || guestId() + "@" + ipKey), 30)) {
      log(429, user?.role); return NextResponse.json({ error: "Trop de commandes en peu de temps. Réessayez dans quelques minutes." }, { status: 429 });
    }
    const body = req.method === "POST" ? await req.json().catch(() => ({})) : Object.fromEntries(url.searchParams.entries());
    delete body.action;
    const db = loadDB();
    const qrMerchantId = qrCookieValue() ? db.merchants.find((m) => m.qrCode === qrCookieValue())?.id : undefined;
    const campCode = campaignCookieValue();
    const camp = campCode ? (db.qrCampaigns || []).find((c) => c.code === campCode && c.active) : undefined;
    const r = await handle(action, body, { user, guest: guestId(), qrMerchantId, campaign: camp ? { campaignId: camp.id, merchantId: camp.merchantId, code: camp.code } : undefined });
    const res = NextResponse.json(r.json, { status: r.status });
    // Cart/account data is per-session: never let a proxy or the browser reuse it.
    res.headers.set("Cache-Control", "no-store, max-age=0");
    // Campaign link landing: persist attribution for the checkout (30 days, httpOnly).
    if (action === "growth:visit" && (r.json as any)?.campaignCode) {
      res.cookies.set(CAMPAIGN_COOKIE, String((r.json as any).campaignCode), { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 30, secure: cookieSecure() });
    }
    log(r.status, user?.role);
    return res;
  } catch (e) {
    console.error(JSON.stringify({ ts: new Date().toISOString(), evt: "api_error", action: action || "?", method: req.method, error: e instanceof Error ? e.message : String(e) }));
    log(500);
    return NextResponse.json({ error: "Erreur interne du serveur." }, { status: 500 });
  }
}
export async function GET(req: NextRequest) { return dispatch(req); }
export async function POST(req: NextRequest) { return dispatch(req); }
