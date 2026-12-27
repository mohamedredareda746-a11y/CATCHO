"use client";
import * as React from "react";
import { CheckCircle2, X, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";

interface ToastItem { id: string; title: string; description?: string; variant: "default" | "destructive"; }
const ToastCtx = React.createContext<{ toast: (t: Omit<ToastItem, "id" | "variant"> & Partial<Pick<ToastItem, "variant">>) => void }>(null as never);
export const useToast = () => React.useContext(ToastCtx);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = React.useState<ToastItem[]>([]);
  const toast = React.useCallback((t: Omit<ToastItem, "id" | "variant"> & Partial<Pick<ToastItem, "variant">>) => {
    const id = Math.random().toString(36).slice(2);
    setItems((cur) => [...cur, { ...t, id, variant: t.variant ?? "default" }]);
    setTimeout(() => setItems((cur) => cur.filter((x) => x.id !== id)), 4500);
  }, []);
  return (
    <ToastCtx.Provider value={{ toast }}>
      {children}
      <div className="pointer-events-none fixed bottom-4 end-4 z-[60] flex w-[min(92vw,360px)] flex-col gap-2" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className={cn("pointer-events-auto flex items-start gap-2 rounded-2xl border p-3 shadow-pop animate-toast-in", t.variant === "destructive" ? "border-red-200 bg-red-50 text-red-900" : "border-line bg-white text-ink")}>
            {t.variant === "destructive" ? <XCircle className="mt-0.5 shrink-0 text-red-600" size={18} /> : <CheckCircle2 className="mt-0.5 shrink-0 text-pine" size={18} />}
            <div className="flex-1 text-sm"><b>{t.title}</b>{t.description && <p className="text-xs opacity-80">{t.description}</p>}</div>
            <button onClick={() => setItems((cur) => cur.filter((x) => x.id !== t.id))} aria-label="Close" className="opacity-60 hover:opacity-100"><X size={15} /></button>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}
