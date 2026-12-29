#!/usr/bin/env node
/**
 * Recreate the STAGING local-adapter database from repo files only.
 *
 * Nothing here is secret and nothing is copied from git: the database is
 * produced by booting the app's own seeder (src/lib/db.ts → loadDB()), so a
 * fresh clone can rebuild a working staging preview at any time.
 *
 * Usage:
 *   node scripts/staging-seed.mjs            # create data-staging/db.json if missing
 *   node scripts/staging-seed.mjs --force    # reseed (writes a timestamped .bak first)
 *
 * Env (loaded from .env.staging when present):
 *   APP_ENV              must not be "production" (default: staging)
 *   CATCH_DATA_FILE      default data-staging/db.json  (never data/db.json here)
 *   CATCH_UPLOADS_DIR    default data-staging/uploads
 *   CATCH_DEMO_PASSWORD  optional; password of the demo accounts (never printed)
 *   CATCH_SEED_DIST_DIR  temporary boot only (default .next-seed, gitignored) —
 *                        .next/ (dev) and .next-prod/ (staging build) are never touched.
 *                        Both the temp build dir and any tsconfig.json rewrite made by
 *                        Next during the boot are removed/restored before exiting.
 *
 * Demo accounts created: see docs/staging.md (documented by ROLE only).
 * Exit codes: 0 = DB ready, 1 = error.
 */
import fs from "fs";
import net from "net";
import path from "path";
import { spawn } from "child_process";

const ROOT = process.cwd();
const args = process.argv.slice(2);
const FORCE = args.includes("--force");
const ENV_NAME = process.env.APP_ENV || "staging";

// ---- 1. env file (same convention as scripts/check-env.mjs) -----------------
const envFile = path.join(ROOT, `.env.${ENV_NAME}`);
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^"|"$/g, "");
  }
  console.log(`[staging-seed] loaded ${path.basename(envFile)}`);
}

const rel = (p) => (path.isAbsolute(p) ? p : path.join(ROOT, p));
const dataFile = rel(process.env.CATCH_DATA_FILE || path.join("data-staging", "db.json"));
const uploadsDir = rel(process.env.CATCH_UPLOADS_DIR || path.join("data-staging", "uploads"));

// ---- 2. guards --------------------------------------------------------------
if (process.env.APP_ENV === "production") {
  console.error("[staging-seed] refusing to run with APP_ENV=production — staging data must never share a production namespace.");
  process.exit(1);
}
if (dataFile === rel(path.join("data", "db.json"))) {
  console.error("[staging-seed] CATCH_DATA_FILE points at the DEV database (data/db.json). Use a staging-only path (data-staging/db.json).");
  process.exit(1);
}
if (process.env.NEXT_PUBLIC_SUPABASE_URL) {
  console.warn("[staging-seed] Supabase is configured: the app reads/writes Supabase, not this JSON file (see docs/staging.md).");
}

if (fs.existsSync(dataFile) && !FORCE) {
  console.log(`[staging-seed] ${path.relative(ROOT, dataFile)} already exists — keeping it.`);
  console.log("[staging-seed] run with --force to reseed (the current file is backed up first). Nothing was deleted.");
  process.exit(0);
}
if (fs.existsSync(dataFile) && FORCE) {
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const bak = `${dataFile}.bak-${stamp}`;
  fs.copyFileSync(dataFile, bak);
  fs.rmSync(dataFile); // the original is safe in the timestamped copy above
  console.log(`[staging-seed] existing database backed up to ${path.relative(ROOT, bak)}`);
}

fs.mkdirSync(uploadsDir, { recursive: true });

// ---- 3. boot the local adapter on an ephemeral port -------------------------
const freePort = () =>
  new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });

const nextBin = path.join(ROOT, "node_modules", "next", "dist", "bin", "next");
if (!fs.existsSync(nextBin)) {
  console.error("[staging-seed] Next.js is not installed — run `npm ci` first.");
  process.exit(1);
}

const port = await freePort();
// Next resolves distDir against the project root, so the throwaway build dir must
// live inside the repo (gitignored) — it is deleted again before we exit.
const seedDist = path.join(ROOT, process.env.CATCH_SEED_DIST_DIR || ".next-seed");
const tsconfigPath = path.join(ROOT, "tsconfig.json");
// `next dev` rewrites tsconfig include paths for its distDir: remember the file so
// the repository stays byte-identical after seeding.
const tsconfigBefore = fs.existsSync(tsconfigPath) ? fs.readFileSync(tsconfigPath, "utf8") : null;
const childEnv = {
  ...process.env,
  APP_ENV: ENV_NAME,
  CATCH_DATA_FILE: dataFile,
  CATCH_UPLOADS_DIR: uploadsDir,
  NEXT_DIST_DIR: seedDist, // never touch .next/ or .next-prod/
  NEXT_TELEMETRY_DISABLED: "1",
  PORT: String(port),
};
delete childEnv.NODE_OPTIONS;
delete childEnv.NODE_ENV; // let `next dev` pick development mode

console.log(`[staging-seed] seeding ${path.relative(ROOT, dataFile)} via the app adapter boot…`);
const child = spawn(process.execPath, [nextBin, "dev", "-p", String(port), "-H", "127.0.0.1"], {
  cwd: ROOT,
  env: childEnv,
  stdio: ["ignore", "pipe", "pipe"],
});
let log = "";
child.stdout.on("data", (b) => { log += b.toString(); });
child.stderr.on("data", (b) => { log += b.toString(); });
let exited = false;
child.on("exit", () => { exited = true; });

const cleanup = () => {
  fs.rmSync(seedDist, { recursive: true, force: true });
  if (tsconfigBefore !== null && fs.existsSync(tsconfigPath) && fs.readFileSync(tsconfigPath, "utf8") !== tsconfigBefore) {
    fs.writeFileSync(tsconfigPath, tsconfigBefore); // Next patched it for the temp distDir
  }
};
const stop = async () => {
  if (!exited) child.kill("SIGTERM");
  for (let i = 0; i < 40 && !exited; i++) await new Promise((r) => setTimeout(r, 250));
  if (!exited) child.kill("SIGKILL");
};
for (const sig of ["SIGINT", "SIGTERM"]) {
  process.on(sig, async () => { await stop(); cleanup(); process.exit(130); });
}

// ---- 4. wait for the health endpoint (it calls loadDB() → seed + save) ------
const deadline = Date.now() + 120_000;
let ready = false;
while (Date.now() < deadline) {
  if (exited) break;
  try {
    const res = await fetch(`http://127.0.0.1:${port}/api?action=health`);
    if (res.ok) {
      const body = await res.json().catch(() => ({}));
      if (body && body.ok) { ready = true; break; }
    }
  } catch { /* server still compiling */ }
  await new Promise((r) => setTimeout(r, 500));
}
await stop();
cleanup();

if (!ready) {
  console.error("[staging-seed] the app did not answer /api?action=health in time:");
  console.error(log.split("\n").slice(-15).join("\n"));
  process.exit(1);
}

// ---- 5. verify what was written (never print credentials) ------------------
if (!fs.existsSync(dataFile)) {
  console.error(`[staging-seed] no database written at ${dataFile}`);
  process.exit(1);
}
let db;
try {
  db = JSON.parse(fs.readFileSync(dataFile, "utf8"));
} catch (e) {
  console.error(`[staging-seed] ${path.relative(ROOT, dataFile)} is not valid JSON: ${e.message}`);
  process.exit(1);
}
const roles = {};
for (const u of db.users || []) roles[u.role] = (roles[u.role] || 0) + 1;
const seededSignals = (db.products || []).every((p) => !p.salesCount && !p.views && !p.ratingCount);
console.log("[staging-seed] ✔ database ready");
console.log(`  file      ${path.relative(ROOT, dataFile)}`);
console.log(`  uploads   ${path.relative(ROOT, uploadsDir)}`);
console.log(`  catalog   ${(db.products || []).length} products · ${(db.merchants || []).length} merchants · ${(db.categories || []).length} categories`);
console.log(`  accounts  ${Object.entries(roles).map(([r, n]) => `${r}:${n}`).join(" · ")} (password from CATCH_DEMO_PASSWORD — never stored here)`);
console.log(`  signals   ${seededSignals ? "all sales/views/ratings at 0 (derived from real orders later)" : "non-zero counters found — check the seeder"}`);
console.log("[staging-seed] next: NEXT_DIST_DIR=.next-prod npm run build, then start on :3100 (docs/staging.md).");
