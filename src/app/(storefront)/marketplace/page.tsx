import { redirect } from "next/navigation";

/** Canonical catalogue lives at /shop; /marketplace is kept as a friendly alias. */
export default function MarketplaceAlias({ searchParams }: { searchParams: Record<string, string | undefined> }) {
  const qs = new URLSearchParams(Object.entries(searchParams).filter(([, v]) => v) as [string, string][]).toString();
  redirect("/shop" + (qs ? "?" + qs : ""));
}
