"use client";
import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { UploadCloud } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { inputCls } from "@/lib/logic";
import type { Merchant } from "@/lib/types";

const METHODS = [
  { id: "pickup", label: "Retrait boutique" },
  { id: "merchant_delivery", label: "Livraison par la boutique" },
  { id: "courier", label: "Livreur indépendant (assignation manuelle)" },
  { id: "third_party", label: "Prestataire tiers" },
] as const;

/** Store profile editor (server-enforced via store.edit permission). */
export default function StoreForm({ merchant }: { merchant: Merchant }) {
  const { api } = useApp();
  const router = useRouter();
  const [f, setF] = useState({
    name: merchant.name.replace(/^Demo\s—\s/, ""), category: merchant.category, description: merchant.description,
    phone: merchant.phone, city: merchant.city, district: merchant.district, address: merchant.address,
    openingHours: merchant.openingHours, returnPolicy: merchant.returnPolicy,
    logo: merchant.logo || "", cover: merchant.cover || "",
    handle: merchant.handle || "",
  });
  const [handleState, setHandleState] = useState<{ checking: boolean; available: boolean; reason: string }>({ checking: false, available: true, reason: "" });
  const [methods, setMethods] = useState<string[]>(merchant.deliveryMethods);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  const checkHandle = async (value: string) => {
    const handle = value.toLowerCase().trim();
    if (!handle || handle === (merchant.handle || "")) { setHandleState({ checking: false, available: true, reason: "" }); return; }
    setHandleState((prev) => ({ ...prev, checking: true }));
    try {
      const d = await api("store:handleAvailable", { handle, merchantId: merchant.id }, "GET");
      setHandleState({ checking: false, available: !!d.available, reason: d.reason || "" });
    } catch { setHandleState({ checking: false, available: true, reason: "" }); }
  };

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  const upload = async (which: "logo" | "cover", file: File) => {
    setMsg("Envoi de l'image…");
    try {
      const fd = new FormData(); fd.append("file", file);
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || "Envoi impossible.");
      setF((prev) => ({ ...prev, [which]: d.url })); setMsg("Image téléversée.");
    } catch (e: any) { setMsg(e.message); }
  };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!handleState.available) { setMsg("Choisissez un identifiant disponible avant d'enregistrer."); return; }
    setBusy(true); setMsg("");
    try {
      await api("merchant:updateStore", { ...f, deliveryMethods: methods });
      setMsg("Profil boutique mis à jour."); router.refresh();
    } catch (err: any) { setMsg(err.message); }
    setBusy(false);
  };

  const label = "block text-xs font-bold text-stone-500 mb-1";
  const imageField = (which: "logo" | "cover", labelText: string) => (
    <div>
      <span className={label}>{labelText}</span>
      <div className="flex gap-2">
        <input value={f[which]} onChange={set(which)} className={inputCls + " flex-1"} placeholder="URL ou téléversez →" aria-label={labelText} />
        <label className="flex cursor-pointer items-center gap-1 rounded-full border border-pine px-3 text-sm font-bold text-pine">
          <UploadCloud size={16} aria-hidden />
          <input type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif" className="sr-only" onChange={(e) => { const file = e.target.files?.[0]; if (file) void upload(which, file); e.target.value = ""; }} />
        </label>
      </div>
      {f[which] && <div className="mt-1.5 h-14 w-28 overflow-hidden rounded-xl border border-line bg-cream">{/* eslint-disable-next-line @next/next/no-img-element */}<img src={f[which]} alt="" className="h-full w-full object-cover" /></div>}
    </div>
  );

  return (
    <form onSubmit={submit} className="space-y-4 rounded-3xl bg-white border border-line shadow-card p-4 sm:p-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <div><label className={label} htmlFor="sf-name">Nom de la boutique</label><input id="sf-name" value={f.name} onChange={set("name")} className={inputCls} /></div>
        <div><label className={label} htmlFor="sf-cat">Catégorie principale</label><input id="sf-cat" value={f.category} onChange={set("category")} className={inputCls} /></div>
        <div className="sm:col-span-2"><label className={label} htmlFor="sf-desc">Description publique</label><textarea id="sf-desc" rows={3} value={f.description} onChange={set("description")} className={inputCls} /></div>
        <div className="sm:col-span-2">
          <label className={label} htmlFor="sf-handle">Identifiant public (@)</label>
          <div className="flex items-center gap-1">
            <span className="text-xs font-bold text-stone-400" dir="ltr">catch.ma/</span>
            <input id="sf-handle" value={f.handle} dir="ltr" onChange={(e) => { setF({ ...f, handle: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-") }); void checkHandle(e.target.value); }}
              onBlur={(e) => void checkHandle(e.target.value)} className={inputCls + " flex-1"} placeholder="ma-boutique" aria-describedby="sf-handle-help" />
          </div>
          <p id="sf-handle-help" className={"mt-1 text-[11.5px] font-semibold " + (handleState.checking ? "text-stone-500" : handleState.available ? "text-pine" : "text-red-600")}>
            {handleState.checking ? "Vérification…"
              : !handleState.available ? (handleState.reason === "reserved" ? "Mot réservé par Catch." : handleState.reason === "format" ? "3 à 30 caractères : minuscules, chiffres et tirets." : "Déjà pris.")
              : <>Adresse publique : <span dir="ltr" className="font-black">{f.city ? f.city.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-") : "tanger"}/shops/{f.handle || "…"}</span></>}
          </p>
        </div>
        <div><label className={label} htmlFor="sf-phone">Téléphone boutique</label><input id="sf-phone" dir="ltr" value={f.phone} onChange={set("phone")} className={inputCls} /></div>
        <div><label className={label} htmlFor="sf-hours">Horaires d&rsquo;ouverture</label><input id="sf-hours" value={f.openingHours} onChange={set("openingHours")} className={inputCls} /></div>
        <div><label className={label} htmlFor="sf-city">Ville</label><input id="sf-city" value={f.city} onChange={set("city")} className={inputCls} placeholder="Tanger, Tétouan…" /></div>
        <div><label className={label} htmlFor="sf-district">Quartier</label><input id="sf-district" value={f.district} onChange={set("district")} className={inputCls} /></div>
        <div className="sm:col-span-2"><label className={label} htmlFor="sf-addr">Adresse</label><input id="sf-addr" value={f.address} onChange={set("address")} className={inputCls} /></div>
        <div className="sm:col-span-2"><label className={label} htmlFor="sf-return">Politique de retour</label><textarea id="sf-return" rows={2} value={f.returnPolicy} onChange={set("returnPolicy")} className={inputCls} /></div>
        {imageField("logo", "Logo (URL ou téléversement)")}
        {imageField("cover", "Image de couverture (URL ou téléversement)")}
      </div>
      <fieldset>
        <legend className={label}>Modes de remise proposés</legend>
        <div className="flex flex-wrap gap-2">
          {METHODS.map((m) => (
            <label key={m.id} className={"flex items-center gap-2 rounded-full border px-3.5 py-2 text-sm font-semibold cursor-pointer min-h-[44px] " + (methods.includes(m.id) ? "border-pine bg-pine/5 text-pine" : "border-line text-stone-500")}>
              <input type="checkbox" checked={methods.includes(m.id)} onChange={(e) => setMethods(e.target.checked ? [...methods, m.id] : methods.filter((x) => x !== m.id))} className="h-4 w-4 accent-[#14532d]" />
              {m.label}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy || methods.length === 0} className="rounded-full bg-pine px-6 py-3 font-bold text-white shadow-card disabled:opacity-40">{busy ? "Enregistrement…" : "Enregistrer le profil"}</button>
        {msg && <p className="text-sm font-bold text-pine">{msg}</p>}
      </div>
      <p className="text-xs text-stone-400">Le nom, les badges de vérification et les étiquettes (vérifié, top vendeur…) sont attribués par l&rsquo;administration Catch après revue — ils ne sont pas modifiables ici.</p>
    </form>
  );
}
