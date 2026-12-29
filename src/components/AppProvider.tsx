"use client";
import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { DICTS, type Dict, type Lang } from "@/lib/i18n";

export interface PubUser { id: string; name: string; email: string; phone?: string; city?: string; role: string; adminRole?: string; permissions?: string[]; merchantId?: string; status: string; }
interface Ctx { lang: Lang; setLang: (l: Lang) => void; t: Dict; user: PubUser | null; setUser: (u: PubUser | null) => void; cartCount: number; refreshCart: () => Promise<void>; refreshUser: () => Promise<void>; api: (action: string, body?: any, method?: string) => Promise<any>; toast: (msg: string, kind?: "ok" | "err") => void; openCart: () => void; cartNonce: number; }
const C = createContext<Ctx>(null as any);
export const useApp = () => useContext(C);

export function AppProvider({ children, initialLang }: { children: React.ReactNode; initialLang?: Lang }) {
  // SSR passes the catch_lang cookie language so server HTML and the first
  // client render ALWAYS agree (previously localStorage-only init caused
  // mixed FR/EN pages after hydration).
  const [lang, setLangState] = useState<Lang>(initialLang ?? "ar");
  const [user, setUser] = useState<PubUser | null>(null);
  const [cartCount, setCartCount] = useState(0);
  const [toasts, setToasts] = useState<{ id: number; msg: string; kind: "ok" | "err" }[]>([]);
  const [cartNonce, setCartNonce] = useState(0);
  const toast = useCallback((msg: string, kind: "ok" | "err" = "ok") => {
    const id = Date.now() + Math.random();
    setToasts((arr) => [...arr.slice(-2), { id, msg, kind }]);
    setTimeout(() => setToasts((arr) => arr.filter((x) => x.id !== id)), 3400);
  }, []);
  const openCart = useCallback(() => setCartNonce((n) => n + 1), []);

  const api = useCallback(async (action: string, body: any = {}, method = "POST") => {
    const res = method === "GET"
      ? await fetch("/api?action=" + encodeURIComponent(action) + "&" + new URLSearchParams(Object.entries(body).map(([k, v]) => [k, String(v ?? "")])).toString(), { cache: "no-store" })
      : await fetch("/api", { method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, ...body }) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Erreur réseau");
    return data;
  }, []);

  const refreshCart = useCallback(async () => {
    try { const d = await api("cart:get", {}, "GET"); setCartCount((d.items || []).reduce((s: number, i: any) => s + i.qty, 0)); } catch {}
  }, [api]);
  const refreshUser = useCallback(async () => {
    try { const d = await api("me", {}, "GET"); setUser(d.user); } catch {}
  }, [api]);

  useEffect(() => {
    // Cookie (set by setLang / SSR) is authoritative. localStorage is only a
    // legacy fallback when no cookie exists yet — then persist it as cookie.
    const cookieLang = document.cookie.match(/(?:^|;\s*)catch_lang=(fr|en|ar)\b/)?.[1];
    if (!cookieLang) {
      // No cookie yet: honour a previously stored choice, otherwise keep the
      // server-rendered language (Arabic by default) untouched.
      const stored = localStorage.getItem("catch_lang");
      const saved: Lang = stored === "fr" || stored === "en" || stored === "ar" ? stored : (initialLang ?? "ar");
      setLangState(saved);
      document.cookie = "catch_lang=" + saved + "; path=/; max-age=31536000";
    }
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    refreshUser(); refreshCart();
  }, [refreshCart, refreshUser]); // eslint-disable-line react-hooks/exhaustive-deps

  const setLang = (l: Lang) => {
    setLangState(l); localStorage.setItem("catch_lang", l);
    document.cookie = "catch_lang=" + l + "; path=/; max-age=31536000";
    document.documentElement.lang = l; document.documentElement.dir = l === "ar" ? "rtl" : "ltr";
  };

  return (
    <C.Provider value={{ lang, setLang, t: DICTS[lang], user, setUser, cartCount, refreshCart, refreshUser, api, toast, openCart, cartNonce }}>
      {children}
      <div className="fixed bottom-4 inset-x-0 z-[90] flex flex-col items-center gap-2 pointer-events-none px-4" aria-live="polite">
        {toasts.map((x) => (
          <p key={x.id} className={"animate-toast-in pointer-events-auto max-w-md w-auto rounded-full px-4 py-2.5 text-sm font-bold shadow-pop border " + (x.kind === "ok" ? "bg-pine text-white border-pine" : "bg-red-600 text-white border-red-700")}>{x.msg}</p>
        ))}
      </div>
    </C.Provider>
  );
}
