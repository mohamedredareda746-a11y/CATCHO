"use client";
import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2, UploadCloud, X, ImagePlus, Search, Tags, Ruler, Palette } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { inputCls, COLOR_SWATCHES, CLOTHING_SIZES, SHOE_SIZES_EU, attributeTemplateFor, slugFromName } from "@/lib/logic";

export interface CategoryOption { id: string; label: string; slug?: string; parentId?: string }
interface VarRow { id?: string; name: string; sku: string; stock: string; priceDeltaDh: string; size: string; colorName: string; colorHex: string; image: string; costDh: string; active: boolean }
interface GalRow { url: string; alt: string; colorName: string }
const dh = (cents?: number | null) => (cents ? String(cents / 100) : "");
const label = "block text-xs font-bold text-stone-500 mb-1";

/**
 * Shared create/edit form v2: structured variants (size × color, own SKU/price/
 * stock/image/cost), gallery with per-image alt + color association, category
 * attribute templates, SEO fields, draft/active/inactive status. Every stock
 * change is journalled server-side (inventory movements).
 */
export default function ProductForm({ categories, initial }: { categories: CategoryOption[]; initial?: any }) {
  const { api, toast } = useApp();
  const router = useRouter();
  const editing = !!initial?.id;
  const [name, setName] = useState(initial?.name || "");
  const [brand, setBrand] = useState(initial?.brand || "");
  const [categoryId, setCategoryId] = useState(initial?.categoryId || categories[0]?.id || "");
  const [shortDescription, setShortDescription] = useState(initial?.shortDescription || "");
  const [description, setDescription] = useState(initial?.description || "");
  const [specs, setSpecs] = useState(initial?.specs || "");
  const [slug, setSlug] = useState(initial?.slug || "");
  const [priceDh, setPriceDh] = useState(initial ? String(initial.priceCents / 100) : "");
  const [compareAtDh, setCompareAtDh] = useState(dh(initial?.compareAtCents));
  const [costDh, setCostDh] = useState(dh(initial?.costCents));
  const [lowStockThreshold, setLowStockThreshold] = useState(initial?.lowStockThreshold != null ? String(initial.lowStockThreshold) : "5");
  const [status, setStatus] = useState<string>(["draft", "active", "inactive"].includes(initial?.status) ? initial.status : "active");
  const [keywords, setKeywords] = useState((initial?.keywords || []).join(", "));
  const [tags, setTags] = useState((initial?.tags || []).join(", "));
  const [seoTitle, setSeoTitle] = useState(initial?.seoTitle || "");
  const [metaDescription, setMetaDescription] = useState(initial?.metaDescription || "");
  const [attributes, setAttributes] = useState<Record<string, string>>(initial?.attributes || {});
  const [customAttrs, setCustomAttrs] = useState<{ key: string; value: string }[]>([]);
  const [gallery, setGallery] = useState<GalRow[]>(() => {
    if (initial?.gallery?.length) return initial.gallery.map((g: any) => ({ url: g.url, alt: g.alt || "", colorName: g.colorName || "" }));
    return (initial?.images || []).map((url: string) => ({ url, alt: "", colorName: "" }));
  });
  const [imageUrl, setImageUrl] = useState("");
  const [uploading, setUploading] = useState(false);
  const [variants, setVariants] = useState<VarRow[]>(initial?.variants?.length
    ? initial.variants.map((v: any) => ({ id: v.id, name: v.name, sku: v.sku || "", stock: String(v.stock ?? 0), priceDeltaDh: dh(v.priceDeltaCents), size: v.size || "", colorName: v.colorName || "", colorHex: v.colorHex || "", image: v.image || "", costDh: dh(v.costCents), active: v.active !== false }))
    : [{ id: undefined, name: "Standard", sku: "", stock: "0", priceDeltaDh: "", size: "", colorName: "", colorHex: "", image: "", costDh: "", active: true }]);
  const [pickedSizes, setPickedSizes] = useState<string[]>([]);
  const [stockReason, setStockReason] = useState("Modification du produit");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const catMeta = useMemo(() => categories.map((c) => ({ id: c.id, slug: c.slug || "", parentId: c.parentId })), [categories]);
  const template = useMemo(() => attributeTemplateFor(catMeta as any, categoryId), [catMeta, categoryId]);
  const variantColors = useMemo(() => [...new Set(variants.map((v) => v.colorName).filter(Boolean))], [variants]);
  const setVar = (i: number, patch: Partial<VarRow>) => setVariants(variants.map((v, j) => (j === i ? { ...v, ...patch } : v)));
  const composeName = (v: VarRow) => v.name.trim() || [v.colorName, v.size].filter(Boolean).join(" / ") || "Standard";

  const upload = async (file: File, target: "gallery" | number) => {
    setUploading(true); setError("");
    try {
      const fd = new FormData(); fd.append("file", file);
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || "Envoi impossible.");
      if (target === "gallery") setGallery((prev) => [...prev, { url: d.url, alt: "", colorName: "" }].slice(0, 12));
      else setVar(target, { image: d.url });
    } catch (e: any) { setError(e.message); }
    setUploading(false);
  };

  const addSizeRows = () => {
    if (!pickedSizes.length) return;
    const base = variants[0] || ({} as VarRow);
    const rows: VarRow[] = pickedSizes
      .filter((s) => !variants.some((v) => v.size === s && v.colorName === (base.colorName || "")))
      .map((s) => ({ id: undefined, name: "", sku: "", stock: base.stock || "0", priceDeltaDh: base.priceDeltaDh || "", size: s, colorName: base.colorName || "", colorHex: base.colorHex || "", image: base.image || "", costDh: base.costDh || "", active: true }));
    if (rows.length) setVariants((prev) => [...prev.filter((v) => !(prev.length === 1 && v.name === "Standard" && !v.size && !v.colorName)), ...rows].slice(0, 50));
    setPickedSizes([]);
  };
  const addColorRow = (c: { name: string; hex: string }) => {
    const base = variants[0] || ({} as VarRow);
    setVariants((prev) => [...prev, { id: undefined, name: "", sku: "", stock: "0", priceDeltaDh: base.priceDeltaDh || "", size: base.size || "", colorName: c.name, colorHex: c.hex, image: "", costDh: base.costDh || "", active: true }].slice(0, 50));
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setError("");
    try {
      const attrs: Record<string, string> = { ...attributes };
      for (const ca of customAttrs) if (ca.key.trim() && ca.value.trim()) attrs[ca.key.trim().slice(0, 30)] = ca.value.trim().slice(0, 200);
      await api("merchant:productUpsert", {
        product: {
          id: initial?.id, name, brand, categoryId, description, specs, shortDescription: shortDescription.trim() || undefined,
          slug: slug.trim() || undefined, keywords: keywords || undefined, tags: tags || undefined,
          seoTitle: seoTitle.trim() || undefined, metaDescription: metaDescription.trim() || undefined,
          attributes: attrs,
          priceDh: parseFloat(priceDh), compareAtDh: compareAtDh ? parseFloat(compareAtDh) : undefined,
          costCents: costDh ? Math.round(parseFloat(costDh) * 100) : undefined,
          lowStockThreshold: lowStockThreshold === "" ? undefined : parseInt(lowStockThreshold),
          status: ["draft", "active", "inactive"].includes(initial?.status) || !editing ? status : undefined,
          images: gallery.map((g) => g.url),
          gallery: gallery.map((g) => ({ url: g.url, alt: g.alt.trim() || undefined, colorName: g.colorName.trim() || undefined })),
          stockReason: editing ? stockReason : undefined,
          variants: variants.map((v) => ({
            id: v.id, name: composeName(v), sku: v.sku.trim(), stock: parseInt(v.stock || "0"),
            priceDeltaDh: parseFloat(v.priceDeltaDh || "0") || 0,
            size: v.size.trim() || undefined, colorName: v.colorName.trim() || undefined,
            colorHex: v.colorHex || undefined, image: v.image || undefined,
            costCents: v.costDh ? Math.round(parseFloat(v.costDh) * 100) : undefined,
            active: v.active ? undefined : false,
          })),
        },
      });
      toast(editing ? "Produit mis à jour." : "Produit créé.", "ok");
      router.push("/merchant/products"); router.refresh();
    } catch (err: any) { setError(err.message); setBusy(false); }
  };

  const section = "rounded-2xl border border-line bg-cream/40 p-4";
  return (
    <form onSubmit={submit} className="space-y-5 rounded-3xl bg-white border border-line shadow-card p-4 sm:p-6">
      {error && <p className="rounded-2xl bg-red-50 border border-red-200 text-red-700 font-bold text-sm px-4 py-3" role="alert">{error}</p>}

      <fieldset className={section}>
        <legend className="font-display font-black text-base px-1">1. Informations</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2"><label className={label} htmlFor="pf-name">Nom du produit *</label><input id="pf-name" required value={name} onChange={(e) => setName(e.target.value)} className={inputCls} placeholder="Ex. Sneakers running en cuir" /></div>
          <div><label className={label} htmlFor="pf-brand">Marque</label><input id="pf-brand" value={brand} onChange={(e) => setBrand(e.target.value)} className={inputCls} /></div>
          <div><label className={label} htmlFor="pf-cat">Catégorie *</label>
            <select id="pf-cat" required value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className={inputCls}>{categories.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select></div>
          <div className="sm:col-span-2">
            <label className={label} htmlFor="pf-slug">Adresse du produit (slug)</label>
            <div className="flex items-center gap-2"><span className="text-xs text-stone-400 font-mono shrink-0" dir="ltr">/product/</span>
              <input id="pf-slug" value={slug} onChange={(e) => setSlug(e.target.value)} className={inputCls + " font-mono"} placeholder={slugFromName(name)} dir="ltr" /></div>
            <p className="mt-1 text-[11px] text-stone-400">Vide = généré automatiquement depuis le nom : <span className="font-mono" dir="ltr">{slugFromName(name)}</span></p>
          </div>
          <div className="sm:col-span-2"><label className={label} htmlFor="pf-short">Description courte (résumé visible en tête de fiche)</label><textarea id="pf-short" rows={2} maxLength={300} value={shortDescription} onChange={(e) => setShortDescription(e.target.value)} className={inputCls} placeholder="Une à deux phrases : ce qui rend ce produit attractif, en toute honnêteté." /></div>
          <div className="sm:col-span-2"><label className={label} htmlFor="pf-desc">Description complète</label><textarea id="pf-desc" rows={4} value={description} onChange={(e) => setDescription(e.target.value)} className={inputCls} /></div>
          <div className="sm:col-span-2"><label className={label} htmlFor="pf-specs">Caractéristiques (texte libre)</label><textarea id="pf-specs" rows={2} value={specs} onChange={(e) => setSpecs(e.target.value)} className={inputCls} /></div>
        </div>
      </fieldset>

      <fieldset className={section}>
        <legend className="font-display font-black text-base px-1">2. Prix, statut et stock</legend>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div><label className={label} htmlFor="pf-price">Prix de vente (MAD) *</label><input id="pf-price" required inputMode="decimal" value={priceDh} onChange={(e) => setPriceDh(e.target.value)} className={inputCls} placeholder="349" /></div>
          <div><label className={label} htmlFor="pf-compare">Prix barré (optionnel)</label><input id="pf-compare" inputMode="decimal" value={compareAtDh} onChange={(e) => setCompareAtDh(e.target.value)} className={inputCls} placeholder="499" /></div>
          <div><label className={label} htmlFor="pf-cost">Coût d&rsquo;achat (MAD, optionnel, privé)</label><input id="pf-cost" inputMode="decimal" value={costDh} onChange={(e) => setCostDh(e.target.value)} className={inputCls} placeholder="—" /></div>
          <div><label className={label} htmlFor="pf-low">Seuil stock faible</label><input id="pf-low" inputMode="numeric" value={lowStockThreshold} onChange={(e) => setLowStockThreshold(e.target.value.replace(/[^0-9]/g, ""))} className={inputCls} /></div>
          <div>
            <label className={label} htmlFor="pf-status">Statut</label>
            {["draft", "active", "inactive"].includes(initial?.status) || !editing ? (
              <select id="pf-status" value={status} onChange={(e) => setStatus(e.target.value)} className={inputCls}>
                <option value="draft">Brouillon</option><option value="active">Actif</option><option value="inactive">Inactif</option>
              </select>
            ) : <p className="text-xs text-stone-500 bg-sand rounded-xl px-3 py-2.5">Statut « {initial?.status} » géré par la modération Catch.</p>}
            <p className="mt-1 text-[11px] text-stone-400">« Rupture » s&rsquo;affiche automatiquement quand toutes les variantes sont à 0.</p>
          </div>
        </div>
      </fieldset>

      <fieldset className={section}>
        <legend className="font-display font-black text-base px-1">3. Images et galerie (12 max)</legend>
        <p className="text-xs text-stone-400 mb-2">La 1<sup>ère</sup> image est la principale. Associez une couleur à une image : elle s&rsquo;affichera automatiquement quand le client la sélectionnera. Texte alternatif = description pour les moteurs de recherche et l&rsquo;accessibilité.</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {gallery.map((g, i) => (
            <figure key={g.url + i} className="flex gap-2 rounded-2xl border border-line bg-white p-2 items-start">
              <span className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-line bg-cream">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={g.url} alt={g.alt || ("Image " + (i + 1))} className="h-full w-full object-cover" />
                {i === 0 && <span className="absolute bottom-0.5 start-0.5 rounded-full bg-pine px-1.5 py-0.5 text-[8px] font-bold text-white">PRINCIPALE</span>}
              </span>
              <span className="flex-1 grid gap-1.5 min-w-0">
                <input value={g.alt} onChange={(e) => setGallery(gallery.map((x, j) => j === i ? { ...x, alt: e.target.value } : x))} className={inputCls + " py-1.5 text-xs"} placeholder="Texte alternatif (alt)" aria-label={"Texte alternatif image " + (i + 1)} />
                <input value={g.colorName} onChange={(e) => setGallery(gallery.map((x, j) => j === i ? { ...x, colorName: e.target.value } : x))} list="pf-colors" className={inputCls + " py-1.5 text-xs"} placeholder="Couleur associée (optionnel)" aria-label={"Couleur image " + (i + 1)} />
              </span>
              <button type="button" aria-label="Retirer l'image" onClick={() => setGallery(gallery.filter((_, j) => j !== i))} className="rounded-full bg-black/60 p-1 text-white shrink-0"><X size={12} /></button>
            </figure>
          ))}
        </div>
        <datalist id="pf-colors">{variantColors.map((c) => <option key={c} value={c} />)}{COLOR_SWATCHES.map((c) => <option key={c.name} value={c.name} />)}</datalist>
        <div className="mt-2 flex flex-wrap gap-2">
          <input value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} placeholder="URL d'image (https://…)" className={inputCls + " max-w-sm flex-1"} aria-label="URL d'image" />
          <button type="button" disabled={!imageUrl.trim() || gallery.length >= 12} onClick={() => { setGallery([...gallery, { url: imageUrl.trim(), alt: "", colorName: "" }]); setImageUrl(""); }} className="btn-ghost btn-sm"><ImagePlus size={15} /> Ajouter l&rsquo;URL</button>
          <label className="btn-primary btn-sm cursor-pointer">
            <UploadCloud size={16} aria-hidden /> {uploading ? "Envoi…" : "Téléverser"}
            <input type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif" className="sr-only" disabled={uploading} onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f, "gallery"); e.target.value = ""; }} />
          </label>
        </div>
        <p className="mt-1 text-xs text-stone-400">PNG/JPG/WebP/GIF/AVIF, 5 Mo max, hébergées par Catch (ou votre Supabase Storage en production).</p>
      </fieldset>

      <fieldset className={section}>
        <legend className="font-display font-black text-base px-1">4. Variantes, SKU et stock *</legend>
        <p className="mb-2 text-xs text-stone-400">Chaque variante a son propre SKU, prix, stock et image. SKU vide = généré. Toute variation de stock est enregistrée au journal d&rsquo;inventaire avec acteur, date et motif.</p>
        <div className="space-y-2">
          {variants.map((v, i) => (
            <div key={i} className="rounded-2xl border border-line bg-white p-3">
              <div className="flex flex-wrap items-end gap-2">
                <div className="min-w-[120px] flex-1"><span className={label}>Nom (auto si vide)</span><input value={v.name} onChange={(e) => setVar(i, { name: e.target.value })} className={inputCls} placeholder="Rouge / M, Standard…" aria-label={"Nom variante " + (i + 1)} /></div>
                <div className="w-32"><span className={label}>Taille</span><input value={v.size} onChange={(e) => setVar(i, { size: e.target.value })} list="pf-sizes" className={inputCls} placeholder="M, 42…" aria-label={"Taille variante " + (i + 1)} /></div>
                <div className="w-36"><span className={label}>Couleur</span>
                  <div className="flex items-center gap-1.5">
                    <span className="h-8 w-8 shrink-0 rounded-full border border-stone-300 shadow-inner" style={{ backgroundColor: v.colorHex || "#fff" }} aria-hidden />
                    <input value={v.colorName} onChange={(e) => setVar(i, { colorName: e.target.value, colorHex: e.target.value ? (v.colorHex || COLOR_SWATCHES.find((c) => c.name === e.target.value)?.hex || "") : "" })} list="pf-colors" className={inputCls} placeholder="Rouge" aria-label={"Couleur variante " + (i + 1)} />
                  </div>
                </div>
                <div className="min-w-[130px] flex-1"><span className={label}>SKU</span><input value={v.sku} onChange={(e) => setVar(i, { sku: e.target.value })} className={inputCls + " font-mono"} placeholder="SKU-XXXXXX (auto)" aria-label={"SKU variante " + (i + 1)} /></div>
                <div className="w-24"><span className={label}>Stock</span><input inputMode="numeric" value={v.stock} onChange={(e) => setVar(i, { stock: e.target.value.replace(/[^0-9]/g, "") })} className={inputCls} aria-label={"Stock variante " + (i + 1)} /></div>
                <button type="button" aria-label="Retirer la variante" disabled={variants.length === 1} onClick={() => setVariants(variants.filter((_, j) => j !== i))} className="rounded-full border border-red-200 bg-white p-2 text-red-600 disabled:opacity-30"><Trash2 size={16} /></button>
              </div>
              <div className="mt-2 flex flex-wrap items-end gap-2">
                <div className="w-36"><span className={label}>Écart prix (MAD)</span><input inputMode="decimal" value={v.priceDeltaDh} onChange={(e) => setVar(i, { priceDeltaDh: e.target.value })} className={inputCls} placeholder="0" aria-label={"Écart prix variante " + (i + 1)} /></div>
                <div className="w-36"><span className={label}>Coût (MAD, opt.)</span><input inputMode="decimal" value={v.costDh} onChange={(e) => setVar(i, { costDh: e.target.value })} className={inputCls} placeholder="—" aria-label={"Coût variante " + (i + 1)} /></div>
                <div className="min-w-[160px] flex-1"><span className={label}>Image de la variante</span>
                  <span className="flex gap-1.5">
                    <select value={v.image} onChange={(e) => setVar(i, { image: e.target.value })} className={inputCls} aria-label={"Image variante " + (i + 1)}>
                      <option value="">Galerie principale</option>
                      {gallery.map((g, gi) => <option key={gi} value={g.url}>Image {gi + 1}{g.colorName ? " · " + g.colorName : ""}</option>)}
                    </select>
                    <label className="btn-ghost btn-sm cursor-pointer shrink-0" title="Téléverser une image pour cette variante">
                      <UploadCloud size={15} aria-hidden />
                      <input type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif" className="sr-only" disabled={uploading} onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f, i); e.target.value = ""; }} />
                    </label>
                  </span>
                </div>
                <label className="flex items-center gap-1.5 text-xs font-bold text-stone-600 pb-2.5"><input type="checkbox" checked={v.active} onChange={(e) => setVar(i, { active: e.target.checked })} className="h-4 w-4 accent-pine" /> Active</label>
              </div>
            </div>
          ))}
        </div>
        <datalist id="pf-sizes">{[...CLOTHING_SIZES, ...SHOE_SIZES_EU].map((s) => <option key={s} value={s} />)}</datalist>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setVariants([...variants, { id: undefined, name: "", sku: "", stock: "0", priceDeltaDh: "", size: "", colorName: "", colorHex: "", image: "", costDh: "", active: true }])} className="btn-ghost btn-sm"><Plus size={15} /> Ajouter une variante</button>
        </div>
        <div className="mt-3 rounded-2xl border border-dashed border-line bg-white/60 p-3">
          <p className="text-xs font-bold text-stone-600 flex items-center gap-1.5"><Ruler size={13} className="text-pine" /> Générer les tailles (mêmes couleur/prix/stock que la 1<sup>ère</sup> variante)</p>
          <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Tailles rapides">
            {[...CLOTHING_SIZES, ...SHOE_SIZES_EU].map((s) => (
              <button key={s} type="button" aria-pressed={pickedSizes.includes(s)} onClick={() => setPickedSizes(pickedSizes.includes(s) ? pickedSizes.filter((x) => x !== s) : [...pickedSizes, s])}
                className={"min-w-9 px-2 py-1 rounded-lg border text-xs font-bold transition active:scale-95 " + (pickedSizes.includes(s) ? "bg-pine text-white border-pine" : "bg-white border-line hover:border-pine/50")}>{s}</button>
            ))}
          </div>
          <button type="button" disabled={!pickedSizes.length} onClick={addSizeRows} className="btn-dark btn-sm mt-2 disabled:opacity-40">Ajouter {pickedSizes.length || ""} taille(s)</button>
          <p className="text-xs font-bold text-stone-600 flex items-center gap-1.5 mt-3"><Palette size={13} className="text-pine" /> Ajouter une couleur (nouvelle variante)</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {COLOR_SWATCHES.map((c) => (
              <button key={c.name} type="button" title={c.name} aria-label={"Ajouter la couleur " + c.name} onClick={() => addColorRow(c)} className="h-8 w-8 rounded-full border border-stone-300 shadow-inner hover:scale-110 active:scale-95 transition" style={{ backgroundColor: c.hex }} />
            ))}
          </div>
        </div>
      </fieldset>

      <fieldset className={section}>
        <legend className="font-display font-black text-base px-1">5. Attributs{template.length ? " (recommandés pour cette catégorie)" : ""}</legend>
        {template.length > 0 ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {template.map((t) => (
              <div key={t.key}><label className={label} htmlFor={"pf-attr-" + t.key}>{t.label}</label>
                <input id={"pf-attr-" + t.key} value={attributes[t.key] || ""} onChange={(e) => setAttributes({ ...attributes, [t.key]: e.target.value })} className={inputCls} /></div>
            ))}
          </div>
        ) : <p className="text-xs text-stone-400">Aucun modèle d&rsquo;attributs pour cette catégorie — ajoutez les vôtres ci-dessous.</p>}
        <div className="mt-3 space-y-2">
          {customAttrs.map((ca, i) => (
            <div key={i} className="flex gap-2 items-end">
              <input value={ca.key} onChange={(e) => setCustomAttrs(customAttrs.map((x, j) => j === i ? { ...x, key: e.target.value } : x))} className={inputCls + " max-w-48"} placeholder="Clé (ex. garantie)" aria-label="Clé d'attribut" />
              <input value={ca.value} onChange={(e) => setCustomAttrs(customAttrs.map((x, j) => j === i ? { ...x, value: e.target.value } : x))} className={inputCls + " flex-1"} placeholder="Valeur" aria-label="Valeur d'attribut" />
              <button type="button" aria-label="Retirer l'attribut" onClick={() => setCustomAttrs(customAttrs.filter((_, j) => j !== i))} className="p-2 text-red-600"><Trash2 size={16} /></button>
            </div>
          ))}
          {Object.keys(attributes).length + customAttrs.length < 20 && (
            <button type="button" onClick={() => setCustomAttrs([...customAttrs, { key: "", value: "" }])} className="btn-ghost btn-sm"><Plus size={14} /> Attribut libre</button>
          )}
        </div>
        {Object.keys(attributes).filter((k) => !template.some((t) => t.key === k)).map((k) => (
          <p key={k} className="text-[11px] text-stone-400 mt-1">{k} : {attributes[k]}</p>
        ))}
      </fieldset>

      <fieldset className={section}>
        <legend className="font-display font-black text-base px-1 flex items-center gap-1.5"><Search size={15} className="text-pine" /> 6. Référencement (SEO)</legend>
        <p className="text-xs text-stone-400 mb-3">Ces champs aident les clients (et Google) à trouver votre produit. Restez factuel : pas de mots-clés en répétition, pas de promesses non vérifiables.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <div><label className={label} htmlFor="pf-kw">Mots-clés de recherche (séparés par des virgules)</label>
            <input id="pf-kw" value={keywords} onChange={(e) => setKeywords(e.target.value)} className={inputCls} placeholder="casque, bluetooth, réduction de bruit…" /></div>
          <div><label className={label} htmlFor="pf-tags">Étiquettes</label>
            <input id="pf-tags" value={tags} onChange={(e) => setTags(e.target.value)} className={inputCls} placeholder="nouveauté, cadeau…" /></div>
          <div><label className={label} htmlFor="pf-seo">Titre SEO ({seoTitle.length}/120)</label>
            <input id="pf-seo" maxLength={120} value={seoTitle} onChange={(e) => setSeoTitle(e.target.value)} className={inputCls} placeholder={name || "Titre affiché dans les résultats Google"} />
            <p className="text-[11px] text-stone-400 mt-1">Vide = nom du produit + prix.</p></div>
          <div><label className={label} htmlFor="pf-meta">Meta description ({metaDescription.length}/160 conseillés)</label>
            <textarea id="pf-meta" rows={2} maxLength={320} value={metaDescription} onChange={(e) => setMetaDescription(e.target.value)} className={inputCls} placeholder="Résumé court affiché par Google…" /></div>
        </div>
        <p className="mt-2 text-[11px] text-stone-400 flex items-center gap-1"><Tags size={11} /> La recherche interne couvre : nom, marque, SKU, mots-clés, étiquettes, description et attributs.</p>
      </fieldset>

      {editing && (
        <div><label className={label} htmlFor="pf-reason">Motif des écarts de stock (journal)</label>
          <input id="pf-reason" value={stockReason} onChange={(e) => setStockReason(e.target.value)} className={inputCls} placeholder="Réassort fournisseur, correction d'inventaire…" /></div>
      )}

      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={busy} className="btn-primary px-6 py-3 disabled:opacity-40">{busy ? "Enregistrement…" : editing ? "Enregistrer les modifications" : "Créer le produit"}</button>
        <button type="button" onClick={() => router.push("/merchant/products")} className="btn-ghost px-6 py-3">Annuler</button>
      </div>
    </form>
  );
}
