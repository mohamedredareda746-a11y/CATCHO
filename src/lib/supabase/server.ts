import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";

/**
 * Server Supabase client (Server Components / Route Handlers).
 * Uses the anon key + user session cookies so Row Level Security applies.
 * The service-role key must NEVER be used here for user-scoped reads;
 * privileged jobs belong in background workers with their own audit trail.
 * Returns null when Supabase env vars are not configured.
 */
export function createServerClientInstance() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;
  const cookieStore = cookies();
  return createServerClient(url, anonKey, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (cookiesToSet: { name: string; value: string; options: CookieOptions }[]) => {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Called from a Server Component — session refresh happens in middleware instead.
        }
      },
    },
  });
}
