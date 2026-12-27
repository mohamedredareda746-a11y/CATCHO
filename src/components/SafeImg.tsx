"use client";

import { useState } from "react";

/**
 * Plain <img> (absolutely positioned to fill its relative parent) with a
 * graceful fallback: if the source fails to load, swap to a known-good
 * fallback photo instead of leaving a broken tile.
 */
export function SafeImg({
  src,
  alt = "",
  fallback,
  className = "",
  eager = false,
}: {
  src: string;
  alt?: string;
  fallback: string;
  className?: string;
  eager?: boolean;
}) {
  const [s, setS] = useState(src);
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={s}
      alt={alt}
      loading={eager ? "eager" : "lazy"}
      onError={() => {
        if (s !== fallback) setS(fallback);
      }}
      className={className + " absolute inset-0 h-full w-full object-cover"}
    />
  );
}
