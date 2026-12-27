"use client";
import React, { useEffect, useRef, useState } from "react";

export type RevealVariant = "up" | "down" | "left" | "right" | "scale" | "blur";

const reducedMotion = () =>
  typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const finePointer = () =>
  typeof window !== "undefined" && !!window.matchMedia?.("(pointer: fine)").matches;

/** Scroll-triggered entrance. Variants: up/down/left/right/scale/blur.
 *  Respects prefers-reduced-motion via CSS (elements shown immediately there). */
export function Reveal({ children, delay = 0, className, variant = "up" }: { children: React.ReactNode; delay?: number; className?: string; variant?: RevealVariant }) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") { setVisible(true); return; }
    const io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { setVisible(true); io.disconnect(); } }, { threshold: 0.08, rootMargin: "0px 0px -6% 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <div ref={ref} data-variant={variant} className={"reveal " + (visible ? "is-visible " : "") + (className || "")} style={{ transitionDelay: delay + "ms" }}>{children}</div>;
}

/** Staggers direct children entrances (each wrapped in a Reveal with incremental delay). */
export function Stagger({ children, className, variant = "up", step = 70 }: { children: React.ReactNode; className?: string; variant?: RevealVariant; step?: number }) {
  const items = React.Children.toArray(children);
  return (
    <div className={className}>
      {items.map((child, i) => (
        <Reveal key={i} variant={variant} delay={Math.min(i * step, 560)} className="h-full">{child}</Reveal>
      ))}
    </div>
  );
}

/**
 * Parallax: translates the wrapped content vertically as it crosses the
 * viewport (sets --py, consumed by .parallax-inner). rAF-throttled passive
 * scroll listener, skips off-screen frames, disabled under reduced-motion.
 * speed ~0.12 subtle · 0.3 stronger. Keep content scaled (>1) to hide edges.
 */
export function Parallax({ children, speed = 0.15, className }: { children: React.ReactNode; speed?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || reducedMotion()) return;
    let raf = 0;
    let ticking = false;
    const update = () => {
      ticking = false;
      const host = el.parentElement;
      if (!host) return;
      const r = host.getBoundingClientRect();
      const vh = window.innerHeight || 1;
      if (r.bottom < -80 || r.top > vh + 80) return; // off-screen: skip work
      const progress = (r.top + r.height / 2 - vh / 2) / vh; // ~[-.5,.5] across viewport
      el.style.setProperty("--py", (-progress * speed * 300).toFixed(1) + "px");
    };
    const onScroll = () => { if (!ticking) { ticking = true; raf = requestAnimationFrame(update); } };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => { cancelAnimationFrame(raf); window.removeEventListener("scroll", onScroll); window.removeEventListener("resize", onScroll); };
  }, [speed]);
  return <div ref={ref} className={"parallax-inner " + (className || "")}>{children}</div>;
}

/** Magnetic hover (micro-interaction): element eases toward the cursor.
 *  Mouse-only, subtle (strength .25), disabled under reduced-motion. */
export function Magnetic({ children, strength = 0.22, className }: { children: React.ReactNode; strength?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || reducedMotion() || !finePointer()) return;
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const r = el.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2);
      const dy = e.clientY - (r.top + r.height / 2);
      el.style.transition = "transform .18s ease-out";
      el.style.transform = `translate(${(dx * strength).toFixed(1)}px, ${(dy * strength).toFixed(1)}px)`;
    };
    const leave = () => { el.style.transition = "transform .35s cubic-bezier(.22,1,.36,1)"; el.style.transform = ""; };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    return () => { el.removeEventListener("pointermove", move); el.removeEventListener("pointerleave", leave); };
  }, [strength]);
  return <div ref={ref} className={"inline-block will-change-transform " + (className || "")}>{children}</div>;
}

/** Subtle 3D tilt on hover (showcase cards). Mouse-only, reduced-motion safe. */
export function Tilt({ children, max = 6, className }: { children: React.ReactNode; max?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || reducedMotion() || !finePointer()) return;
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const r = el.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width - 0.5;
      const py = (e.clientY - r.top) / r.height - 0.5;
      el.style.transition = "transform .12s ease-out";
      el.style.transform = `perspective(900px) rotateX(${(-py * max).toFixed(2)}deg) rotateY(${(px * max).toFixed(2)}deg)`;
      el.style.setProperty("--mx", ((px + 0.5) * 100).toFixed(1) + "%");
      el.style.setProperty("--my", ((py + 0.5) * 100).toFixed(1) + "%");
    };
    const leave = () => { el.style.transition = "transform .45s cubic-bezier(.22,1,.36,1)"; el.style.transform = ""; };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    return () => { el.removeEventListener("pointermove", move); el.removeEventListener("pointerleave", leave); };
  }, [max]);
  return <div ref={ref} className={"spotlight will-change-transform " + (className || "")}>{children}</div>;
}

/** Thin scroll-progress bar (gold gradient), transform-only, rAF-throttled. */
export function ScrollProgress() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || reducedMotion()) return;
    let raf = 0;
    let ticking = false;
    const update = () => {
      ticking = false;
      const h = document.documentElement;
      const max = h.scrollHeight - h.clientHeight;
      const p = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      el.style.transform = `scaleX(${p})`;
    };
    const onScroll = () => { if (!ticking) { ticking = true; raf = requestAnimationFrame(update); } };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => { cancelAnimationFrame(raf); window.removeEventListener("scroll", onScroll); window.removeEventListener("resize", onScroll); };
  }, []);
  return <div ref={ref} aria-hidden="true" className="fixed top-0 inset-x-0 h-[3px] z-[60] origin-left rtl:origin-right bg-gradient-to-r from-pine via-pine2 to-gold" style={{ transform: "scaleX(0)" }} />;
}

/** Animated number counter (eased, reduced-motion aware). */
export function CountUp({ value, suffix = "", decimals = 0 }: { value: number; suffix?: string; decimals?: number }) {
  const [display, setDisplay] = useState(0);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (reducedMotion()) { setDisplay(value); return; }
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
