import { createBrowserClient } from "@supabase/ssr";

/**
 * Browser Supabase client (anon key only — safe for the browser).
 * Returns null when Supabase is not configured yet: the app then uses the
 * local MVP adapter (src/lib/db.ts) and must never fake a remote response.
 */
export function createClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;
  return createBrowserClient(url, anonKey);
}

export const isSupabaseConfigured = () => Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
