"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { MoreHorizontal, Store, Share2, Link2, Flag, Check } from "lucide-react";
import { useApp } from "./AppProvider";
import { inputCls } from "./ui";

/**
 * «⋯» menu of the sold-by card: one tap opens the store actions (visit, share,
 * copy link) and the report flow, instead of scattering them as separate links.
 */
export function SellerMenu({ storeSlug, storeName, merchantId }: { storeSlug: string; storeName: string; merchantId: string }) {
  const { t, api, toast } = useApp();
  const [open, setOpen] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [reason, setReason] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open]);

  const url = () => (typeof window === "undefined" ? "" : window.location.href);

  const share = async () => {
    const link = url();
    try {
      if (navigator.share) await navigator.share({ title: storeName, url: link });
      else { await navigator.clipboard.writeText(link); toast("✓ " + t.linkCopied, "ok"); }
    } catch { /* the buyer dismissed the sheet */ }
    setOpen(false);
  };

  const copy = async () => {
    try { await navigator.clipboard.writeText(url()); toast("✓ " + t.linkCopied, "ok"); } catch {}
    setOpen(false);
  };

  const send = async () => {
    try {
      await api("report", { targetType: "merchant", targetId: merchantId, reason: reason || t.reportMerchantSuspicious });
      setSent(true); setReason(""); setError("");
      toast("✓ " + t.reportSent, "ok");
    } catch (e: any) { setError(e?.message || t.addFailed); }
  };

  const item = "flex w-full items-center gap-2 px-3 py-2 text-start text-[12.5px] font-semibold text-ink hover:bg-sand";

  return (
    <div className="relative ms-auto" ref={box}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t.moreOptions}
        className="grid h-7 w-7 place-items-center rounded-full text-ink/70 hover:bg-ink/10 hover:text-ink transition"
      >
        <MoreHorizontal size={17} />
      </button>

      {open && (
        <div role="menu" aria-label={t.moreOptions} className="absolute end-0 top-8 z-50 w-56 overflow-hidden rounded-xl border border-line bg-white shadow-pop animate-fade-up text-start">
          <Link role="menuitem" href={"/store/" + storeSlug} className={item} onClick={() => setOpen(false)}>
            <Store size={14} className="text-pine shrink-0" /> {t.visitStore}
          </Link>
          <button role="menuitem" type="button" onClick={() => void share()} className={item}>
            <Share2 size={14} className="text-pine shrink-0" /> {t.shareProduct}
          </button>
          <button role="menuitem" type="button" onClick={() => void copy()} className={item}>
            <Link2 size={14} className="text-pine shrink-0" /> {t.copyLink}
          </button>
          <div className="border-t border-line">
            <button role="menuitem" type="button" onClick={() => { setReporting((v) => !v); setSent(false); }} className={item + " text-red-700 hover:bg-red-50"}>
              <Flag size={14} className="shrink-0" /> {t.reportStore}
            </button>
          </div>

          {reporting && (
            <div className="border-t border-line p-2.5 grid gap-2 bg-sand/50">
              {sent ? (
                <p className="flex items-center gap-1.5 text-[12px] font-bold text-pine"><Check size={14} /> {t.reportSent}</p>
              ) : (
                <>
                  <select value={reason} onChange={(e) => setReason(e.target.value)} className={inputCls + " text-[12px]"} aria-label={t.reportReason}>
                    <option value="">{t.reportReason}</option>
                    <option value={t.reportMerchantSuspicious}>{t.reportMerchantSuspicious}</option>
                    <option value={t.reportMisleading}>{t.reportMisleading}</option>
                    <option value={t.reportInappropriate}>{t.reportInappropriate}</option>
                    <option value={t.reportOther}>{t.reportOther}</option>
                  </select>
                  <button type="button" onClick={() => void send()} className="rounded-lg bg-red-600 px-3 py-1.5 text-[12px] font-bold text-white hover:bg-red-700">{t.report}</button>
                  {error && <p className="text-[11.5px] text-red-600">{error}</p>}
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
