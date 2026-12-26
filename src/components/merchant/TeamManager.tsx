"use client";
import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { UserMinus, UserPlus, Crown } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { inputCls, MERCHANT_PERMISSIONS } from "@/lib/logic";

export interface Member { id: string; name: string; email: string; merchantRole: string; merchantPermissions: string[]; isOwner: boolean; }
const PERM_LABEL: Record<string, string> = {
  "products.manage": "Produits (créer / modifier)",
  "inventory.manage": "Inventaire (ajustements de stock)",
  "orders.manage": "Commandes (statuts, livraison)",
  "store.edit": "Profil boutique & QR",
  "communications.manage": "Messages & questions clients",
  "analytics.view": "Analytique des ventes",
  "team.manage": "Équipe (rôles & permissions)",
};

/** Owner/manager administration of merchant-team access. Server enforces team.manage on every mutation. */
export default function TeamManager({ members, canManage }: { members: Member[]; canManage: boolean }) {
  const { api } = useApp();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"manager" | "staff">("staff");
  const [perms, setPerms] = useState<string[]>(["orders.manage"]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  const toggle = (p: string) => setPerms((prev) => (prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p]));
  const add = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setError(""); setDone("");
    try {
      await api("merchant:memberUpsert", { email: email.trim(), merchantRole: role, permissions: role === "staff" ? perms : perms.filter((p) => p !== "team.manage") });
      setDone("Membre ajouté à l'équipe boutique."); setEmail(""); router.refresh();
    } catch (err: any) { setError(err.message); }
    setBusy(false);
  };
  const remove = async (m: Member) => {
    if (!window.confirm("Retirer " + m.name + " (" + m.email + ") de l'équipe ? Son accès boutique sera immédiatement révoqué.")) return;
    setBusy(true); setError("");
    try { await api("merchant:memberRemove", { userId: m.id }); router.refresh(); }
    catch (err: any) { setError(err.message); }
    setBusy(false);
  };

  return (
    <div className="space-y-5">
      <div className="rounded-3xl bg-white border border-line shadow-card divide-y divide-line">
        {members.map((m) => (
          <div key={m.id} className="flex flex-wrap items-center gap-3 p-4">
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1.5 font-bold">{m.name} {m.isOwner && <Crown size={15} className="text-gold" aria-label="Propriétaire" />}
                <span className={"rounded-full px-2 py-0.5 text-[11px] font-bold " + (m.isOwner ? "bg-gold/30 text-yellow-800" : m.merchantRole === "manager" ? "bg-pine/10 text-pine" : "bg-stone-100 text-stone-600")}>{m.isOwner ? "Propriétaire — tous les droits" : m.merchantRole === "manager" ? "Manager" : "Équipe"}</span></p>
              <p className="text-sm text-stone-500">{m.email}</p>
              {!m.isOwner && <p className="text-xs text-stone-400">{m.merchantPermissions.length ? m.merchantPermissions.map((p) => PERM_LABEL[p] || p).join(" · ") : m.merchantRole === "manager" ? "Droits manager par défaut (produits, inventaire, commandes, messages, analytique)" : "Aucun droit supplémentaire"}</p>}
            </div>
            {canManage && !m.isOwner && (
              <button disabled={busy} onClick={() => void remove(m)} className="flex items-center gap-1 rounded-full border border-red-300 px-3 py-2 text-xs font-bold text-red-700 disabled:opacity-40"><UserMinus size={14} aria-hidden /> Retirer</button>
            )}
          </div>
        ))}
        {members.length === 0 && <p className="p-4 text-sm text-stone-400">Aucun membre.</p>}
      </div>

      {canManage ? (
        <form onSubmit={add} className="rounded-3xl bg-white border border-line shadow-card p-4 sm:p-5 space-y-3">
          <h3 className="flex items-center gap-2 font-bold"><UserPlus size={18} className="text-pine" aria-hidden /> Ajouter un membre (compte Catch existant)</h3>
          {error && <p className="font-bold text-sm text-red-600">{error}</p>}
          {done && <p className="font-bold text-sm text-pine">{done}</p>}
          <div className="grid gap-3 sm:grid-cols-2">
            <div><label className="block text-xs font-bold text-stone-500 mb-1" htmlFor="tm-email">E-mail du compte Catch</label>
              <input id="tm-email" type="email" required dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} placeholder="collaborateur@exemple.ma" /></div>
            <div><label className="block text-xs font-bold text-stone-500 mb-1" htmlFor="tm-role">Rôle</label>
              <select id="tm-role" value={role} onChange={(e) => setRole(e.target.value as "manager" | "staff")} className={inputCls}>
                <option value="manager">Manager — produits, inventaire, commandes, messages, analytique</option>
                <option value="staff">Équipe — droits à la carte ci-dessous</option>
              </select></div>
          </div>
          <fieldset>
            <legend className="text-xs font-bold text-stone-500 mb-1">Permissions {role === "manager" ? "(supplémentaires au rôle manager)" : ""}</legend>
            <div className="grid gap-1.5 sm:grid-cols-2">
              {MERCHANT_PERMISSIONS.map((p) => (
                <label key={p} className="flex items-center gap-2 rounded-xl border border-line px-3 py-2 text-sm">
                  <input type="checkbox" checked={perms.includes(p)} onChange={() => toggle(p)} className="h-4 w-4 accent-[#14532d]" />
                  <span><b>{PERM_LABEL[p] || p}</b> <span className="font-mono text-[11px] text-stone-400">{p}</span></span>
                </label>
              ))}
            </div>
          </fieldset>
          <button disabled={busy} className="rounded-full bg-pine px-5 py-2.5 text-sm font-bold text-white disabled:opacity-40">{busy ? "…" : "Ajouter à l'équipe"}</button>
          <p className="text-xs text-stone-400">Le serveur contrôle chaque action : un membre sans « inventory.manage » ne peut pas modifier les stocks, sans « orders.manage » ne peut pas changer un statut de commande, etc. — même en contournant l&rsquo;interface.</p>
        </form>
      ) : <p className="text-sm text-stone-400">Vous n&rsquo;avez pas la permission « team.manage » : liste en lecture seule.</p>}
    </div>
  );
}
