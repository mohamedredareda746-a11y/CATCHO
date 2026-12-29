#!/usr/bin/env node
/** Gives every merchant a unique public handle (idempotent). */
import fs from "node:fs";
import path from "node:path";

const DB = path.join(process.cwd(), "data-staging", "db.json");
const slugify = (v) => String(v || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
const db = JSON.parse(fs.readFileSync(DB, "utf8"));
const taken = new Set((db.merchants || []).map((m) => m.handle).filter(Boolean));
let added = 0, renamed = 0;

for (const m of db.merchants) {
  const base = slugify(String(m.name || "").replace(/^Demo\s*[—–-]\s*/i, "")) || "shop";
  if (m.handle && !taken.has(m.handle) === false && m.handle === base) { continue; }
  if (m.handle && !/^[a-z0-9-]+$/.test(m.handle)) { /* keep, but normalise */ }
  if (m.handle) { taken.add(m.handle); continue; }
  let handle = base, n = 2;
  while (taken.has(handle)) handle = `${base}-${n++}`;
  m.handle = handle;
  taken.add(handle);
  added++;
}
fs.writeFileSync(DB, JSON.stringify(db, null, 2) + "\n");
console.log(JSON.stringify({ merchants: db.merchants.length, added, renamed, handles: db.merchants.map((m) => `${m.handle} (${m.city})`) }));
