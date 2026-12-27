#!/usr/bin/env python3
# NOTE: imagery was later localized under public/img/ (see scripts/localize-images.py).
"""Expand the demo catalog so the homepage can render 40+ unique cards.

Tops up each subcategory to >=6 products and each top-level category to >=5
direct products (78 total), every product with its OWN photo. Also assigns
an image to every category, a cover to every merchant, adds two demo
merchants (Casablanca manufacturer, Rabat online brand) and marks the demo
fashion brand verified. Idempotent: re-running adds nothing (slug checks).

Applied to data/db.json, data-staging/db.json and the src/lib/db.ts seed.
"""
import copy
import json
import random
import re
import unicodedata
from datetime import datetime, timedelta, timezone
from pathlib import Path

rng = random.Random(20261226)
ROOT = Path(__file__).resolve().parent.parent
U = lambda pid: f"https://images.unsplash.com/{pid}?auto=format&fit=crop&w=900&q=70"

TOP_PHOTO = {
    "electronique": "photo-1498049794561-7780e7231661",
    "mode": "photo-1445205170230-053b83016050",
    "maison": "photo-1555041469-a586c61ea9bc",
    "cosmetique": "photo-1596462502278-27bfdc403348",
    "terroir": "photo-1542838132-92c53300491e",
    "artisanat": "photo-1524758631624-e2822e304c36",
}
COVERS = {
    "medina-crafts-tanger": "photo-1441986300917-64674bd600d8",
    "tech-tangier": "photo-1550009158-9ebf69173e03",
    "argan-terroir": "photo-1596040033229-a9821ebd058d",
    "mode-tangier": "photo-1567401893414-76b7b1e5a7a5",
    "dar-casa-casablanca": "photo-1556912167-f556f1f39fdf",
    "lumiere-rabat": "photo-1571781926291-f477ebfd024b",
}
# Ordered photo pool (thematic segments in consumption order: subcat image
# first for subcategories, then that category's new products; spares at end).
POOL = [
    # audio
    "photo-1583394838336-acd977736f90", "photo-1484704849700-f032a568e944", "photo-1546435770-a3e426bf472b",
    "photo-1590658268037-6bf12165a8df", "photo-1606220945770-b5b6c2c55bf1", "photo-1572569511254-d8f925fe2cbb",
    # phones
    "photo-1510557880182-3d4d3cba35a5", "photo-1592750475338-74cb14b21085", "photo-1616348436168-de43ad0db179",
    "photo-1598327105666-5b89351aff97", "photo-1606813907291-d86efa9b94db", "photo-1520869562399-e772f042f422",
    "photo-1580910051074-3eb694886505",
    # electronics (top)
    "photo-1579586337278-3befd40fd17a", "photo-1546868871-7041f2a55e12", "photo-1508685096489-7aacd43bd3b1",
    # shoes
    "photo-1560343090-f0409e92791a", "photo-1549298916-b41d501d3772", "photo-1491553895911-0055eca6402d",
    "photo-1600185365483-26d7a4cc7519", "photo-1606107557195-0e29a4b5b4aa", "photo-1595950653106-6c9ebd614d3a",
    # clothing
    "photo-1434389677669-e08b4cac3105", "photo-1521572163474-6864f9cf17ab", "photo-1576566588028-4147f3842f27",
    "photo-1594633312681-425c7b97ccd1", "photo-1524504388940-b1c1722653e1", "photo-1515886657613-9f3515b0c78f",
    "photo-1529139574466-a303027c1d8b",
    # fashion (top)
    "photo-1548036328-c9fa89d128fa", "photo-1584917865442-de89df76afd3",
    # decoration
    "photo-1586023492125-27b2c045efd7", "photo-1513506003901-1e6a229e2d15", "photo-1578500494198-246f612d573b",
    "photo-1493663284031-b7e3aefcae8e", "photo-1616486338812-3dadae4b4ace", "photo-1598928506311-c55ded91a20c",
    "photo-1600607687939-ce8a6c25118c",
    # home (top)
    "photo-1567016432779-094069958ea5", "photo-1513694203232-719a280e022f", "photo-1560448204-e02f11c3d0e2",
    # parfums & soins
    "photo-1594035910387-fea47794261f", "photo-1556228720-195a672e8a03", "photo-1620916566398-39f1143ab7be",
    "photo-1592945403244-b3fbafd7f539", "photo-1587017539504-67cfbddac569", "photo-1585386959984-a4155224a1ad",
    # beauty (top)
    "photo-1512496015851-a90fb38ba796", "photo-1487412947147-5cebf100ffc2", "photo-1522335789203-aabd1fc54bc9",
    "photo-1598440947619-2c35fc9aa908",
    # spices
    "photo-1532336414038-cf19250c5757", "photo-1512621776951-a57141f2eefd", "photo-1490645935967-10de6ba17061",
    "photo-1467003909585-2f8a72700288", "photo-1498837167922-ddd27525d352", "photo-1615485500704-8e990f9900f7",
    "photo-1558642452-9d2a7deb7f62",
    # terroir (top)
    "photo-1476224203421-9ac39bcb3327", "photo-1493770348161-369560ae357d",
    # ceramics
    "photo-1493106641515-6b5631de4bb9", "photo-1556760544-74068565f05c", "photo-1565193566173-7a0ee3dbe261",
    "photo-1578749556568-bc2c40e68b61", "photo-1537832816519-689ad163238b", "photo-1460661419201-fd4cecdf8a8b",
    # crafts (top)
    "photo-1473188588951-666fce8e7c68", "photo-1513364776144-60967b0f800f", "photo-1414235077428-338989a2e8c0",
    "photo-1556909212-d5b604d0c90d",
    # spares (unused unless a segment runs long)
    "photo-1526170375885-4d8ecf77b99f", "photo-1516035069371-29a1b244cc32", "photo-1471341971476-ae15ff5dd4ea",
    "photo-1496181133206-80ce9b88a853", "photo-1517336714731-489689fd1ca8", "photo-1531297484001-80022131f5a1",
    "photo-1512499617640-c74ae3a79d37", "photo-1593642632821-0f785ba67e45", "photo-1547394765-185e1e68f34e",
    "photo-1595225476474-87563907a212", "photo-1519389950473-47ba0277781c", "photo-1490481651871-ab68de25d43d",
    "photo-1483985988355-763728e1935b", "photo-1509631179647-0177331693ae", "photo-1539109136881-3be0616acf4b",
    "photo-1496747611176-843222e1e57c", "photo-1552374196-c4e7ffc6e126", "photo-1522708323590-d24dbb6b0267",
    "photo-1502672260266-1c1ef2d93688", "photo-1615873968403-89e068629265", "photo-1616594039964-ae9021a400a0",
    "photo-1595526114035-0d45ed16cfbf", "photo-1608248543803-ba4f8c70ae0b", "photo-1570172619644-dfd03ed5d881",
    "photo-1560066984-138dadb4c035", "photo-1522337660859-02fbefca4702", "photo-1586495777744-4413f21062fa",
    "photo-1556228453-efd6c1ff04f6", "photo-1466637574441-749b8f19452f", "photo-1473093295043-cdd812d0e601",
    "photo-1434056886845-dac89ffe9b56", "photo-1524805444758-089113d48a6d", "photo-1591561954557-26941169b49e",
    "photo-1555529669-e69e7aa0ba9a", "photo-1485955900006-10f4d324d411", "photo-1497366216548-37526070297c",
]
assert len(POOL) == len(set(POOL)) and not (set(POOL) & set(COVERS.values())), "pool/cover overlap"

NAMES = {
    "cat-electronics-audio": ["Casque Bluetooth réduction de bruit", "Écouteurs True Wireless sans fil", "Enceinte Bluetooth portable", "Barre de son TV 2.1", "Casque gaming filaire RGB", "Écouteurs de sport étanches", "Mini enceinte connectée", "Casque pliable voyage"],
    "cat-electronics-phones": ["Smartphone 256 Go AMOLED", "Chargeur rapide 65 W USB-C", "Batterie externe 20000 mAh", "Coque antichoc transparente", "Protection écran verre trempé", "Câble USB-C tressé 2 m", "Support téléphone bureau", "Anneau de préhension magnétique"],
    "cat-electronics": ["Ordinateur portable 15,6 pouces", "Montre connectée GPS sport", "Appareil photo instantané rétro", "Clavier mécanique RGB", "Casque VR autonome", "Drone pliable caméra 4K", "SSD externe 1 To USB 3.2", "Webcam Full HD autofocus"],
    "cat-fashion-shoes": ["Baskets running légères", "Sneakers cuir premium", "Chaussures de ville élégantes", "Sandales été confort", "Bottines cuir véritable", "Chaussures de sport respirantes", "Espadrilles toile naturelle", "Mules cuir souple"],
    "cat-fashion-clothing": ["T-shirt coton biologique", "Veste en jean stretch", "Robe d'été fluide", "Pantalon chino slim", "Pull maille fine col rond", "Chemise lin manches longues", "Hoodie molleton gratté", "Short en denim délavé"],
    "cat-fashion": ["Sac bandoulière cuir", "Montre minimaliste quartz", "Lunettes de soleil UV400", "Casquette brodée premium", "Portefeuille cuir pleine fleur", "Foulard soie imprimé", "Ceinture cuir tressée", "Sac banane urban"],
    "cat-home-deco": ["Vase céramique artisanale", "Lampe de chevet tactile", "Miroir mural doré rond", "Tapis berbère tissé main", "Coussins lin lavé (lot de 2)", "Bougie parfumée artisanale", "Cadres photos bois naturel", "Guirlande lumineuse LED"],
    "cat-home": ["Fauteuil relax en tissu", "Table basse bois massif", "Étagère murale modulable", "Parure de lit coton égyptien", "Plafonnier LED design", "Canapé convertible 3 places", "Bureau d'angle compact", "Chaise scandinave (lot de 2)"],
    "cat-beauty-parfum": ["Parfum oriental 100 ml", "Huile d'argan pure bio", "Crème hydratante visage", "Sérum vitamine C éclat", "Masque capillaire nourrissant", "Eau de toilette fraîche 50 ml", "Huile de pépins de figue", "Eau florale de rose"],
    "cat-beauty": ["Palette maquillage professionnelle", "Rouge à lèvres longue tenue", "Fond de teint fini naturel", "Kit 12 pinceaux maquillage", "Vernis gel effet salon", "Mascara volume cils intense", "Blush poudre lumineux", "Kit manucure complet"],
    "cat-grocery-epices": ["Safran pur 5 g", "Cumin moulu artisanal", "Ras el-hanout traditionnel", "Curcuma bio en poudre", "Paprika fumé premium", "Cannelle de Ceylan", "Mélange d'épices barbecue", "Gingembre moulu bio"],
    "cat-grocery": ["Huile d'argan alimentaire 250 ml", "Amlou traditionnel amandes 500 g", "Couscous fin artisanal", "Confiture de figues maison", "Harissa fumée maison", "Olives vertes marinées 500 g", "Sirop de dattes naturel", "Thé vert à la menthe 250 g"],
    "cat-crafts-ceramique": ["Assiettes grès émaillé (lot de 4)", "Bols céramique peints main", "Service à thé marocain 12 pièces", "Plat à tajine terre cuite", "Tasses porcelaine fines", "Pichet céramique artisanale", "Plats de présentation gravés", "Ramequins artisanaux (lot de 6)"],
    "cat-crafts": ["Pouf en cuir brodé", "Plateau métal gravé main", "Panier paille tressée", "Lampe cuivre martelé", "Coffret bois de cèdre", "Tentures murales tissées", "Miroir en bois sculpté", "Boîte à bijoux en thuya"],
}
PRICE_RANGE = {
    "cat-electronics-audio": (149, 899), "cat-electronics-phones": (69, 3299), "cat-electronics": (299, 4999),
    "cat-fashion-shoes": (249, 1299), "cat-fashion-clothing": (119, 799), "cat-fashion": (129, 1499),
    "cat-home-deco": (99, 1899), "cat-home": (299, 5999), "cat-beauty-parfum": (79, 1199),
    "cat-beauty": (49, 599), "cat-grocery-epices": (25, 299), "cat-grocery": (35, 249),
    "cat-crafts-ceramique": (79, 899), "cat-crafts": (119, 2499),
}
CATS_ORDER = ["cat-electronics-audio", "cat-electronics-phones", "cat-electronics", "cat-fashion-shoes", "cat-fashion-clothing",
              "cat-fashion", "cat-home-deco", "cat-home", "cat-beauty-parfum", "cat-beauty", "cat-grocery-epices",
              "cat-grocery", "cat-crafts-ceramique", "cat-crafts"]
MERCH_BY_CAT = {
    "cat-electronics-audio": ["tech"], "cat-electronics-phones": ["tech"], "cat-electronics": ["tech"],
    "cat-fashion-shoes": ["mode"], "cat-fashion-clothing": ["mode"], "cat-fashion": ["mode"],
    "cat-home-deco": ["darCasa", "medina"], "cat-home": ["darCasa"],
    "cat-beauty-parfum": ["argan", "lumiere"], "cat-beauty": ["lumiere", "argan"],
    "cat-grocery-epices": ["argan"], "cat-grocery": ["argan"],
    "cat-crafts-ceramique": ["medina"], "cat-crafts": ["medina"],
}
MERCH_BRAND = {"tech": "TechTangier", "mode": "ModeTangier", "argan": "Argan Terroir", "medina": "Médina Crafts", "darCasa": "Dar Casa", "lumiere": "Lumière Rabat"}
MERCH_SHORT = {"tech": "Tech Tangier", "mode": "Mode Tangier", "argan": "Argan & Terroir", "medina": "Médina Crafts", "darCasa": "Dar Casa", "lumiere": "Lumière Rabat"}
MERCH_SLUG = {"tech": "tech-tangier", "mode": "mode-tangier", "argan": "argan-terroir", "medina": "medina-crafts-tanger", "darCasa": "dar-casa-casablanca", "lumiere": "lumiere-rabat"}
TS_VAR = {"tech": "tech", "mode": "mode", "argan": "argan", "medina": "medina", "darCasa": "darCasa", "lumiere": "lumiere"}
NEW_MERCHANTS = [
    {"key": "darCasa", "slug": "dar-casa-casablanca", "name": "Demo — Dar Casa Casablanca", "type": "manufacturer",
     "category": "Maison & décoration", "city": "Casablanca", "district": "Maârif", "address": "88, boulevard Mohammed V (DEMO)",
     "phone": "0600000014", "email": "darcasa@catch-demo.ma", "openingHours": "Lun–Sam 9h–19h",
     "description": "Atelier de démonstration : meubles en bois massif et décoration d'intérieur — Casablanca. Données de test pré-lancement.",
     "returnPolicy": "Retour sous 7 jours si produit défectueux (démo).", "deliveryMethods": ["merchant_delivery", "courier", "third_party"],
     "labels": ["store_verified"], "qrCode": "DEMO-DARCASA", "daysAgo": 20},
    {"key": "lumiere", "slug": "lumiere-rabat", "name": "Demo — Lumière Rabat", "type": "online_brand",
     "category": "Cosmétique", "city": "Rabat", "district": "Agdal", "address": "Atelier — Rabat (DEMO)",
     "phone": "0600000015", "email": "lumiere@catch-demo.ma", "openingHours": "En ligne 24/7",
     "description": "Marque de démonstration : soins et beauté naturels — Rabat. Données de test pré-lancement.",
     "returnPolicy": "Échange sous 10 jours (démo).", "deliveryMethods": ["courier", "third_party", "pickup"],
     "labels": ["brand_verified"], "qrCode": "DEMO-LUMIERE", "daysAgo": 12},
]


def slugify(s):
    s = unicodedata.normalize("NFKD", s)
    s = "".join(c for c in s if not unicodedata.combining(c))
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-") or "produit"


def round9(x):
    return max(9, int(round(x / 10.0)) * 10 + 9)


def genid(existing):
    alpha = "abcdefghijklmnopqrstuvwxyz0123456789"
    while True:
        v = "".join(rng.choice(alpha) for _ in range(20))
        if v not in existing:
            existing.add(v)
            return v


def iso_days_ago(days):
    dt = datetime(2026, 12, 26, 18, 27, 8, tzinfo=timezone.utc) - timedelta(days=days, seconds=rng.randint(0, 80000))
    return dt.isoformat().replace("+00:00", ".000Z")


# ---------- build specs from data/db.json counts ----------
base_db = json.loads((ROOT / "data/db.json").read_text())
cat_by_id = {c["id"]: c for c in base_db["categories"]}
existing_slugs = {p.get("slug") for p in base_db["products"]}
counts = {}
for p in base_db["products"]:
    counts[p["categoryId"]] = counts.get(p["categoryId"], 0) + 1

specs = []          # product specs
sub_image = {}      # catId -> photo id
pool_i = 0
for cat_id in CATS_ORDER:
    cat = cat_by_id[cat_id]
    is_sub = bool(cat.get("parentId"))
    if is_sub:
        sub_image[cat_id] = POOL[pool_i]
        pool_i += 1
    target = 6 if is_sub else 5
    need = max(0, target - counts.get(cat_id, 0))
    pool_names = [n for n in NAMES[cat_id] if slugify(n) not in existing_slugs]
    for i in range(need):
        name = pool_names[i % len(pool_names)]
        slug = slugify(name)
        n = 2
        while slug in existing_slugs:
            slug = f"{slugify(name)}-{n}"
            n += 1
        existing_slugs.add(slug)
        lo, hi = PRICE_RANGE[cat_id]
        price = round9(rng.randint(lo, hi))
        mkey = MERCH_BY_CAT[cat_id][i % len(MERCH_BY_CAT[cat_id])]
        rc = rng.choice([0, 0, 2, 3, 5, 8, 12, 20])
        avg = round(rng.uniform(3.8, 5.0), 1) if rc else 0
        top_id = cat.get("parentId") or cat_id
        specs.append({
            "catId": cat_id, "catSlug": cat["slug"], "topSlug": cat_by_id[top_id]["slug"],
            "merchantKey": mkey, "brand": MERCH_BRAND[mkey], "name": name, "slug": slug,
            "priceDh": price, "compareDh": round9(price * 1.25) if rng.random() < 0.3 else None,
            "photo": POOL[pool_i], "sales": int(rng.random() ** 1.5 * 140), "views": rng.randint(20, 900),
            "ratingCount": rc, "ratingSum": int(round(avg * rc)) if rc else 0,
            "daysAgo": rng.randint(0, 55), "featured": rng.random() < 0.18,
            "short": f"{name} — chez {MERCH_SHORT[mkey]}, livraison rapide (démo).",
        })
        pool_i += 1
assert pool_i <= len(POOL), f"pool exhausted: {pool_i}/{len(POOL)}"
print(f"specs: {len(specs)} new products, pool used {pool_i}/{len(POOL)}")


def apply_json(path: Path):
    db = json.loads(path.read_text())
    before = len(db["products"])
    # merchants: covers + mode verified + new merchants
    by_slug = {m.get("slug"): m for m in db["merchants"]}
    for slug, photo in COVERS.items():
        if slug in by_slug:
            by_slug[slug]["cover"] = U(photo)
    if "mode-tangier" in by_slug:
        by_slug["mode-tangier"]["verificationStatus"] = "verified"
    template_m = next(m for m in db["merchants"] if m.get("slug") == "argan-terroir")
    ids = {m["id"] for m in db["merchants"]}
    for nm in NEW_MERCHANTS:
        if nm["slug"] in by_slug:
            continue
        m = copy.deepcopy(template_m)
        m.update({k: nm[k] for k in ("name", "slug", "type", "category", "description", "city", "district", "address",
                                     "phone", "email", "openingHours", "returnPolicy", "deliveryMethods", "labels", "qrCode")})
        m["id"] = genid(ids)
        m["verificationStatus"] = "verified"
        m["status"] = "active"
        m["isDemo"] = True
        m["cover"] = U(COVERS[nm["slug"]])
        m["createdAt"] = iso_days_ago(nm["daysAgo"])
        db["merchants"].append(m)
        by_slug[nm["slug"]] = m
    merch_id = {key: by_slug[slug]["id"] for key, slug in MERCH_SLUG.items()}
    # category images
    for c in db["categories"]:
        if c["slug"] in TOP_PHOTO:
            c["image"] = U(TOP_PHOTO[c["slug"]])
        elif c["id"] in sub_image:
            c["image"] = U(sub_image[c["id"]])
    # products
    slugs = {p.get("slug") for p in db["products"]}
    pids = {p["id"] for p in db["products"]}
    template_p = copy.deepcopy(db["products"][0])
    for s in specs:
        if s["slug"] in slugs:
            continue
        p = copy.deepcopy(template_p)
        p.update({
            "id": genid(pids), "merchantId": merch_id[s["merchantKey"]], "name": s["name"],
            "categoryId": s["catId"], "brand": s["brand"], "priceCents": s["priceDh"] * 100,
            "images": [U(s["photo"])], "gallery": [{"url": U(s["photo"]), "alt": s["name"] + " — vue principale (démo)"}],
            "sku": "SKU-" + s["slug"][:8].upper().replace("-", "") + str(rng.randint(10, 99)),
            "status": "active", "isDemo": True, "views": s["views"], "salesCount": s["sales"],
            "ratingSum": s["ratingSum"], "ratingCount": s["ratingCount"], "createdAt": iso_days_ago(s["daysAgo"]),
            "featured": s["featured"], "slug": s["slug"], "shortDescription": s["short"],
            "keywords": [s["topSlug"], s["catSlug"], "catch", "maroc"], "tags": [s["catSlug"]], "attributes": {},
        })
        if s["compareDh"]:
            p["compareAtCents"] = s["compareDh"] * 100
        else:
            p.pop("compareAtCents", None)
        for v in p.get("variants", []):
            v["id"] = genid(pids)
            v["stock"] = rng.randint(3, 40)
        db["products"].append(p)
        slugs.add(s["slug"])
    path.write_text(json.dumps(db, ensure_ascii=False, indent=1) + "\n")
    print(f"{path.relative_to(ROOT)}: products {before} -> {len(db['products'])}, merchants {len(db['merchants'])}")


def ts_str(v):
    return json.dumps(v, ensure_ascii=False)


def apply_ts():
    p = ROOT / "src/lib/db.ts"
    t = p.read_text()
    orig = t

    def rep(old, new, label):
        nonlocal t
        assert t.count(old) == 1, f"anchor not unique/found: {label} ({t.count(old)})"
        t = t.replace(old, new, 1)

    # 1) new merchant literals (before the closing of merchants array)
    lits = []
    for nm in NEW_MERCHANTS:
        fields = [
            'id: uid()', 'ownerUserId: ""', f'name: {ts_str(nm["name"])}', 'slug: ""',
            f'type: {ts_str(nm["type"])}', f'category: {ts_str(nm["category"])}',
            f'description: {ts_str(nm["description"])}', f'city: {ts_str(nm["city"])}',
            f'district: {ts_str(nm["district"])}', f'address: {ts_str(nm["address"])}',
            f'phone: {ts_str(nm["phone"])}', f'email: {ts_str(nm["email"])}',
            f'openingHours: {ts_str(nm["openingHours"])}', f'returnPolicy: {ts_str(nm["returnPolicy"])}',
            f'deliveryMethods: {ts_str(nm["deliveryMethods"])}', 'verificationStatus: "verified"',
            f'labels: {ts_str(nm["labels"])}', 'status: "active"', f'qrCode: {ts_str(nm["qrCode"])}',
            'isDemo: true', f'createdAt: daysAgo({nm["daysAgo"]})', f'cover: U({ts_str(COVERS[nm["slug"]])})',
        ]
        lits.append("    { " + ", ".join(fields) + " },")
    rep('  ];\n  merchants.forEach((m, i) => {', "\n".join(lits) + '\n  ];\n  merchants.forEach((m, i) => {', "merchants append")

    # 2) mode verified
    rep('deliveryMethods: ["courier", "third_party", "pickup"], verificationStatus: "pending"',
        'deliveryMethods: ["courier", "third_party", "pickup"], verificationStatus: "verified"', "mode verified")

    # 3) covers on existing merchants
    for qr, days, slug in [("DEMO-MEDINA", 45, "medina-crafts-tanger"), ("DEMO-TECH", 40, "tech-tangier"),
                           ("DEMO-ARGAN", 30, "argan-terroir"), ("DEMO-MODE", 5, "mode-tangier")]:
        old = f'qrCode: "{qr}", isDemo: true, createdAt: daysAgo({days}) }}'
        new = f'qrCode: "{qr}", isDemo: true, createdAt: daysAgo({days}), cover: U({ts_str(COVERS[slug])}) }}'
        rep(old, new, f"cover {qr}")

    # 4) destructure new merchants
    rep("const [medina, tech, argan, mode] = merchants;",
        "const [medina, tech, argan, mode] = merchants;\n  const darCasa = merchants[4];\n  const lumiere = merchants[5];",
        "destructure")

    # 5) category images map (insert before P helper)
    cmap = {cat_by_id[cid]["id"]: TOP_PHOTO[cat_by_id[cid]["slug"]] for cid in [
        "cat-electronics", "cat-fashion", "cat-home", "cat-beauty", "cat-grocery", "cat-crafts"]}
    cmap.update(sub_image)
    entries = ", ".join(f'{ts_str(k)}: {ts_str(v)}' for k, v in cmap.items())
    rep("  const P = (merchantId: string",
        f"  const catImages: Record<string, string> = {{ {entries} }};\n"
        "  categories.forEach((c) => { const im = catImages[c.id]; if (im) c.image = U(im); });\n"
        "  const P = (merchantId: string", "catImages")

    # 6) generated products via P()
    lines = []
    for s in specs:
        opts = []
        if s["compareDh"]:
            opts.append(f'compareAtCents: {s["compareDh"] * 100}')
        if s["featured"]:
            opts.append("featured: true")
        opts.append(f'slug: {ts_str(s["slug"])}')
        opts.append(f'shortDescription: {ts_str(s["short"])}')
        opts.append(f'keywords: {ts_str([s["topSlug"], s["catSlug"], "catch", "maroc"])}')
        opts.append(f'salesCount: {s["sales"]}')
        opts.append(f'views: {s["views"]}')
        if s["ratingCount"]:
            opts.append(f'ratingSum: {s["ratingSum"]}')
            opts.append(f'ratingCount: {s["ratingCount"]}')
        opts.append(f'createdAt: daysAgo({s["daysAgo"]})')
        lines.append(
            f'    P({TS_VAR[s["merchantKey"]]}.id, {ts_str(s["name"])}, {ts_str(s["catId"])}, {ts_str(s["brand"])}, '
            f'{s["priceDh"]}, {ts_str(s["photo"])}, {{ {", ".join(opts)} }}),')
    rep('attributes: { volume: "50 ml" } }),\n  ];',
        'attributes: { volume: "50 ml" } }),\n' + "\n".join(lines) + "\n  ];", "products append")

    if t != orig:
        p.write_text(t)
    print("src/lib/db.ts updated")


apply_json(ROOT / "data/db.json")
staging = ROOT / "data-staging/db.json"
if staging.exists():
    apply_json(staging)
apply_ts()
print("done")
