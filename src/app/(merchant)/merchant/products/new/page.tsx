import React from "react";
import { merchantContext, MerchantShell, Denied } from "../../_shared";
import ProductForm from "@/components/merchant/ProductForm";

export const metadata = { title: "Nouveau produit — Catch Marchand" };

export default async function NewProduct() {
  const { merchant, perms, db } = await merchantContext();
  const categories = db.categories.map((c) => ({ id: c.id, slug: c.slug, parentId: c.parentId, label: (c.parentId ? "— " : "") + c.name.fr }));
  return (
    <MerchantShell title="Nouveau produit" sub={"Boutique " + merchant.name.replace(/^Demo\s—\s/, "") + " · le stock initial sera journalisé au nom de votre compte."} perms={perms}>
      {perms.includes("products.manage") ? <ProductForm categories={categories} /> : <Denied perm="products.manage" />}
    </MerchantShell>
  );
}
