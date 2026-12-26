"use client";
import * as React from "react";
import { AlertTriangle, Inbox, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "./button";

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("animate-pulse rounded-xl bg-sand", className)} />;
}

export function LoadingState({ label = "…" }: { label?: string }) {
  return (
    <div role="status" className="flex flex-col items-center gap-2 py-16 text-stone-500">
      <Loader2 className="animate-spin text-pine" size={28} />
      <p className="text-sm font-semibold">{label}</p>
    </div>
  );
}

export function EmptyState({ icon = "🛒", title, description, action }: { icon?: string; title: string; description?: string; action?: React.ReactNode }) {
  return (
    <div className="rounded-3xl border border-dashed border-line bg-white/60 px-6 py-12 text-center">
      <span className="text-4xl" aria-hidden>{icon}</span>
      <p className="mt-3 font-display text-xl font-black">{title}</p>
      {description && <p className="mx-auto mt-1 max-w-sm text-sm text-stone-500">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="rounded-3xl border border-red-200 bg-red-50 px-6 py-8 text-center">
      <AlertTriangle className="mx-auto text-red-600" size={28} />
      <p className="mt-2 font-bold text-red-800">{message}</p>
      {onRetry && (
        <Button variant="outline" size="sm" className="mt-3" onClick={onRetry}>
          Réessayer / Retry
        </Button>
      )}
    </div>
  );
}

export function FormError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">
      {message}
    </p>
  );
}

export { Inbox };
