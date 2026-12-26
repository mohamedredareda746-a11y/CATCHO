import { NextResponse, type NextRequest } from "next/server";
import { createServerClient, type CookieOptions } from "@supabase/ssr";

/**
 * Session refresh + route protection (Supabase mode).
 * When Supabase env vars are absent the app runs on the local MVP adapter and
 * this middleware is a pass-through (page/API layers still enforce auth).
 * The service-role key is never touched here — only the anon key + cookies,
 * so RLS applies. Route guards are defence-in-depth: handlers still enforce
 * ownership/permissions on every action.
 */
const PROTECTED_PREFIXES = ["/admin", "/merchant", "/account"];

export async function middleware(req: NextRequest) {
  const res = NextResponse.next({ request: req });
  // Security headers on covered routes.
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  res.headers.set("X-Frame-Options", "SAMEORIGIN");

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return res;

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (cookiesToSet: { name: string; value: string; options: CookieOptions }[]) => {
        cookiesToSet.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
      },
    },
  });
  // getUser() validates the JWT server-side (never trust getSession() alone).
  const { data: { user } } = await supabase.auth.getUser();

  const path = req.nextUrl.pathname;
  if (!user && PROTECTED_PREFIXES.some((p) => path === p || path.startsWith(p + "/"))) {
    const login = req.nextUrl.clone();
    login.pathname = "/login";
    login.search = "?next=" + encodeURIComponent(path);
    return NextResponse.redirect(login);
  }
  return res;
}

export const config = {
  matcher: ["/admin/:path*", "/merchant/:path*", "/account/:path*", "/api/:path*"],
};
