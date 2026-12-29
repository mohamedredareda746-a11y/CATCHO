#!/usr/bin/env node
/**
 * One-off analysis: for every catalogue photo, measure the average colour of
 * its outer border ring — i.e. the colour of the picture's own background — and
 * bucket it into a coarse tone (light / warm / green / blue / rose / dark / neutral).
 *
 * The homepage category grid uses this to place four photos with the SAME
 * background tone inside one big card, and to tint each tile with its own
 * picture background so the photo blends into the card.
 *
 * Usage: node scripts/analyze-image-bg.mjs   (rewrites src/lib/imageBackgrounds.json)
 */
import fs from "fs";
import path from "path";
import sharp from "sharp";

const ROOT = path.resolve(import.meta.dirname, "..");
const DIRS = ["public/img/products", "public/img/covers", "public/img/categories"];
const OUT = path.join(ROOT, "src/lib/imageBackgrounds.json");

const hex = (r, g, b) => "#" + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");

function tone(r, g, b) {
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2 / 255;
  const d = max - min;
  const s = d === 0 ? 0 : d / (255 - Math.abs(2 * l * 255 - 255) || 1);
  let h = 0;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h = (h * 60 + 360) % 360;
  }
  if (l < 0.32) return "dark";
  if (l > 0.86 && s < 0.18) return "light";
  if (s < 0.12) return "neutral";
  if (h < 18 || h >= 330) return "rose";
  if (h < 45) return "warm";
  if (h < 70) return "gold";
  if (h < 170) return "green";
  if (h < 260) return "blue";
  return "violet";
}

const out = {};
for (const dir of DIRS) {
  const abs = path.join(ROOT, dir);
  if (!fs.existsSync(abs)) continue;
  for (const file of fs.readdirSync(abs).sort()) {
    if (!/\.(jpe?g|png|webp)$/i.test(file)) continue;
    const full = path.join(abs, file);
    const { data, info } = await sharp(full).resize(40, 40, { fit: "fill" }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const { width: w, height: h, channels: c } = info;
    let r = 0, g = 0, b = 0, n = 0;
    const ring = 3; // px thickness of the border ring we sample
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (!(x < ring || x >= w - ring || y < ring || y >= h - ring)) continue;
        const i = (y * w + x) * c;
        r += data[i]; g += data[i + 1]; b += data[i + 2]; n++;
      }
    }
    const avgr = r / n, avgg = g / n, avgb = b / n;
    const key = "/" + path.relative(path.join(ROOT, "public"), full).split(path.sep).join("/");
    out[key] = { bg: hex(avgr, avgg, avgb), tone: tone(avgr, avgg, avgb) };
  }
}
fs.writeFileSync(OUT, JSON.stringify(out, null, 0) + "\n");
const tones = {};
for (const v of Object.values(out)) tones[v.tone] = (tones[v.tone] || 0) + 1;
console.log(`[image-bg] wrote ${Object.keys(out).length} entries to ${path.relative(ROOT, OUT)}`);
console.log("[image-bg] tones:", tones);
