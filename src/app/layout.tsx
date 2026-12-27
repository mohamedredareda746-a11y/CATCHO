import type { Metadata } from "next";
import "./globals.css";
import { cookies } from "next/headers";
import { AppProvider } from "@/components/AppProvider";
import { Header, Footer } from "@/components/layout/Chrome";
import { ToastProvider } from "@/components/ui/toast";
import CursorFX from "@/components/ui/CursorFX";
import { ScrollProgress } from "@/components/ui/anim";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"),
  alternates: { canonical: "/" },
  title: "Catch — Marketplace de Tanger | سوق طنجة متعدد البائعين",
  description: "Catch: boutiques physiques, marques Instagram, fabricants et créateurs de Tanger vérifiés. Paiement à la livraison. One marketplace. Multiple sellers. One shopping experience.",
  openGraph: {
    title: "Catch — Marketplace de Tanger",
    description: "Boutiques physiques, marques Instagram, fabricants et créateurs vérifiés à Tanger. Paiement à la livraison.",
    type: "website",
    locale: "fr_MA",
  },
  robots: { index: true, follow: true },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  // Server-rendered language/direction (cookie set by the language switcher)
  // so Arabic pages are correct RTL HTML from the first byte — better SEO + no flash.
  const lang = cookies().get("catch_lang")?.value;
  const isAr = lang === "ar";
  return (
    <html lang={isAr ? "ar" : lang === "en" ? "en" : "fr"} dir={isAr ? "rtl" : "ltr"}>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
        <meta name="theme-color" content="#0E5A46" />
      </head>
      <body>
        <AppProvider initialLang={lang === "ar" || lang === "en" ? lang : "fr"}>
          <ScrollProgress />
          <CursorFX />
          <ToastProvider>
            <Header />
            <main className="min-h-[60vh]">{children}</main>
            <Footer />
          </ToastProvider>
        </AppProvider>
      </body>
    </html>
  );
}
