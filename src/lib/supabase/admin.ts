import { createClient } from "@supabase/supabase-js";

/**
 * Service-role Supabase client — SERVER ONLY.
 *
 * This key bypasses Row Level Security. It must never be imported by client
 * components and never exposed to the browser (no NEXT_PUBLIC_ prefix).
 * Used exclusively for: admin provisioning, account suspension (sign-out
 * everywhere), and audit-log inserts. Returns null when not configured —
 * callers must refuse the operation rather than fake success.
 */
export function createServiceClient() {
  if (typeof window !== "undefined") {
    throw new Error("createServiceClient must only run on the server");
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
