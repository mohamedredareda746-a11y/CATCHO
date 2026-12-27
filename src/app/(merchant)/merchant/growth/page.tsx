import React from "react";
import { headers } from "next/headers";
import QRCode from "qrcode";
import { Lock } from "lucide-react";
import { merchantContext, MerchantShell, Denied } from "../_shared";
import GrowthClient from "@/components/merchant/GrowthClient";

export const metadata = { title: "Croissance — Catch Marchand" };
export const dynamic = "force-dynamic";

export default async function MerchantGrowth() {
  const { merchant, perms, db } = await merchantContext();
  if (!perms.includes("analytics.view")) return <MerchantShell title="Croissance" perms={perms}><Denied perm="analytics.view" /></MerchantShell>;
  const h = headers();
  const host = h.get("x-forwarded-host") || h.get("host") || "localhost:3000";
  const proto = host.includes("localhost") ? "http" : h.get("x-forwarded-proto") || "https";
  const base = proto + "://" + host;
  const campaigns = (db.qrCampaigns || []).filter((c) => c.merchantId === merchant.id);
  const storeQrUrl = base + "/s/" + merchant.qrCode;
  const storeQrImg = await QRCode.toDataURL(storeQrUrl, { width: 720, margin: 2, color: { dark: "#14532D", light: "#FFFFFF" } });
  const campaignQrs: Record<string, string> = {};
  for (const c of campaigns) campaignQrs[c.id] = await QRCode.toDataURL(base + "/s/" + c.code, { width: 480, margin: 2, color: { dark: "#14532D", light: "#FFFFFF" } });
  return (
    <MerchantShell title="Croissance" sub="QR codes et liens partageables, campagnes, promotions et performance — à partir de vos événements réels uniquement." perms={perms}>
      <GrowthClient
        base={base}
        storeQr={{ url: storeQrUrl, img: storeQrImg, code: merchant.qrCode }}
        campaigns={campaigns.map((c) => ({ ...c, qrImg: campaignQrs[c.id] }))}
        initialData={{
          products: db.products.filter((p) => p.merchantId === merchant.id).map((p) => ({ id: p.id, name: p.name })),
        }}
      />
      <p className="mt-4 flex items-start gap-1.5 text-[11px] text-stone-400"><Lock size={12} className="mt-0.5 shrink-0" /> Aucune statistique inventée : scans, visites, ventes et attributions proviennent des événements enregistrés et des commandes terminées. Le classement organique ne s&rsquo;achète pas ; les placements sponsorisés sont toujours étiquetés.</p>
    </MerchantShell>
  );
}
