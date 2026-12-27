#!/usr/bin/env node
/**
 * Restore a backup created by scripts/backup.mjs.
 * Usage: node scripts/restore.mjs <backupDir> [--force]
 * Verifies sha256 manifest first. Refuses to overwrite an existing DB without --force.
 * Env: CATCH_DATA_FILE, CATCH_UPLOADS_DIR (same as backup).
 */
import fs from "fs";
import path from "path";
import crypto from "crypto";

const dir = process.argv[2];
const force = process.argv.includes("--force");
if (!dir) { console.error("Usage: node scripts/restore.mjs <backupDir> [--force]"); process.exit(1); }
const manifest = JSON.parse(fs.readFileSync(path.join(dir, "manifest.json"), "utf8"));
const sha = (buf) => crypto.createHash("sha256").update(buf).digest("hex");
for (const f of manifest.files) {
  const buf = fs.readFileSync(path.join(dir, f.path));
  if (sha(buf) !== f.sha256) { console.error("CHECKSUM MISMATCH: " + f.path); process.exit(1); }
}
console.log("Manifest verified (" + manifest.files.length + " files)");

const dataFile = process.env.CATCH_DATA_FILE || path.join(process.cwd(), "data", "db.json");
const uploadsDir = process.env.CATCH_UPLOADS_DIR || path.join(process.cwd(), "data", "uploads");
const dbName = manifest.files.find((f) => f.path.endsWith(".json") && !f.path.startsWith("uploads"))?.path || "db.json";
if (fs.existsSync(dataFile) && !force) { console.error("DB exists at " + dataFile + " — pass --force to overwrite (stop the server first)."); process.exit(1); }
fs.mkdirSync(path.dirname(dataFile), { recursive: true });
fs.copyFileSync(path.join(dir, dbName), dataFile);
for (const f of manifest.files.filter((x) => x.path.startsWith("uploads/"))) {
  const dest = path.join(uploadsDir, f.path.slice("uploads/".length));
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(path.join(dir, f.path), dest);
}
console.log("Restored to " + dataFile + " (+ uploads). Restart the server to load it.");
