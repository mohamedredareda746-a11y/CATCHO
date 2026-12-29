"use client";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { Search, ShoppingBag, Bell, Globe, Menu, Store, LayoutDashboard, ShieldCheck, Bike, X, Minus, Plus, Trash2, ArrowRight, ChevronUp, LayoutGrid, UserRound, Truck } from "lucide-react";
import { madShort, variantLabel } from "@/lib/logic";
import { productName } from "@/lib/displayText";
import { SkeletonCard } from "@/components/ui/anim";
import { useApp } from "@/components/AppProvider";
import { LANGS, type Lang } from "@/lib/i18n";
import { BrandMark } from "@/components/BrandMark";

export function Header() {
  const { t, lang, setLang, user, api, setUser, cartCount, refreshCart, cartNonce } = useApp();
  const [cartOpen, setCartOpen] = useState(false);
  const [cartData, setCartData] = useState<any>(null);
  const [cartBusy, setCartBusy] = useState(false);
  const [fees, setFees] = useState<{ tangier: number; other: number; freeAbove: number } | null>(null);
  const router = useRouter();
  const pathname = usePathname();
  const [q, setQ] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [recent, setRecent] = useState<string[]>([]);
  useEffect(() => {
    try { setRecent(JSON.parse(localStorage.getItem("catch_recent_searches") || "[]").slice(0, 5)); } catch {}
  }, []);
  const rememberSearch = (term: string) => {
    const clean = term.trim();
    if (!clean) return;
    const next = [clean, ...recent.filter((r) => r.toLowerCase() !== clean.toLowerCase())].slice(0, 5);
    setRecent(next);
    try { localStorage.setItem("catch_recent_searches", JSON.stringify(next)); } catch {}
  };
  const submitSearch = (term: string) => (e: React.FormEvent) => {
    e.preventDefault();
    rememberSearch(term);
    setSearchOpen(false);
    router.push("/shop?q=" + encodeURIComponent(term));
  };
  const clearRecent = () => { setRecent([]); try { localStorage.removeItem("catch_recent_searches"); } catch {} };
  // the search field mirrors ?q= — e.g. the category word someone just clicked
  useEffect(() => {
    try { setQ(new URLSearchParams(window.location.search).get("q") || ""); } catch {}
  }, [pathname]);
  const [open, setOpen] = useState(false);
  const [notifs, setNotifs] = useState<any[]>([]);
  const [showN, setShowN] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuData, setMenuData] = useState<any>(null);
  const loadN = async () => { try { const d = await api("notifications", {}, "GET"); setNotifs(d.notifications || []); } catch {} };
  useEffect(() => { if (user) loadN(); }, [user?.id]); // eslint-disable-line
  const unread = notifs.filter((n) => !n.read).length;
  const logout = async () => { await api("logout", {}); setUser(null); router.push("/"); };
  useEffect(() => { if (menuOpen && !menuData) api("site:footer", {}, "GET").then(setMenuData).catch(() => {}); }, [menuOpen]); // eslint-disable-line
  useEffect(() => {
    if (!menuOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setMenuOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener("keydown", onKey); };
  }, [menuOpen]);
  const loadCart = async () => {
    setCartBusy(true);
    try {
      const [c, st] = await Promise.all([
        api("cart:get", {}, "GET"),
        fees ? Promise.resolve(null) : api("site:settings", {}, "GET").catch(() => null),
      ]);
      setCartData(c);
      if (st) setFees({
        tangier: Math.round((st.deliveryFeeTangierCents || 0) / 100),
        other: Math.round((st.deliveryFeeOtherCents || 0) / 100),
        freeAbove: Math.round((st.freeDeliveryAboveCents || 0) / 100),
      });
    } catch {}
    setCartBusy(false);
  };
  /** delivery estimate for one store group, in dirhams */
  const groupFee = (g: any) => {
    if (!fees) return null;
    const subtotal = (g.items || []).reduce((s2: number, it: any) => s2 + it.unitPriceCents * it.qty, 0) / 100;
    if (fees.freeAbove > 0 && subtotal >= fees.freeAbove) return 0;
    return g.merchant?.city === "Tanger" ? fees.tangier : fees.other;
  };
  useEffect(() => { if (cartNonce > 0) { setCartOpen(true); void loadCart(); } }, [cartNonce]); // eslint-disable-line
  useEffect(() => { if (cartOpen) void loadCart(); }, [cartOpen]); // eslint-disable-line
  useEffect(() => {
    if (!cartOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setCartOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener("keydown", onKey); };
  }, [cartOpen]);
  const setQty = async (item: any, qty: number) => { try { await api("cart:setQty", { productId: item.productId, variantId: item.variantId, qty }); await loadCart(); await refreshCart(); } catch {} };
  const rmItem = async (item: any) => { try { await api("cart:remove", { productId: item.productId, variantId: item.variantId }); await loadCart(); await refreshCart(); } catch {} };
  return (
    <>
    <header className="sticky top-0 z-40 bg-white/90 backdrop-blur border-b border-line">
      <div className="mx-auto max-w-7xl px-3 sm:px-6 py-2.5 sm:py-3 flex items-center gap-2 sm:gap-3">
        <Link href="/" aria-label={"Catch — " + t.home} className="flex items-center gap-2.5 shrink-0 rounded-2xl focus-visible:ring-2 focus-visible:ring-pine">
          <BrandMark size={36} className="shrink-0 shadow-soft" />
          <span className="flex flex-col justify-center leading-none">
            <span className="font-display font-black text-[19px] sm:text-[22px] leading-none tracking-tight text-ink">Catch<span className="text-gold">.</span></span>
            <span className="mt-1 hidden sm:block text-[10px] font-semibold leading-none text-stone-500">{t.brandTagline}</span>
          </span>
        </Link>
        {/* desktop search — recent searches on focus */}
        <form className="flex-1 min-w-0 hidden sm:flex" onSubmit={submitSearch(q)}>
          <div className="relative flex-1">
            <Search size={18} className="absolute start-3 top-1/2 -translate-y-1/2 text-stone-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} onFocus={() => setSearchOpen(true)}
              onBlur={() => setTimeout(() => setSearchOpen(false), 120)}
              placeholder={t.search} aria-label={t.search} aria-expanded={searchOpen}
              className="w-full rounded-full border border-line bg-sand ps-10 pe-4 py-2.5 text-sm" />
            {searchOpen && recent.length > 0 && (
              <div className="absolute inset-x-0 top-full z-50 mt-1 overflow-hidden rounded-2xl border border-line bg-white shadow-pop">
                <div className="flex items-center justify-between px-3 pt-2 pb-1">
                  <span className="text-[10.5px] font-black uppercase tracking-wide text-stone-400">{t.recentSearches}</span>
                  <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={clearRecent} className="text-[11px] font-bold text-pine hover:underline">{t.clearRecent}</button>
                </div>
                {recent.map((r) => (
                  <button key={r} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { setQ(r); rememberSearch(r); setSearchOpen(false); router.push("/shop?q=" + encodeURIComponent(r)); }}
                    className="flex w-full items-center gap-2 px-3 py-2 text-start text-[13px] font-semibold text-ink hover:bg-sand">
                    <Search size={13} className="text-stone-400 shrink-0" /> <span className="truncate">{r}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </form>
        {/* phone search — same behaviour, compact */}
        <form className="sm:hidden flex-1 min-w-0" onSubmit={submitSearch(q)}>
          <div className="relative">
            <Search size={13} className="absolute start-2 top-1/2 -translate-y-1/2 text-stone-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} onFocus={() => setSearchOpen(true)}
              onBlur={() => setTimeout(() => setSearchOpen(false), 120)}
              placeholder={t.search} aria-label={t.search} aria-expanded={searchOpen}
              className="w-full h-7 rounded-full border border-line bg-sand ps-7 pe-2 text-[11.5px]" />
            {searchOpen && recent.length > 0 && (
              <div className="absolute inset-x-0 top-full z-50 mt-1 overflow-hidden rounded-xl border border-line bg-white shadow-pop">
                <div className="flex items-center justify-between px-2.5 pt-1.5">
                  <span className="text-[10px] font-black uppercase tracking-wide text-stone-400">{t.recentSearches}</span>
                  <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={clearRecent} className="text-[10.5px] font-bold text-pine">{t.clearRecent}</button>
                </div>
                {recent.map((r) => (
                  <button key={r} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { setQ(r); rememberSearch(r); setSearchOpen(false); router.push("/shop?q=" + encodeURIComponent(r)); }}
                    className="flex w-full items-center gap-1.5 px-2.5 py-1.5 text-start text-[12px] font-semibold text-ink hover:bg-sand">
                    <Search size={11} className="text-stone-400 shrink-0" /> <span className="truncate">{r}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </form>
        <div className="flex items-center gap-1 sm:gap-2 ms-auto">
          <div className="relative hidden md:block">
            <button className="p-2 rounded-full hover:bg-sand inline-flex items-center gap-1 text-sm font-bold" onClick={() => setShowN(!showN)}><Globe size={18} />{lang.toUpperCase()}</button>
            {showN && <div className="absolute end-0 top-11 w-36 rounded-xl bg-white shadow-pop border border-line p-1 z-50">{LANGS.map((l) => <button key={l.code} onClick={() => { setLang(l.code as Lang); setShowN(false); }} className="block w-full text-start px-3 py-2 rounded-lg hover:bg-sand text-sm font-semibold">{l.label}</button>)}</div>}
          </div>
          {user && (
            <div className="relative">
              <button className="p-2 rounded-full hover:bg-sand relative" onClick={async () => { setOpen(false); await loadN(); setShowN(!showN); }}><Bell size={19} />{unread > 0 && <span className="absolute -top-0.5 -end-0.5 bg-clay text-white text-[10px] font-bold rounded-full px-1">{unread}</span>}</button>
              {showN && <div className="absolute end-0 top-11 w-80 max-w-[90vw] rounded-2xl bg-white shadow-pop border border-line p-3 z-50">
                <div className="flex justify-between items-center"><b className="text-sm">{t.notifications}</b>{unread > 0 && <button className="text-xs text-pine font-bold" onClick={async () => { await api("notifications:read", {}); loadN(); }}>{t.markRead}</button>}</div>
                <div className="mt-2 max-h-72 overflow-auto space-y-2">{notifs.length ? notifs.map((n) => <div key={n.id} className={"rounded-xl p-2 text-xs " + (n.read ? "bg-sand/60" : "bg-pine/5 border border-pine/20")}><b>{n.title}</b><p className="text-stone-600 mt-0.5">{n.body}</p></div>) : <p className="text-xs text-stone-400">{t.empty}</p>}</div>
              </div>}
            </div>
          )}
          <button onClick={() => setCartOpen(true)} aria-label={t.cart} className="p-1.5 sm:p-2 rounded-full hover:bg-sand relative active:scale-95 transition"><ShoppingBag size={20} />{cartCount > 0 && <span key={cartCount} className="animate-badge-pop absolute -top-0.5 -end-0.5 bg-pine text-white text-[10px] font-bold rounded-full px-1.5">{cartCount}</span>}</button>
          {user ? (
            <div className="relative">
              <button onClick={() => setOpen(!open)} className="rounded-full bg-sand px-3 py-2 text-sm font-bold inline-flex items-center gap-1.5 max-w-[150px]"><span className="truncate">{user.name.split(" ")[0]}</span></button>
              {open && <div className="absolute end-0 top-12 w-56 rounded-2xl bg-white shadow-pop border border-line p-2 z-50 text-sm">
                <p className="px-3 py-1.5 text-xs text-stone-500">{user.email}{user.role === "admin" ? " · " + (user.adminRole || "Admin") : ""}</p>
                <Link href="/orders" onClick={() => setOpen(false)} className="block px-3 py-2 rounded-lg hover:bg-sand font-semibold">{t.orders}</Link>
                <Link href="/account" onClick={() => setOpen(false)} className="block px-3 py-2 rounded-lg hover:bg-sand font-semibold">{t.dashboard}</Link>
                {user.role === "courier" && <Link href="/courier" onClick={() => setOpen(false)} className="px-3 py-2 rounded-lg hover:bg-sand font-semibold flex gap-2 items-center"><Bike size={15} />{t.courierDash}</Link>}
                {user.role === "merchant" && <Link href="/merchant" onClick={() => setOpen(false)} className="px-3 py-2 rounded-lg hover:bg-sand font-semibold flex gap-2 items-center"><LayoutDashboard size={15} />{t.merchantDash}</Link>}
                {user.role === "admin" && <Link href="/admin" onClick={() => setOpen(false)} className="px-3 py-2 rounded-lg hover:bg-sand font-semibold flex gap-2 items-center"><ShieldCheck size={15} />{t.adminDash}</Link>}
                <div className="md:hidden border-t border-line mt-1 pt-1">{LANGS.map((l) => <button key={l.code} onClick={() => setLang(l.code as Lang)} className="block w-full text-start px-3 py-2 rounded-lg hover:bg-sand font-semibold">{l.label}</button>)}</div>
                <button onClick={logout} className="block w-full text-start px-3 py-2 rounded-lg hover:bg-red-50 text-red-700 font-semibold">{t.logout2}</button>
              </div>}
            </div>
          ) : null}
        </div>
      </div>
      {/* Amazon-style sub-navbar */}
      <nav aria-label={t.allMenu} className="bg-ink text-white">
        <div className="mx-auto max-w-7xl px-2 sm:px-4 flex items-center gap-0.5 overflow-x-auto no-scrollbar text-[13px] font-semibold">
          <button onClick={() => setMenuOpen(true)} className="inline-flex items-center gap-1.5 px-3 py-2 my-0.5 rounded-lg hover:bg-white/10 active:scale-95 transition shrink-0 font-extrabold">
            <Menu size={16} /> {t.allMenu}
          </button>
          <Link href="/legal/reclamations-support" className="px-3 py-2 my-0.5 rounded-lg hover:bg-white/10 transition shrink-0">{t.navService}</Link>
          <Link href="/shop?sort=best" className="px-3 py-2 my-0.5 rounded-lg hover:bg-white/10 transition shrink-0">{t.navDeals}</Link>
          <Link href="/stores" className="px-3 py-2 my-0.5 rounded-lg hover:bg-white/10 transition shrink-0">{t.stores}</Link>
          <Link href="/sell" className="px-3 py-2 my-0.5 rounded-lg hover:bg-white/10 transition shrink-0">{t.sell}</Link>
        </div>
      </nav>
    </header>
      {menuOpen && (
        <div className="fixed inset-0 z-[70]" role="dialog" aria-modal="true" aria-label={t.allMenu}>
          <div className="absolute inset-0 bg-ink/40 animate-fade-in" onClick={() => setMenuOpen(false)} />
          <aside className={(lang === "ar" ? "animate-drawer-in" : "animate-drawer-in-rtl") + " absolute top-0 bottom-0 start-0 w-full max-w-xs bg-white shadow-pop flex flex-col overflow-hidden"}>
            <div className="bg-pine text-white px-4 py-4 flex items-center gap-3">
              <span className="grid place-items-center w-9 h-9 rounded-full bg-white/15 shrink-0"><UserRound size={18} /></span>
              <Link href={user ? "/account" : "/login"} onClick={() => setMenuOpen(false)} className="font-extrabold leading-tight hover:underline">
                {user ? user.name : t.login}
                <span className="block text-[11px] font-semibold text-white/75">{user ? t.dashboard : t.register}</span>
              </Link>
              <button onClick={() => setMenuOpen(false)} aria-label="Fermer" className="ms-auto icon-btn text-white hover:bg-white/15"><X size={18} /></button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-5">
              <nav aria-label={t.departments}>
                <h3 className="font-display text-lg font-black flex items-center gap-2"><LayoutGrid size={17} className="text-pine" /> {t.departments}</h3>
                {!menuData && <div className="mt-3 space-y-2"><div className="skeleton h-9 rounded-xl" /><div className="skeleton h-9 rounded-xl w-4/5" /><div className="skeleton h-9 rounded-xl w-3/5" /></div>}
                <ul className="mt-2 space-y-0.5">
                  {(menuData?.categories || []).map((c: any) => (
                    <li key={c.id}>
                      <Link href={"/shop?category=" + c.id} onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-2.5 rounded-xl px-2 py-2 font-bold text-sm hover:bg-sand transition">
                        {c.image ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={c.image} alt="" className="h-9 w-9 rounded-lg object-cover border border-line" /> : <span className="text-xl w-9 text-center" aria-hidden>{c.icon}</span>}
                        <span className="flex-1">{c.name[lang] || c.name.fr}</span>
                        <span className="text-[11px] text-stone-400 font-bold">{c.count}</span>
                      </Link>
                      {(c.children || []).length > 0 && (
                        <ul className="ps-11 space-y-0.5 pb-1">
                          {c.children.map((s: any) => (
                            <li key={s.id}><Link href={"/shop?category=" + s.id} onClick={() => setMenuOpen(false)} className="flex items-center justify-between rounded-lg px-2 py-1.5 text-[13px] text-stone-600 hover:bg-sand hover:text-pine transition"><span>{s.name[lang] || s.name.fr}</span><span className="text-[11px] text-stone-400 font-bold">{s.count}</span></Link></li>
                          ))}
                        </ul>
                      )}
                    </li>
                  ))}
                </ul>
              </nav>
              <div className="border-t border-line pt-4">
                <ul className="space-y-0.5 text-sm font-semibold">
                  <li><Link href="/shop" onClick={() => setMenuOpen(false)} className="flex items-center gap-2 rounded-xl px-2 py-2 hover:bg-sand">{t.shop}</Link></li>
                  <li><Link href="/stores" onClick={() => setMenuOpen(false)} className="flex items-center gap-2 rounded-xl px-2 py-2 hover:bg-sand">{t.stores}</Link></li>
                  <li><Link href="/orders" onClick={() => setMenuOpen(false)} className="flex items-center gap-2 rounded-xl px-2 py-2 hover:bg-sand">{t.orders}</Link></li>
                  <li><Link href="/sell" onClick={() => setMenuOpen(false)} className="flex items-center gap-2 rounded-xl px-2 py-2 hover:bg-sand text-clay">{t.sell}</Link></li>
                  <li><Link href="/legal" onClick={() => setMenuOpen(false)} className="flex items-center gap-2 rounded-xl px-2 py-2 hover:bg-sand">{t.legalInfo}</Link></li>
                </ul>
              </div>
              <div className="border-t border-line pt-4">
                <p className="text-xs font-bold uppercase tracking-wide text-stone-400 flex items-center gap-1.5"><Globe size={13} /> {lang === "ar" ? "اللغة" : lang === "en" ? "Language" : "Langue"}</p>
                <div className="mt-2 flex gap-1.5">
                  {LANGS.map((l) => (
                    <button key={l.code} onClick={() => setLang(l.code as Lang)} aria-pressed={lang === l.code}
                      className={"chip transition " + (lang === l.code ? "bg-pine text-white" : "bg-sand text-stone-600 hover:bg-pine/10")}>{l.label}</button>
                  ))}
                </div>
              </div>
            </div>
          </aside>
        </div>
      )}
      {cartOpen && (
        <div className="fixed inset-0 z-[70]" role="dialog" aria-modal="true" aria-label={t.cart}>
          <div className="absolute inset-0 bg-ink/40 animate-fade-in" onClick={() => setCartOpen(false)} />
          <aside className="animate-drawer-in rtl:animate-drawer-in-rtl absolute top-0 bottom-0 end-0 w-full max-w-md bg-white shadow-pop flex flex-col">
            <div className="flex items-center justify-between p-4 border-b border-line">
              <b className="font-display text-lg inline-flex items-center gap-2"><ShoppingBag size={18} className="text-pine" /> {t.cart} {cartCount > 0 && <span className="chip bg-pine/10 text-pine">{cartCount}</span>}</b>
              <button onClick={() => setCartOpen(false)} aria-label="Fermer" className="icon-btn border border-line"><X size={17} /></button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {cartBusy && !cartData && <SkeletonCard />}
              {cartData && (cartData.items || []).length === 0 && (
                <div className="py-10 text-center">
                  <p className="text-4xl" aria-hidden>🛍️</p>
                  <p className="mt-3 text-sm font-bold text-stone-600">{t.emptyCart || t.cart}</p>
                  <button onClick={() => setCartOpen(false)} className="btn-sun mt-4 px-5 py-2.5 text-sm font-black min-h-[44px]">{t.continueShopping}</button>
                </div>
              )}
              {(cartData?.groups || []).map((g: any) => (
                <div key={g.merchant?.id}>
                  <p className="mb-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                    <span className="font-bold text-stone-600">{g.merchant?.name}</span>
                    {(() => {
                      const fee = groupFee(g);
                      if (fee == null) return null;
                      return (
                        <span className={"inline-flex items-center gap-1 " + (fee === 0 ? "text-pine font-bold" : "text-stone-500")}>
                          <Truck size={12} /> {t.deliveryFee}: {fee === 0 ? t.deliveryFree : fee + " DH"}
                        </span>
                      );
                    })()}
                  </p>
                  <div className="space-y-2">
                    {g.items.map((it: any, i: number) => (
                      <div key={i} className="flex gap-2.5 rounded-2xl border border-line p-2.5 items-center">
                        {it.product?.images?.[0] ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={it.product.images[0]} alt={productName(it.product, lang)} className="h-14 w-14 rounded-xl object-cover border border-line" /> : <div className="h-14 w-14 rounded-xl bg-sand grid place-items-center text-xl">🛍️</div>}
                        <div className="flex-1 min-w-0">
                          <p className="font-bold text-sm leading-tight line-clamp-1">{productName(it.product, lang)}</p>
                          {it.variant && <p className="text-[11px] text-stone-500">{variantLabel(it.variant)}</p>}
                          <div className="mt-1 flex items-center gap-2">
                            <button aria-label="-" onClick={() => void setQty(it, Math.max(0, it.qty - 1))} className="h-6 w-6 rounded-full border border-line grid place-items-center hover:border-pine"><Minus size={12} /></button>
                            <b className="text-sm min-w-5 text-center">{it.qty}</b>
                            <button aria-label="+" onClick={() => void setQty(it, it.qty + 1)} className="h-6 w-6 rounded-full border border-line grid place-items-center hover:border-pine"><Plus size={12} /></button>
                            <button aria-label={t.remove || "Retirer"} onClick={() => void rmItem(it)} className="ms-auto text-red-600 p-1"><Trash2 size={14} /></button>
                          </div>
                        </div>
                        <b className="text-sm text-pine whitespace-nowrap">{madShort(it.unitPriceCents * it.qty)}</b>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            {cartData && (cartData.items || []).length > 0 && (
              <div className="border-t border-line p-4 space-y-2">
                <div className="flex justify-between font-bold"><span>{t.subtotal || "Sous-total"}</span><span className="text-ink text-lg font-black">{madShort(cartData.totalCents || 0)}</span></div>
                {(() => {
                  const est = (cartData?.groups || []).reduce((sum: number, g: any) => {
                    const fee = groupFee(g);
                    return sum + (fee == null ? 0 : fee * 100);
                  }, 0);
                  if (!fees) return <p className="text-[11px] text-stone-500">{t.deliveryFeeNote}</p>;
                  return (
                    <div className="flex justify-between text-[12.5px] font-semibold text-stone-600">
                      <span className="inline-flex items-center gap-1"><Truck size={13} className="text-pine" /> {t.deliveryFee}</span>
                      <span>{est === 0 ? <b className="text-pine">{t.deliveryFree}</b> : <b className="text-ink">{(est / 100).toFixed(0)} DH</b>}</span>
                    </div>
                  );
                })()}
                <p className="text-[11px] text-stone-500">{t.deliveryFeeNote}</p>
                <button onClick={() => { setCartOpen(false); router.push("/checkout"); }} className="btn-primary w-full">{t.checkout} <ArrowRight size={16} className="rtl:rotate-180" /></button>
                <Link href="/cart" onClick={() => setCartOpen(false)} className="btn-ghost w-full">{t.cart}</Link>
                <button onClick={() => setCartOpen(false)} className="w-full py-1.5 text-[12.5px] font-bold text-pine hover:underline min-h-[36px]">{t.continueShopping}</button>
              </div>
            )}
          </aside>
        </div>
      )}
    </>
  );
}
export function Footer({ initial }: { initial?: any }) {
  const { t, lang, api } = useApp();
  const [foot, setFoot] = useState<any>(initial ?? null);
  useEffect(() => { if (!initial) api("site:footer", {}, "GET").then(setFoot).catch(() => {}); }, [initial]); // eslint-disable-line
  const toTop = () => window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  const catL = (n: any) => n?.[lang] || n?.fr || "";
  // (category names are stored as {fr,en,ar}; the picker above keeps AR when present)
  return (
    <footer className="mt-16 text-white">
      <button onClick={toTop} className="w-full bg-pine2 hover:bg-pine transition text-white py-3.5 text-sm font-extrabold inline-flex items-center justify-center gap-1.5">
        <ChevronUp size={16} /> {t.backToTop}
      </button>
      <div className="bg-ink">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 py-12 grid gap-8 sm:grid-cols-2 lg:grid-cols-6">
        <div>
          <div className="flex items-center gap-2.5">
            <BrandMark size={36} />
            <p className="font-display text-2xl font-black leading-none">Catch<span className="text-gold">.</span></p>
          </div>
          <p className="mt-3 text-sm text-white/70">{t.tagline}</p>
          <p className="mt-1 text-sm text-white/70 italic">{t.mission}</p>
          <p className="mt-3 text-xs text-gold font-bold flex items-center gap-1"><Store size={13} /> {t.footerMeta}</p>
        </div>
        <div><b>{t.departments}</b><ul className="mt-3 space-y-2 text-sm text-white/70">
          <li><Link className="hover:text-gold" href="/shop">{t.allDepartments}</Link></li>
          {(foot?.categories || []).slice(0, 6).map((c: any) => (
            <li key={c.id}><Link className="hover:text-gold" href={"/shop?category=" + c.id}>{c.icon ? c.icon + " " : ""}{catL(c.name)} <span className="text-white/40 text-xs">({c.count})</span></Link></li>
          ))}
          {!foot && <li className="text-white/40">…</li>}
        </ul></div>
        <div><b>{t.popularNow}</b><ul className="mt-3 space-y-2.5 text-sm text-white/70">
          {(foot?.popular || []).slice(0, 5).map((pr: any) => (
            <li key={pr.id}><Link className="group flex items-center gap-2.5 hover:text-gold" href={"/product/" + pr.slug}>
              {pr.image ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={pr.image} alt="" loading="lazy" className="h-9 w-11 rounded-lg object-cover border border-white/15 group-hover:scale-105 transition shrink-0" /> : <span className="h-9 w-11 rounded-lg bg-white/10 grid place-items-center shrink-0" aria-hidden>🛍️</span>}
              <span className="min-w-0"><span className="block truncate max-w-[150px]">{lang === "ar" && pr.nameAr ? pr.nameAr : pr.name}</span><span className="block text-[11px] text-gold font-bold">{madShort(pr.priceCents)}</span></span>
            </Link></li>
          ))}
          {!foot && <li className="text-white/40">…</li>}
        </ul></div>
        <div><b>{t.shop}</b><ul className="mt-3 space-y-2 text-sm text-white/70"><li><Link className="hover:text-gold" href="/shop">{t.shop}</Link></li><li><Link className="hover:text-gold" href="/stores">{t.stores}</Link></li><li><Link className="hover:text-gold" href="/orders">{t.orders}</Link></li><li><Link className="hover:text-gold" href="/cart">{t.cart}</Link></li><li><Link className="hover:text-gold" href="/sell">{t.becomeSeller}</Link></li><li><Link className="hover:text-gold" href="/merchant">{t.merchantDash}</Link></li></ul></div>
        <div><b>{t.legalInfo}</b><ul className="mt-3 space-y-2 text-sm text-white/70">
          <li><Link className="hover:text-gold" href="/legal/conditions-generales">{t.termsShort}</Link></li>
          <li><Link className="hover:text-gold" href="/legal/confidentialite">{t.privacyShort}</Link></li>
          <li><Link className="hover:text-gold" href="/legal/cookies">{t.cookiesShort}</Link></li>
          <li><Link className="hover:text-gold" href="/legal/retours-remboursements">{t.returnsShort}</Link></li>
          <li><Link className="hover:text-gold" href="/legal/livraison-expedition">{t.deliveryShort}</Link></li>
          <li><Link className="hover:text-gold" href="/legal/paiement">{t.paymentShort}</Link></li>
          <li><Link className="hover:text-gold" href="/legal/conditions-marchands">{t.merchantTermsShort}</Link></li>
          <li><Link className="hover:text-gold" href="/legal/reclamations-support">{t.complaintsShort}</Link></li>
          <li><Link className="hover:text-gold" href="/legal/mentions-legales">{t.legalNoticesShort}</Link></li>
        </ul></div>
        <div><b>{t.support}</b><ul className="mt-3 space-y-2 text-sm text-white/70"><li><Link href="/sell#policies">{t.policies}</Link></li><li><a className="hover:text-gold" href="mailto:support@catch.ma">support@catch.ma</a></li><li className="text-xs text-white/50">{t.replyWithin}</li><li>{t.footerNote}</li></ul></div>
      </div>
      <div className="border-t border-white/10 py-4 text-center text-xs text-white/50">© 2026 Catch — {t.legal} · {t.about} · {t.counterfeitNotice}</div>
      </div>
    </footer>
  );
}
