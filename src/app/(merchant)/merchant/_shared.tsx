import React from "react";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { loadDB } from "@/lib/db";
import { merchantPermsFor } from "@/lib/logic";
import MerchantNav from "@/components/merchant/MerchantNav";

/** Server-side merchant context: authenticated member of exactly one merchant tenant. */
export async function merchantContext() {
  const user = await currentUser();
  if (!user) redirect("/login?next=/merchant");
  const db = loadDB();
  const fresh = db.users.find((x) => x.id === user!.id) || user!;
  if (fresh.role !== "merchant" || !fresh.merchantId) redirect("/sell");
  const merchant = db.merchants.find((m) => m.id === fresh.merchantId);
  if (!merchant) redirect("/sell");
  const isOwner = merchant.ownerUserId === fresh.id;
  return { user: fresh, merchant: merchant!, isOwner, perms: merchantPermsFor(fresh, isOwner), db };
}

export const fmtDT = (iso: string) => new Date(iso).toLocaleString("fr-FR", { timeZone: "Africa/Casablanca", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
export const fmtD = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { timeZone: "Africa/Casablanca", day: "2-digit", month: "short", year: "numeric" });

export function MerchantShell({ title, sub, perms, children }: { title: string; sub?: string; perms: string[]; children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-6xl px-3 sm:px-6 py-6">
      <h1 className="font-display text-3xl font-black">{title}</h1>
      {sub && <p className="mt-1 text-sm text-stone-500">{sub}</p>}
      <div className="mt-4"><MerchantNav perms={perms} /></div>
      {children}
    </div>
  );
}

export function Denied({ perm }: { perm: string }) {
  return (
    <div className="rounded-3xl border border-amber-300 bg-amber-50 p-5 text-sm text-amber-900">
      <b>Accès refusé.</b> Votre rôle dans l&rsquo;équipe boutique ne comprend pas la permission <span className="font-mono font-bold">{perm}</span>. Contactez le propriétaire de la boutique pour l&rsquo;ajuster (page Équipe). Cette vérification est aussi appliquée côté serveur sur chaque action.
    </div>
  );
}
