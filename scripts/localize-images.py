#!/usr/bin/env python3
"""Localize all catalog imagery under public/img/ (AI photos in public/img/src
-> per-category images, per-product crop variants, merchant covers) and point
data/*.json + src/lib/db.ts at the local files. External image hosts proved
unreliable in the preview environment (white tiles), local files always load.
"""
import hashlib, json, re
from pathlib import Path
from PIL import Image, ImageEnhance

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "public/img/src"
OUT_P, OUT_C, OUT_M = ROOT / "public/img/products", ROOT / "public/img/categories", ROOT / "public/img/covers"
for d in (OUT_P, OUT_C, OUT_M):
    d.mkdir(parents=True, exist_ok=True)

CAT_SRC = {
    "cat-electronics": "cat-electronics.jpg", "cat-electronics-audio": "sub-audio.jpg",
    "cat-electronics-phones": "sub-telephones.jpg", "cat-fashion": "cat-fashion.jpg",
    "cat-fashion-shoes": "sub-chaussures.jpg", "cat-fashion-clothing": "sub-vetements.jpg",
    "cat-home": "cat-home.jpg", "cat-home-deco": "cat-home.jpg",
    "cat-beauty": "cat-beauty.jpg", "cat-beauty-parfum": "cat-beauty.jpg",
    "cat-grocery": "cat-grocery.jpg", "cat-grocery-epices": "cat-grocery.jpg",
    "cat-crafts": "cat-crafts.jpg", "cat-crafts-ceramique": "cat-crafts.jpg",
}
MERCH_SRC = {  # merchant slug -> source photo
    "medina-crafts-tanger": "cat-crafts.jpg", "tech-tangier": "cat-electronics.jpg",
    "argan-terroir": "cat-grocery.jpg", "mode-tangier": "cat-fashion.jpg",
    "dar-casa-casablanca": "cat-home.jpg", "lumiere-rabat": "cat-beauty.jpg",
}

def base_box(im):
    W, H = im.size
    if W * 3 >= H * 4:
        bw, bh = H * 4 // 3, H
        return (W - bw) // 2, 0, bw, bh
    bw, bh = W, W * 3 // 4
    return 0, (H - bh) // 2, bw, bh

def center_fit(src, out):
    im = Image.open(src).convert("RGB")
    x0, y0, bw, bh = base_box(im)
    im.crop((x0, y0, x0 + bw, y0 + bh)).resize((800, 600), Image.LANCZOS).save(out, quality=82)

def variant(src, out, seed):
    im = Image.open(src).convert("RGB")
    x0, y0, bw, bh = base_box(im)
    d = hashlib.md5(seed.encode()).digest()
    zoom = [1.0, 1.15, 1.3, 1.45][d[0] % 4]
    fx, fy = d[1] / 255.0, d[2] / 255.0
    ww, hh = int(bw / zoom), int(bh / zoom)
    cx, cy = x0 + int((bw - ww) * fx), y0 + int((bh - hh) * fy)
    crop = im.crop((cx, cy, cx + ww, cy + hh))
    if d[3] % 2:
        crop = crop.transpose(Image.FLIP_LEFT_RIGHT)
    crop = crop.resize((800, 600), Image.LANCZOS)
    crop = ImageEnhance.Color(crop).enhance(0.94 + (d[4] % 16) / 100.0)
    crop = ImageEnhance.Brightness(crop).enhance(0.97 + (d[5] % 7) / 100.0)
    crop.save(out, quality=80)

db = json.loads((ROOT / "data/db.json").read_text())
cat_by_id = {c["id"]: c for c in db["categories"]}
catid2slug = {c["id"]: c["slug"] for c in db["categories"]}

# category + cover images
for cid, fn in CAT_SRC.items():
    center_fit(SRC / fn, OUT_C / f"{catid2slug[cid]}.jpg")
for mslug, fn in MERCH_SRC.items():
    variant(SRC / fn, OUT_M / f"{mslug}.jpg", "cover:" + mslug)

# product images (crop variants from the product's category photo)
name2slug, prod_local = {}, {}
for p in db["products"]:
    slug = p.get("slug") or p["id"]
    src = SRC / CAT_SRC[p["categoryId"]]
    variant(src, OUT_P / f"{slug}.jpg", slug)
    prod_local[slug] = f"/img/products/{slug}.jpg"
    name2slug[p["name"]] = slug
print(f"generated: {len(list(OUT_P.glob('*.jpg')))} products, {len(list(OUT_C.glob('*.jpg')))} categories, {len(list(OUT_M.glob('*.jpg')))} covers")

def apply_json(path):
    d = json.loads(path.read_text())
    for c in d["categories"]:
        c["image"] = f"/img/categories/{c['slug']}.jpg"
    for m in d["merchants"]:
        if m.get("slug") in MERCH_SRC:
            m["cover"] = f"/img/covers/{m['slug']}.jpg"
    n = 0
    for p in d["products"]:
        local = prod_local.get(p.get("slug") or "") or prod_local.get(name2slug.get(p["name"], ""))
        if not local:
            continue
        p["images"] = [local]
        p["gallery"] = [{"url": local, "alt": p["name"] + " — vue principale (démo)"}]
        n += 1
    path.write_text(json.dumps(d, ensure_ascii=False, indent=1) + "\n")
    print(f"{path.relative_to(ROOT)}: {n} product images localized")

apply_json(ROOT / "data/db.json")
apply_json(ROOT / "data-staging/db.json")

# ---- patch src/lib/db.ts seed ----
p = ROOT / "src/lib/db.ts"
t = p.read_text()
old = 'const U = (id: string) => "https://images.unsplash.com/" + id + "?auto=format&fit=crop&w=900&q=70";'
if t.count(old) == 1:  # idempotent: skip when already patched
    t = t.replace(old, 'const U = (id: string) => (id.startsWith("/") ? id : "https://images.unsplash.com/" + id + "?auto=format&fit=crop&w=900&q=70");', 1)

lines = t.split("\n")
merchname2slug = {m["name"]: m["slug"] for m in db["merchants"]}
npatch = 0
for i, line in enumerate(lines):
    if "P(" in line and "photo-" in line:
        m = re.search(r'P\(\w+\.id,\s*"((?:[^"\\]|\\.)*)"', line)
        if not m:
            continue
        slug = name2slug.get(json.loads('"' + m.group(1) + '"'))
        if not slug:
            print("WARN seed product without slug mapping:", line[:80])
            continue
        lines[i] = re.sub(r'"photo-[^"]+"', f'"/img/products/{slug}.jpg"', line)
        npatch += 1
    if 'cover: U("photo-' in line:
        m = re.search(r'name: "((?:[^"\\]|\\.)*)"', line)
        if m:
            slug = merchname2slug.get(json.loads('"' + m.group(1) + '"'))
            if slug:
                lines[i] = re.sub(r'cover: U\("photo-[^"]+"\)', f'cover: U("/img/covers/{slug}.jpg")', lines[i])
t = "\n".join(lines)
t, ncat = re.subn(r'"(cat-[a-z-]+)": "photo-[^"]+"', lambda m: f'"{m.group(1)}": "/img/categories/{catid2slug[m.group(1)]}.jpg"', t)
print(f"seed: {npatch} P() lines, {ncat} category images localized")
p.write_text(t)

# provenance note on the expansion script
ep = ROOT / "scripts/expand-demo-catalog.py"
et = ep.read_text()
if "localize-images" not in et:
    ep.write_text(et.replace("#!/usr/bin/env python3\n", "#!/usr/bin/env python3\n# NOTE: imagery was later localized under public/img/ (see scripts/localize-images.py).\n", 1))
print("done")
