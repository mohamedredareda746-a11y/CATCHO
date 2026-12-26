"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LayoutDashboard, Package, Boxes, ShoppingBag, MessagesSquare, BarChart3, Store, Users, QrCode, TrendingUp, Star } from "lucide-react";

const LINKS = [
  { href: "/merchant", label: "Aperçu", icon: LayoutDashboard },
  { href: "/merchant/products", label: "Produits", icon: Package },
  { href: "/merchant/inventory", label: "Inventaire", icon: Boxes },
  { href: "/merchant/orders", label: "Commandes", icon: ShoppingBag },
  { href: "/merchant/reviews", label: "Avis clients", icon: Star, perm: "products.manage" },
  { href: "/merchant/analytics", label: "Analytique", icon: BarChart3, perm: "analytics.view" },
  { href: "/merchant/store", label: "Ma boutique", icon: Store },
  { href: "/merchant/team", label: "Équipe", icon: Users, perm: "team.manage" },
  { href: "/merchant/qr", label: "QR boutique", icon: QrCode },
  { href: "/merchant/growth", label: "Croissance", icon: TrendingUp, perm: "analytics.view" },
] as const;

export default function MerchantNav({ perms }: { perms: string[] }) {
  const path = usePathname();
  const visible = LINKS.filter((l) => !("perm" in l && l.perm) || perms.includes((l as { perm: string }).perm));
  return (
    <nav aria-label="Espace marchand" className="mb-6 flex gap-1.5 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none]">
      {visible.map((l) => {
        const active = l.href === "/merchant" ? path === "/merchant" : path.startsWith(l.href);
        const Icon = l.icon;
        return (
          <Link key={l.href} href={l.href} aria-current={active ? "page" : undefined}
            className={"flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-2 text-sm font-bold transition " + (active ? "bg-pine text-white shadow-card" : "bg-white text-stone-600 border border-line hover:border-pine/40 hover:text-pine")}>
            <Icon size={16} aria-hidden /> {l.label}
          </Link>
        );
      })}
      <span className="hidden items-center gap-1.5 whitespace-nowrap px-2 text-xs text-stone-400 lg:flex"><MessagesSquare size={14} aria-hidden /> Questions & messages : voir Aperçu et chaque commande</span>
    </nav>
  );
}
