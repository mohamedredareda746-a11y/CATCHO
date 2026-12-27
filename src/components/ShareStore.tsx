"use client";
import React, { useEffect, useState } from "react";
import { useApp } from "./AppProvider";

export function ShareStore({ qrCode, storeName }: { qrCode: string; storeName: string }) {
  const { t, api } = useApp();
  const [origin, setOrigin] = useState("");
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    setOrigin(window.location.origin);
    api("product:view", {}).catch(() => {});
  }, []); // eslint-disable-line
  const link = origin + "/s/" + qrCode;
  const wa = "https://wa.me/?text=" + encodeURIComponent(storeName + " — Catch: " + link);
  return (
    <div className="rounded-3xl bg-white border border-line shadow-card p-5 grid sm:grid-cols-[160px_1fr] gap-4 items-center">
      <img src={"https://api.qrserver.com/v1/create-qr-code/?size=200x200&color=0E5A46&data=" + encodeURIComponent(link)} alt="QR Catch" className="w-40 h-40 rounded-2xl border border-line mx-auto" loading="lazy" onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
      <div>
        <h3 className="font-display text-xl font-black">{t.shareStore}</h3>
        <p className="mt-1 text-sm text-stone-500" dir="ltr">{link}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <a href={wa} target="_blank" rel="noreferrer" className="rounded-full bg-[#128C4B] text-white px-4 py-2 text-sm font-bold">{t.openInWhatsApp}</a>
          <a href={"https://www.facebook.com/sharer/sharer.php?u=" + encodeURIComponent(link)} target="_blank" rel="noreferrer" className="rounded-full bg-[#1877F2] text-white px-4 py-2 text-sm font-bold">Facebook</a>
          <button onClick={async () => { try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch {} }} className="rounded-full bg-ink text-white px-4 py-2 text-sm font-bold">{copied ? "✓" : t.copyLink}</button>
        </div>
        <p className="mt-2 text-[11px] text-stone-400">Instagram · {t.followNote} QR: {qrCode}</p>
      </div>
    </div>
  );
}
export function PingStoreView({ merchantId }: { merchantId: string }) {
  const { api } = useApp();
  useEffect(() => { api("product:view", { storePing: merchantId }).catch(() => {}); }, []); // eslint-disable-line
  return null;
}
