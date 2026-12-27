import { cookies } from "next/headers";
import crypto from "crypto";
import { loadDB, mutate, verifyPassword, hashPassword } from "./db";
import { uid } from "./logic";
import { isSupabaseConfigured } from "./supabase/client";
import { createServerClientInstance } from "./supabase/server";
import type { User } from "./types";

const PREFIX = process.env.CATCH_COOKIE_PREFIX || "catch";
export const SESSION_COOKIE = PREFIX + "_session";
export const GUEST_COOKIE = PREFIX + "_guest";
export const QR_COOKIE = PREFIX + "_qr";
export const CAMPAIGN_COOKIE = PREFIX + "_campaign";
const MAX_AGE = 60 * 60 * 24 * 30;
/** Secure attribute: on in production (HTTPS), off for local http dev/staging. */
export const cookieSecure = () => process.env.NODE_ENV === "production";

/**
 * Resolve the authenticated app user server-side.
 * - Supabase mode: validates the JWT with Supabase Auth (getUser), then loads
 *   the profile (role/status/permissions) — suspended accounts are rejected.
 * - Local MVP mode: validates the httpOnly session token against the adapter DB.
 * Never trusts client-sent identity.
 */
export async function currentUser(): Promise<User | null> {
  if (isSupabaseConfigured()) {
    const supabase = createServerClientInstance();
    if (!supabase) return null;
    const { data: { user: authUser } } = await supabase.auth.getUser();
    if (!authUser) return null;
    return appUserFromSupabase(supabase, authUser.id, authUser.email || "");
  }
  const token = cookies().get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const db = loadDB();
  const s = db.sessions.find((x) => x.token === token);
  if (!s || new Date(s.expiresAt) < new Date()) return null;
  return db.users.find((u) => u.id === s.userId && u.status === "active") || null;
}

/** Map a Supabase auth user + profile row to the app User shape (server-side only). */
export async function appUserFromSupabase(
  supabase: NonNullable<ReturnType<typeof createServerClientInstance>>,
  userId: string,
  email: string,
): Promise<User | null> {
  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, email, phone, city, account_role, admin_role, permissions, status, created_at")
    .eq("id", userId)
    .maybeSingle();
  if (!profile || profile.status !== "active") return null;
  let merchantId: string | undefined;
  if (profile.account_role === "merchant") {
    const { data: m } = await supabase.from("merchants").select("id").eq("owner_user_id", userId).maybeSingle();
    merchantId = m?.id;
  }
  return {
    id: userId,
    name: profile.full_name || email,
    email: profile.email || email,
    phone: profile.phone || undefined,
    city: profile.city || undefined,
    passwordHash: "",
    passwordSalt: "",
    role: profile.account_role,
    adminRole: profile.admin_role || undefined,
    permissions: profile.permissions || undefined,
    merchantId,
    status: "active",
    createdAt: profile.created_at || new Date().toISOString(),
  } as User;
}
export function publicUser(u: User | null) {
  if (!u) return null;
  const { passwordHash: _passwordHash, passwordSalt: _passwordSalt, ...rest } = u;
  return rest;
}
export function startSession(userId: string) {
  const token = crypto.randomBytes(32).toString("hex");
  mutate((db) => {
    const now = new Date().toISOString();
    db.sessions = db.sessions.filter((s) => s.expiresAt > now); // prune expired (bounded growth)
    db.sessions.push({ token, userId, expiresAt: new Date(Date.now() + MAX_AGE * 1000).toISOString() });
  });
  cookies().set(SESSION_COOKIE, token, { httpOnly: true, sameSite: "lax", path: "/", maxAge: MAX_AGE, secure: cookieSecure() });
}
export async function endSession() {
  if (isSupabaseConfigured()) {
    const supabase = createServerClientInstance();
    if (supabase) await supabase.auth.signOut();
    return;
  }
  const token = cookies().get(SESSION_COOKIE)?.value;
  if (token) mutate((db) => { db.sessions = db.sessions.filter((s) => s.token !== token); });
  cookies().delete(SESSION_COOKIE);
}
export function guestId(): string {
  let g = cookies().get(GUEST_COOKIE)?.value;
  if (!g) { g = uid(); cookies().set(GUEST_COOKIE, g, { httpOnly: true, sameSite: "lax", path: "/", maxAge: MAX_AGE, secure: cookieSecure() }); }
  return g;
}
export function qrCookieValue(): string | undefined { return cookies().get(QR_COOKIE)?.value; }
export function campaignCookieValue(): string | undefined { return cookies().get(CAMPAIGN_COOKIE)?.value; }

const attempts = new Map<string, { n: number; at: number }>();
let lastSweep = 0;
export function rateLimited(key: string, max = 10, windowMs = 10 * 60 * 1000): boolean {
  const now = Date.now();
  if (now - lastSweep > 60000) { // opportunistic sweep: stale keys cannot accumulate forever
    lastSweep = now;
    for (const [k, v] of attempts.entries()) if (now - v.at > Math.max(windowMs, 15 * 60 * 1000)) attempts.delete(k);
  }
  const cur = attempts.get(key);
  if (!cur || now - cur.at > windowMs) { attempts.set(key, { n: 1, at: now }); return false; }
  cur.n++; return cur.n > max;
}
/** Best-effort client IP for rate limiting (first proxy hop when present). */
export function clientKey(req: { headers: { get(name: string): string | null }; ip?: string }): string {
  const fwd = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return fwd || req.ip || "anon";
}
export { hashPassword, verifyPassword };
