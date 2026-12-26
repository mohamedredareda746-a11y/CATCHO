#!/usr/bin/env node
/**
 * Validate environment configuration for the target environment.
 * Usage: APP_ENV=staging node scripts/check-env.mjs   (loads .env.<env> if present)
 * Exits non-zero on blockers. Warnings are printed but do not fail.
 */
import fs from "fs";

const envName = process.env.APP_ENV || "development";
const envFile = `.env.${envName}`;
if (fs.existsSync(envFile) && envName !== "development") {
  for (const line of fs.readFileSync(envFile, "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^"|"$/g, "");
  }
  console.log(`Loaded ${envFile}`);
}
const errors = [], warnings = [];
const e = process.env;
const isProd = envName === "production";

if (isProd) {
  if ((e.CATCH_DEMO_PASSWORD || "") && e.CATCH_DEMO_PASSWORD.length < 12) errors.push("CATCH_DEMO_PASSWORD is set but weak — production must not define it (demo accounts are never seeded in production anyway).");
  if (!e.CATCH_BOOTSTRAP_ADMIN_EMAIL || !e.CATCH_BOOTSTRAP_ADMIN_PASSWORD) warnings.push("No bootstrap Boss configured (CATCH_BOOTSTRAP_ADMIN_EMAIL/PASSWORD) — first admin must be provisioned another way (e.g. Supabase Auth).");
  else if (e.CATCH_BOOTSTRAP_ADMIN_PASSWORD.length < 12) errors.push("CATCH_BOOTSTRAP_ADMIN_PASSWORD must be >= 12 characters.");
  if (!e.CATCH_DATA_FILE && !e.NEXT_PUBLIC_SUPABASE_URL) warnings.push("Neither CATCH_DATA_FILE (local adapter) nor Supabase is configured — the app will use data/db.json by default.");
  if (e.CATCH_DATA_FILE && /staging|test/i.test(e.CATCH_DATA_FILE)) errors.push("CATCH_DATA_FILE points at a staging/test path in production.");
  if (!e.NEXT_PUBLIC_SITE_URL) warnings.push("NEXT_PUBLIC_SITE_URL unset — canonical/OG URLs will use localhost.");
} else if (envName === "staging") {
  if ((e.CATCH_DEMO_PASSWORD || "") === "catch1234") warnings.push("Staging demo password equals the well-known dev default — set a staging-only CATCH_DEMO_PASSWORD.");
  if (!e.CATCH_DATA_FILE || !/staging/.test(e.CATCH_DATA_FILE)) warnings.push("Staging should set CATCH_DATA_FILE to a staging-only path (e.g. data-staging/db.json) to guarantee separation from production data.");
  if ((e.CATCH_COOKIE_PREFIX || "catch") === "catch") warnings.push("Staging shares cookie names with production on the same host — set CATCH_COOKIE_PREFIX (e.g. catchstg) for clean separation.");
}
if (e.NEXT_PUBLIC_SUPABASE_URL && !e.NEXT_PUBLIC_SUPABASE_ANON_KEY) errors.push("NEXT_PUBLIC_SUPABASE_URL set without NEXT_PUBLIC_SUPABASE_ANON_KEY.");
if (e.NEXT_PUBLIC_SUPABASE_URL && !e.SUPABASE_SERVICE_ROLE_KEY) warnings.push("Supabase configured without SUPABASE_SERVICE_ROLE_KEY — server upload/admin paths that need it will fall back or fail.");
if (process.env.NODE_ENV === "production" && envName === "development") warnings.push("NODE_ENV=production with APP_ENV=development — set APP_ENV explicitly (staging/production).");

for (const w of warnings) console.log("WARN  " + w);
for (const x of errors) console.log("ERROR " + x);
console.log(`check-env [${envName}]: ${errors.length} error(s), ${warnings.length} warning(s)`);
process.exit(errors.length ? 1 : 0);
