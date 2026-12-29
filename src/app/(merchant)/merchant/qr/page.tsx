import React from "react";
import { headers } from "next/headers";
import Link from "next/link";
import QRCode from "qrcode";
import { QrCode } from "lucide-react";
import { merchantContext, MerchantShell } from "../_shared";
import { QrActions } from "@/components/merchant/SmallActions";
import { storeHref } from "@/lib/storeUrl";

export const metadata = { title: "QR de la boutique — Catch Marchand" };

export default async function MerchantQr() {
  const { merchant, perms, db } = await merchantContext();
  const h = headers();
  const host = h.get("x-forwarded-host") || h.get("host") || "localhost:3000";
  const proto = host.includes("localhost") ? "http" : h.get("x-forwarded-proto") || "https";
  const url = proto + "://" + host + "/s/" + merchant.qrCode;
  const dataUrl = await QRCode.toDataURL(url, { width: 720, margin: 2, color: { dark: "#14532D", light: "#FFFFFF" } });
  const scans = db.analytics.filter((a) => a.type === "qr_scan" && a.merchantId === merchant.id).length;
  const canEdit = perms.includes("store.edit");

  return (
    <MerchantShell title="QR de la boutique" sub="À imprimer et poser en magasin, sur les emballages ou les réseaux sociaux : chaque scan ouvre votre boutique et vous est attribué." perms={perms}>
      <div className="grid gap-5 md:grid-cols-2">
        <section className="rounded-3xl bg-white border border-line shadow-card p-5 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={dataUrl} alt={"Code QR de la boutique " + merchant.name} className="mx-auto h-64 w-64 max-w-full rounded-2xl border border-line" />
          <p className="mt-3 font-display text-xl font-black">{merchant.name.replace(/^Demo\s—\s/, "")}</p>
          <p className="text-sm text-stone-500">Scannez pour découvrir nos produits sur Catch</p>
          <p className="mt-1 font-mono text-xs text-stone-400" dir="ltr">{url}</p>
          <p className="mt-1 text-xs text-stone-400">Code : <span className="font-mono font-bold">{merchant.qrCode}</span> · {scans} scan(s) enregistré(s)</p>
        </section>
        <div className="space-y-4">
          <section className="rounded-3xl bg-white border border-line shadow-card p-4 sm:p-5">
            <h2 className="flex items-center gap-2 font-bold"><QrCode size={17} className="text-pine" aria-hidden /> Comment l&rsquo;utiliser</h2>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-stone-600">
              <li>Imprimez le dessous (par ex. sur le comptoir ou la vitrine).</li>
              <li>Chaque scan ouvre votre page boutique et attribue la visite (et la commande qui suit) à votre code.</li>
              <li>Les scans sont comptés dans <Link className="font-bold text-pine" href="/merchant/analytics">l&rsquo;analytique</Link> — aucun volume acheté, que des visites réelles.</li>
              <li>Régénérer le code invalide immédiatement l&rsquo;ancien (utile si une affiche est volée ou photocopiée abusivement).</li>
            </ul>
            <div className="mt-4 flex flex-wrap gap-2">
              <a href={dataUrl} download={"catch-qr-" + merchant.qrCode + ".png"} className="rounded-full bg-pine px-4 py-2.5 text-sm font-bold text-white">Télécharger le PNG</a>
              {canEdit && <QrActions />}
            </div>
            {!canEdit && <p className="mt-2 text-xs text-amber-700">Vous n&rsquo;avez pas « store.edit » : lecture seule (pas de régénération).</p>}
          </section>
          <section className="rounded-3xl bg-pine text-white p-4 sm:p-5">
            <h2 className="font-display text-lg font-black">Page publique liée</h2>
            <p className="mt-1 break-all text-sm text-white/80" dir="ltr">{proto}://{host}/store/{merchant.slug}</p>
            <Link href={storeHref(merchant)} className="mt-3 inline-block rounded-full bg-white px-4 py-2 text-sm font-bold text-pine">Voir ma page boutique</Link>
          </section>
        </div>
      </div>
    </MerchantShell>
  );
}
