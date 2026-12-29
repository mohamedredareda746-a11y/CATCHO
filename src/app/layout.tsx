import type { Metadata } from "next";
import "./globals.css";
// Self-hosted variable fonts (no external Google Fonts request):
// Plus Jakarta Sans for Latin, Noto Sans/Kufi Arabic for Arabic.
import "@fontsource-variable/plus-jakarta-sans";
import "@fontsource-variable/noto-sans-arabic";
import "@fontsource-variable/noto-kufi-arabic";
import { cookies } from "next/headers";
import { AppProvider } from "@/components/AppProvider";
import { Header, Footer } from "@/components/layout/Chrome";
import { ToastProvider } from "@/components/ui/toast";
import CursorFX from "@/components/ui/CursorFX";
import { handle } from "@/lib/handlers";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"),
  alternates: { canonical: "/" },
  title: "Catch — سوق طنجة متعدد البائعين | Marketplace de Tanger",
  description: "Catch — سوق طنجة: متاجر فعلية، علامات إنستغرام، مصنّعون ومبدعون محليون موثّقون. الدفع عند التسليم. Boutiques physiques, marques locales et créateurs vérifiés à Tanger, payables à la livraison.",
  openGraph: {
    title: "Catch — Marketplace de Tanger",
    description: "Boutiques physiques, marques Instagram, fabricants et créateurs vérifiés à Tanger. Paiement à la livraison.",
    type: "website",
    locale: "ar_MA",
  },
  robots: { index: true, follow: true },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Server-rendered language/direction (cookie set by the language switcher)
  // so Arabic pages are correct RTL HTML from the first byte — better SEO + no flash.
  // Arabic is the default: visitors with no cookie get an RTL Arabic page from
  // the first byte; the language switcher writes catch_lang to change it.
  const lang = cookies().get("catch_lang")?.value;
  // Footer navigation (departments + popular) is rendered on the server so the
  // first paint is complete — no placeholder "…" column waiting for a fetch.
  let foot: any = null;
  try { foot = (await handle("site:footer", {}, { user: null, guest: "" } as any)).json; } catch {}
  const isAr = lang === "ar" || (lang !== "fr" && lang !== "en");
  return (
    <html lang={isAr ? "ar" : lang === "en" ? "en" : "fr"} dir={isAr ? "rtl" : "ltr"}>
      <head>
        <meta name="theme-color" content="#0E5A46" />
      </head>
      <body>
        <AppProvider initialLang={isAr ? "ar" : (lang === "en" ? "en" : "fr")}>
          <CursorFX />
          <ToastProvider>
            <Header />
            <main className="min-h-[60vh]">{children}</main>
            <Footer initial={foot} />
          </ToastProvider>
        </AppProvider>
      </body>
    </html>
  );
}
