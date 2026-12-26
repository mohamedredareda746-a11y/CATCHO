"use client";
import React, { useEffect, useRef, useState } from "react";

/** Scroll-triggered gentle fade-up. Respects prefers-reduced-motion via CSS. */
export function Reveal({ children, delay = 0, className }: { children: React.ReactNode; delay?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") { setVisible(true); return; }
    const io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { setVisible(true); io.disconnect(); } }, { threshold: 0.08 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <div ref={ref} className={"reveal " + (visible ? "is-visible " : "") + (className || "")} style={{ transitionDelay: delay + "ms" }}>{children}</div>;
}

/** Animated number counter (eased, reduced-motion aware). */
export function CountUp({ value, suffix = "", decimals = 0 }: { value: number; suffix?: string; decimals?: number }) {
  const [display, setDisplay] = useState(0);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const reduced = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduced) { setDisplay(value); return; }
    let raf = 0; const t0 = performance.now(); const dur = 750;
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / dur);
      const eased = 1 - Math.pow(1 - p, 3);
      setDisplay(value * eased);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  const txt = decimals ? display.toFixed(decimals).replace(".", ",") : String(Math.round(display));
  return <span ref={ref}>{txt}{suffix}</span>;
}

export function SkeletonCard() {
  return (
    <div className="rounded-2xl bg-white border border-line p-3 space-y-3" aria-hidden="true">
      <div className="skeleton aspect-[4/3] w-full" />
      <div className="skeleton h-4 w-4/5" />
      <div className="skeleton h-3 w-2/5" />
      <div className="skeleton h-8 w-2/3" />
    </div>
  );
}
export function SkeletonGrid({ n = 8 }: { n?: number }) {
  return <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">{Array.from({ length: n }).map((_, i) => <SkeletonCard key={i} />)}</div>;
}
