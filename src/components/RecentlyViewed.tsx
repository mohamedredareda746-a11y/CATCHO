"use client";
import React, { useEffect, useState } from "react";
import { useApp } from "./AppProvider";
import { ProductCard } from "./ui";
import type { Merchant } from "@/lib/types";

export function RecentlyViewed({ merchants }: { merchants: Record<string, Merchant> }) {
  const { t } = useApp();
  const [items, setItems] = useState<any[]>([]);
  useEffect(() => {
    try { setItems(JSON.parse(localStorage.getItem("catch_recent") || "[]")); } catch { setItems([]); }
  }, []);
  if (!items.length) return null;
  return (
    <section className="mt-12">
      <h2 className="font-display text-2xl sm:text-3xl font-black">{t.recentlyViewed}</h2>
      <div className="mt-4 grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {items.slice(0, 4).map((p: any) => <ProductCard key={p.id} product={p} merchant={merchants[p.merchantId]} compact />)}
      </div>
    </section>
  );
}
export function rememberProduct(p: any) {
  try {
    const cur = JSON.parse(localStorage.getItem("catch_recent") || "[]").filter((x: any) => x.id !== p.id);
    localStorage.setItem("catch_recent", JSON.stringify([p, ...cur].slice(0, 12)));
  } catch {}
}
