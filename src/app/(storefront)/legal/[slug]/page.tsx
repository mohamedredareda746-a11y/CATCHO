import Link from "next/link";
import { notFound } from "next/navigation";
import { catalog } from "@/lib/server";
import { DICTS } from "@/lib/i18n";
import type { Metadata } from "next";
import type { LegalPage } from "@/lib/types";

export const dynamic = "force-dynamic";

function page(db: any, slug: string): LegalPage | undefined {
  return (db.legalPages || []).find((l: LegalPage) => l.slug === slug && l.status === "published");
}

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  const { db, lang } = catalog();
  const l = page(db, params.slug);
  if (!l) return { title: "Catch Tanger" };
  const title = l.title[lang] || l.title.fr;
  const body = (l.body[lang] || l.body.fr || "").replace(/[#>*`]/g, "").trim().slice(0, 160);
  return { title: title + " | Catch Tanger", description: body, alternates: { canonical: "/legal/" + l.slug } };
}

const SECTION_ICONS: Record<string, string> = {
  "conditions-generales": "📜", "confidentialite": "🔒", "cookies": "🍪",
  "retours-remboursements": "↩️", "livraison-expedition": "🚚", "paiement": "💵",
  "conditions-marchands": "🏬", "reclamations-support": "📣", "mentions-legales": "ℹ️",
};

/** Minimal reader for the structured legal bodies: "## Heading" sections,
 *  "- " bullets, "1. " numbered items, plain paragraphs. No raw HTML. */
function renderBody(body: string) {
  const blocks: React.ReactNode[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  const flush = () => { if (list?.items.length) blocks.push(list.ordered ? <ol key={blocks.length} className="list-decimal ps-5 space-y-1">{list.items.map((it, i) => <li key={i}>{it}</li>)}</ol> : <ul key={blocks.length} className="list-disc ps-5 space-y-1">{list.items.map((it, i) => <li key={i}>{it}</li>)}</ul>); list = null; };
  for (const raw of body.split("\n")) {
    const line = raw.trim();
    if (!line) { flush(); continue; }
    if (line.startsWith("## ")) { flush(); blocks.push(<h2 key={blocks.length} className="font-display text-lg font-black mt-5 first:mt-0">{line.slice(3)}</h2>); continue; }
    if (/^\d+\.\s/.test(line)) { if (!list || !list.ordered) { flush(); list = { ordered: true, items: [] }; } list.items.push(line.replace(/^\d+\.\s/, "")); continue; }
    if (line.startsWith("- ")) { if (!list || list.ordered) { flush(); list = { ordered: false, items: [] }; } list.items.push(line.slice(2)); continue; }
    flush(); blocks.push(<p key={blocks.length}>{line}</p>);
  }
  flush();
  return blocks;
}

export default function LegalPageRoute({ params }: { params: { slug: string } }) {
  const { db, lang } = catalog();
  const t = DICTS[lang];
  const l = page(db, params.slug);
  if (!l) notFound();
  const others = (db.legalPages || []).filter((x: LegalPage) => x.status === "published" && x.slug !== l!.slug);
  const updated = new Date(l.updatedAt).toLocaleDateString(lang === "ar" ? "ar-MA" : lang === "en" ? "en-GB" : "fr-MA", { year: "numeric", month: "long", day: "numeric" });
  return (
    <div className="mx-auto max-w-5xl px-3 sm:px-6 py-8">
      <nav aria-label="breadcrumb" className="text-xs text-stone-500"><Link href="/" className="hover:text-pine font-semibold">{t.home}</Link> › <span className="text-ink font-semibold">{l.title[lang] || l.title.fr}</span></nav>
      <div className="mt-4 rounded-3xl bg-white border border-line shadow-card p-5 sm:p-8 animate-fade-in">
        <div className="flex items-start gap-3">
          <span className="text-3xl" aria-hidden="true">{SECTION_ICONS[l.slug] || "📄"}</span>
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-black leading-tight">{l.title[lang] || l.title.fr}</h1>
            <p className="text-xs text-stone-400 mt-1">{lang === "ar" ? "آخر تحديث" : lang === "en" ? "Last updated" : "Dernière mise à jour"} : {updated}</p>
          </div>
        </div>
        <div className="mt-5 space-y-2.5 text-sm leading-relaxed text-stone-700">
          {renderBody(l.body[lang] || l.body.fr || "")}
        </div>
        <p className="mt-6 pt-4 border-t border-line text-[11px] text-stone-400">
          {lang === "ar" ? "هذه الصفحات قيد المراجعة القانونية من طرف مستشار قانوني مغربي. في حال التعارض، يسود النص الفرنسي المنشور." : lang === "en" ? "These pages are being reviewed by Moroccan legal counsel. In case of divergence, the published French text prevails." : "Ces pages sont soumises à la relecture d'un conseil juridique marocain. En cas de divergence, le texte français publié prévaut."}
        </p>
      </div>
      <div className="mt-6 rounded-3xl bg-sand/60 border border-line p-4">
        <b className="text-sm">{t.legalInfo}</b>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {others.map((o: LegalPage) => (
            <Link key={o.slug} href={"/legal/" + o.slug} className="chip bg-white border border-line hover:border-pine/50 hover:text-pine transition">{o.title[lang] || o.title.fr}</Link>
          ))}
        </div>
      </div>
    </div>
  );
}
