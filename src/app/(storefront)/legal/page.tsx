import Link from "next/link";
import { catalog } from "@/lib/server";
import { DICTS } from "@/lib/i18n";
import type { Metadata } from "next";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Informations légales | Catch Tanger", alternates: { canonical: "/legal" } };

export default function LegalIndex() {
  const { db, lang } = catalog();
  const t = DICTS[lang];
  const pages = (db.legalPages || []).filter((l: any) => l.status === "published");
  const labels: Record<string, string> = { "conditions-generales": t.termsShort, "confidentialite": t.privacyShort, "cookies": t.cookiesShort, "retours-remboursements": t.returnsShort, "livraison-expedition": t.deliveryShort, "paiement": t.paymentShort, "conditions-marchands": t.merchantTermsShort, "reclamations-support": t.complaintsShort, "mentions-legales": t.legalNoticesShort };
  const icons: Record<string, string> = { "conditions-generales": "📜", "confidentialite": "🔒", "cookies": "🍪", "retours-remboursements": "↩️", "livraison-expedition": "🚚", "paiement": "💵", "conditions-marchands": "🏬", "reclamations-support": "📣", "mentions-legales": "ℹ️" };
  return (
    <div className="mx-auto max-w-6xl px-3 sm:px-6 py-8">
      <h1 className="font-display text-3xl font-black">{t.legalInfo}</h1>
      <p className="text-sm text-stone-500 mt-1">{lang === "ar" ? "الشروط والسياسات التي تحكم استعمال Catch." : lang === "en" ? "The terms and policies governing the use of Catch." : "Les conditions et politiques régissant l'utilisation de Catch."}</p>
      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {pages.map((l: any) => (
          <Link key={l.slug} href={"/legal/" + l.slug} className="rounded-3xl bg-white border border-line shadow-card p-5 card-hover">
            <span className="text-2xl">{icons[l.slug] || "📄"}</span>
            <p className="font-extrabold mt-2">{labels[l.slug] || l.title[lang] || l.title.fr}</p>
            <p className="text-xs text-stone-500 mt-1 line-clamp-3">{(l.body[lang] || l.body.fr || "").replace(/[#>*`]/g, "").trim().slice(0, 140)}…</p>
            <p className="text-[11px] text-stone-400 mt-2">{lang === "ar" ? "آخر تحديث" : lang === "en" ? "Updated" : "Mis à jour"} {new Date(l.updatedAt).toLocaleDateString(lang === "ar" ? "ar-MA" : lang === "en" ? "en-GB" : "fr-MA")}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
