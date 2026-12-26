import React from "react";
import { merchantContext, MerchantShell, Denied } from "../_shared";
import MerchantReviews from "@/components/merchant/MerchantReviews";

export const metadata = { title: "Avis clients — Catch Marchand" };

export default async function MerchantReviewsPage() {
  const { merchant, perms } = await merchantContext();
  return (
    <MerchantShell title="Avis clients" sub={"Boutique " + merchant.name.replace(/^Demo\s—\s/, "") + " · vous pouvez répondre aux avis, jamais les modifier ni les supprimer."} perms={perms}>
      {perms.includes("products.manage") ? <MerchantReviews /> : <Denied perm="products.manage" />}
    </MerchantShell>
  );
}
