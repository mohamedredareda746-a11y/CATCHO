"use client";
import React, { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Package, MapPin, Heart, ShieldCheck } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { LoadingState } from "@/components/ui/feedback";
import { sellerTypeLabel } from "@/lib/logic";

export default function AccountPage() {
  const { t, user, api, setUser, lang } = useApp();
  const router = useRouter();
  useEffect(() => {
    if (user === null) {
      api("me", {}, "GET").then((d) => { if (!d.user) router.push("/login"); }).catch(() => router.push("/login"));
    }
  }, [user, api, router]);
  if (!user) return <LoadingState label={t.login} />;

  return (
    <div className="mx-auto max-w-5xl px-3 sm:px-6 py-6">
      <h1 className="font-display text-3xl font-black">{t.name}: {user.name}</h1>
      <p className="text-sm text-stone-500 mt-1" dir="ltr">{user.email}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <Badge>{user.role === "admin" ? user.adminRole || "Admin" : user.role}</Badge>
        {user.city && <Badge variant="secondary">{user.city}</Badge>}
        {user.role === "merchant" && <Badge variant="gold"><ShieldCheck size={12} /> {sellerTypeLabel("physical_store", lang) === "" ? "" : t.merchantDash}</Badge>}
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2 text-base"><Package size={18} className="text-pine" /> {t.orders}</CardTitle></CardHeader>
          <CardContent>
            <p className="text-sm text-stone-500">{t.orderTracking} · {t.deliveryOtp}</p>
            <div className="mt-3 flex gap-2">
              <Button asChild size="sm"><Link href="/orders">{t.trackOrder}</Link></Button>
              <Button asChild variant="outline" size="sm"><Link href="/shop">{t.continueShopping}</Link></Button>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2 text-base"><MapPin size={18} className="text-pine" /> {t.address}</CardTitle></CardHeader>
          <CardContent>
            <p className="text-sm text-stone-500">{t.deliveryFeeNote}</p>
            <p className="mt-1 text-sm">{user.city || "Tanger"}{user.phone ? " · " : ""}<span dir="ltr">{user.phone || ""}</span></p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2 text-base"><Heart size={18} className="text-clay" /> {t.recentlyViewed}</CardTitle></CardHeader>
          <CardContent>
            <p className="text-sm text-stone-500">{t.followNote}</p>
            <Button asChild variant="outline" size="sm" className="mt-3"><Link href="/">Accueil / Home</Link></Button>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2 text-base"><ShieldCheck size={18} className="text-pine" /> {t.verifiedSeller}</CardTitle></CardHeader>
          <CardContent>
            <p className="text-sm text-stone-500">{t.footerNote}</p>
            {user.role === "merchant" && <Button asChild size="sm" className="mt-3"><Link href="/merchant">{t.merchantDash}</Link></Button>}
            {user.role === "admin" && <Button asChild size="sm" className="mt-3"><Link href="/admin">{t.adminDash}</Link></Button>}
            {user.role === "customer" && <Button asChild variant="outline" size="sm" className="mt-3"><Link href="/sell">{t.becomeSeller}</Link></Button>}
          </CardContent>
        </Card>
      </div>

      <button
        className="mt-6 text-sm font-bold text-red-700 underline"
        onClick={async () => { await api("logout", {}); setUser(null); router.push("/"); }}
      >
        {t.logout2}
      </button>
      <p className="mt-4 text-[11px] text-stone-400">Africa/Casablanca · MAD · {t.demoData}: les adresses enregistrées arrivent avec Supabase (Étape 2).</p>
    </div>
  );
}
