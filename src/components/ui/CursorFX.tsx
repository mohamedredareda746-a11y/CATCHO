"use client";
import React, { useEffect, useRef, useState } from "react";

/**
 * Cursor interactions: a soft brand glow + a ring that lerps after the
 * pointer and expands over interactive elements. Desktop fine-pointer
 * only, disabled under prefers-reduced-motion, native cursor untouched
 * (accessibility), rAF loop stops when the pointer leaves the window.
 */
export default function CursorFX() {
  const glowRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    const fine = window.matchMedia?.("(pointer: fine)").matches;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (!fine || reduced) return;
    setEnabled(true);
    const root = document.documentElement;
    root.dataset.cursor = "on";
    const glow = glowRef.current;
    const ring = ringRef.current;
    if (!glow || !ring) return;

    let tx = window.innerWidth / 2, ty = window.innerHeight / 2;
    let gx = tx, gy = ty, rx = tx, ry = ty;
    let raf = 0;
    let running = false;
    const loop = () => {
      gx += (tx - gx) * 0.08; gy += (ty - gy) * 0.08;
      rx += (tx - rx) * 0.22; ry += (ty - ry) * 0.22;
      glow.style.transform = `translate3d(${gx}px, ${gy}px, 0)`;
      ring.style.transform = `translate3d(${rx}px, ${ry}px, 0)`;
      if (running) raf = requestAnimationFrame(loop);
    };
    const start = () => { if (!running) { running = true; raf = requestAnimationFrame(loop); } };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      tx = e.clientX; ty = e.clientY;
      start();
      const t = e.target as HTMLElement | null;
      const interactive = !!t?.closest?.("a, button, input, select, textarea, label, [data-cursor], [role='button']");
      ring.classList.toggle("is-hover", interactive);
    };
    const onLeave = () => { running = false; cancelAnimationFrame(raf); };
    window.addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    return () => {
      running = false;
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      delete root.dataset.cursor;
    };
  }, []);

  if (!enabled) return null;
  return (
    <>
      <div ref={glowRef} className="cursor-glow" aria-hidden="true" />
      <div ref={ringRef} className="cursor-ringfx" aria-hidden="true" />
    </>
  );
}
