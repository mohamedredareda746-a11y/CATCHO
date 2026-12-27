import React from "react";
import { merchantContext, MerchantShell } from "../_shared";
import TeamManager, { type Member } from "@/components/merchant/TeamManager";

export const metadata = { title: "Équipe de la boutique — Catch Marchand" };

export default async function MerchantTeam() {
  const { merchant, perms, db } = await merchantContext();
  const members: Member[] = db.users
    .filter((u) => u.merchantId === merchant.id)
    .map((u) => ({
      id: u.id, name: u.name, email: u.email,
      merchantRole: u.merchantRole || (u.id === merchant.ownerUserId ? "owner" : "staff"),
      merchantPermissions: u.merchantPermissions || [],
      isOwner: u.id === merchant.ownerUserId,
    }))
    .sort((a, b) => Number(b.isOwner) - Number(a.isOwner) || a.name.localeCompare(b.name));

  return (
    <MerchantShell title="Équipe de la boutique" sub="Chaque membre n'accède qu'à VOTRE boutique, avec exactement ses permissions — vérifiées sur le serveur à chaque action." perms={perms}>
      <TeamManager members={members} canManage={perms.includes("team.manage")} />
      <p className="mt-4 text-xs leading-relaxed text-stone-400">
        Rôles : <b>Propriétaire</b> (tous les droits, seul à gérer l&rsquo;équipe) · <b>Manager</b> (produits, inventaire, commandes, messages, analytique par défaut) · <b>Équipe</b> (à la carte). Les administrateurs Catch ne font jamais partie d&rsquo;une équipe boutique.
      </p>
    </MerchantShell>
  );
}
