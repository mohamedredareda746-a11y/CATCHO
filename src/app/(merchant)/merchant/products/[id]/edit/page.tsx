import React from "react";
import { notFound } from "next/navigation";
import { merchantContext, MerchantShell, Denied } from "../../../_shared";
import ProductForm from "@/components/merchant/ProductForm";

export const metadata = { title: "Modifier le produit — Catch Marchand" };

export default async function EditProduct({ params }: { params: { id: string } }) {
  const { merchant, perms, db } = await merchantContext();
  const product = db.products.find((p) => p.id === params.id && p.merchantId === merchant.id);
  if (!product) notFound();
  const categories = db.categories.map((c) => ({ id: c.id, slug: c.slug, parentId: c.parentId, label: (c.parentId ? "— " : "") + c.name.fr }));
  return (
    <MerchantShell title="Modifier le produit" sub={product!.name + " · tout écart de stock demandé ci-dessous sera journalisé avec le motif indiqué."} perms={perms}>
      {perms.includes("products.manage") ? <ProductForm categories={categories} initial={product} /> : <Denied perm="products.manage" />}
    </MerchantShell>
  );
}
