#!/usr/bin/env node
/**
 * Backup the local-adapter database + uploads.
 * Usage: node scripts/backup.mjs [destDir]
 * Env:   CATCH_DATA_FILE (default data/db.json), CATCH_UPLOADS_DIR (default data/uploads)
 * Writes <destDir>/backup-<ISO timestamp>/ with copies + manifest.json (sha256).
 * For Supabase deployments use PITR / pg_dump instead — see docs/runbook.md.
 */
import fs from "fs";
import path from "path";
import crypto from "crypto";

const dataFile = process.env.CATCH_DATA_FILE || path.join(process.cwd(), "data", "db.json");
const uploadsDir = process.env.CATCH_UPLOADS_DIR || path.join(process.cwd(), "data", "uploads");
const destRoot = process.argv[2] || path.join(process.cwd(), "backups");
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const out = path.join(destRoot, "backup-" + stamp);
fs.mkdirSync(path.join(out, "uploads"), { recursive: true });

const sha = (buf) => crypto.createHash("sha256").update(buf).digest("hex");
const manifest = { createdAt: new Date().toISOString(), appEnv: process.env.APP_ENV || "development", files: [] };

function copyFile(src, rel) {
  const buf = fs.readFileSync(src);
  const dest = path.join(out, rel);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, buf);
  manifest.files.push({ path: rel, bytes: buf.length, sha256: sha(buf) });
}

if (fs.existsSync(dataFile)) copyFile(dataFile, path.basename(dataFile));
else { console.error("No DB file at " + dataFile); process.exit(1); }

function walk(dir, base) {
  if (!fs.existsSync(dir)) return;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full, base);
    else if (e.isFile()) copyFile(full, path.join("uploads", path.relative(base, full)));
  }
}
walk(uploadsDir, uploadsDir);

fs.writeFileSync(path.join(out, "manifest.json"), JSON.stringify(manifest, null, 2));
console.log(`Backup written to ${out} (${manifest.files.length} files, ${manifest.files.reduce((s, f) => s + f.bytes, 0)} bytes)`);
