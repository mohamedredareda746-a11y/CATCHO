import React from "react";
import Link from "next/link";
import { BadgeCheck, ExternalLink } from "lucide-react";
import { merchantContext, MerchantShell, Denied } from "../_shared";
import StoreForm from "@/components/merchant/StoreForm";
import { SmartImage } from "@/components/ui/SmartImage";
import { storeHref } from "@/lib/storeUrl";

export const metadata = { title: "Profil de la boutique — Catch Marchand" };

export default async function MerchantStoreProfile() {
  const { merchant, perms } = await merchantContext();
  const canEdit = perms.includes("store.edit");
  return (
    <MerchantShell title="Profil de la boutique" sub="Ce que voient vos clients sur votre page publique." perms={perms}>
      <div className="mb-4 flex flex-wrap items-center gap-3 rounded-3xl bg-white border border-line shadow-card p-4">
        <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-2xl border border-line bg-cream">
          {merchant.cover || merchant.logo ? <SmartImage src={(merchant.cover || merchant.logo)!} alt="" sizes="64px" /> : <span className="flex h-full items-center justify-center text-2xl">🏪</span>}
        </div>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-1.5 font-black text-lg">{merchant.name.replace(/^Demo\s—\s/, "")}
            {merchant.verificationStatus === "verified" && <BadgeCheck size={18} className="text-pine" aria-label="Boutique vérifiée" />}
          </p>
          <p className="text-sm text-stone-500">{merchant.type} · {merchant.city}{merchant.district ? " — " + merchant.district : ""} · {merchant.verificationStatus === "verified" ? "Vérifiée par Catch" : "Vérification " + merchant.verificationStatus}</p>
        </div>
        <Link href={storeHref(merchant)} className="flex items-center gap-1.5 rounded-full bg-pine px-4 py-2.5 text-sm font-bold text-white"><ExternalLink size={15} aria-hidden /> Page publique</Link>
      </div>
      {canEdit ? <StoreForm merchant={merchant} /> : (
        <>
          <Denied perm="store.edit" />
          <div className="mt-4 rounded-3xl bg-white border border-line shadow-card p-4 text-sm text-stone-600">
            <p><b>Téléphone :</b> {merchant.phone}</p><p><b>Horaires :</b> {merchant.openingHours}</p><p><b>Retours :</b> {merchant.returnPolicy}</p><p><b>Modes de remise :</b> {merchant.deliveryMethods.join(", ")}</p>
          </div>
        </>
      )}
    </MerchantShell>
  );
}
