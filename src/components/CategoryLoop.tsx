"use client";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { SafeImg } from "@/components/SafeImg";

export type LoopItem = {
  id: string;
  href: string;
  name: string;
  count: number;
  img?: string;
  fallback: string;
  icon?: string;
};

/**
 * Category strip that advances one card to the LEFT every 5 seconds.
 * The list is rendered twice so the wrap-around at the halfway point is
 * invisible (scrollLeft is shifted back by exactly one copy). Motion is
 * skipped entirely under prefers-reduced-motion, and the duplicate copy is
 * hidden from assistive tech / keyboard order.
 */
export function CategoryLoop({ items, resultLabel }: { items: LoopItem[]; resultLabel: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || items.length === 0) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => {
      const cards = el.querySelectorAll<HTMLElement>("[data-card]");
      const first = cards[0];
      const dupFirst = cards[items.length];
      const box = el.getBoundingClientRect();
      const gap = parseFloat(getComputedStyle(el).columnGap || "12") || 12;
      const step = (first ? first.getBoundingClientRect().width : 0) + gap;
      // exact offset where the second copy starts (list is rendered twice)
      const half = dupFirst ? dupFirst.getBoundingClientRect().left - box.left + el.scrollLeft : el.scrollWidth / 2;
      if (half > 0 && el.scrollLeft >= half - 2) el.scrollLeft -= half; // seamless wrap, no visible jump
      el.scrollBy({ left: step || 220, behavior: "smooth" });
    }, 5000);
    return () => window.clearInterval(timer);
  }, [items.length]);

  const row = [...items, ...items];

  return (
    <div
      ref={ref}
      className="flex gap-3 lg:gap-4 overflow-x-auto no-scrollbar snap-x pb-1 -mx-3 px-3 sm:mx-0 sm:px-0"
    >
      {row.map((it, i) => {
        const dup = i >= items.length;
        return (
          <Link
            key={it.id + "-" + i}
            href={it.href}
            data-card=""
            aria-hidden={dup || undefined}
            tabIndex={dup ? -1 : undefined}
            className="relative shrink-0 snap-start w-full sm:w-[46%] lg:w-[calc((100%-4rem)/5)] h-[380px] sm:h-[420px] lg:h-[26rem] rounded-3xl overflow-hidden bg-sand border border-line shadow-card focus-visible:ring-2 focus-visible:ring-pine"
          >
            {it.img ? (
              <SafeImg src={it.img} alt={dup ? "" : it.name} fallback={it.fallback} />
            ) : (
              <span className="absolute inset-0 grid place-items-center text-6xl bg-gradient-to-br from-sand to-pine/15">{it.icon || "✦"}</span>
            )}
            <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink/85 via-ink/35 to-transparent p-5 pt-16">
              <span className="block text-white font-display font-black text-2xl sm:text-3xl leading-tight drop-shadow">{it.name}</span>
              <span className="block text-sm font-medium text-white/85 mt-1">{it.count} · {resultLabel}</span>
            </span>
          </Link>
        );
      })}
    </div>
  );
}
