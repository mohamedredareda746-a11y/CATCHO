"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Image with graceful fallback: if the source fails (dead link, blocked
 * host), swap to a known-good fallback photo instead of leaving a blank
 * tile. Also checks on mount, because an <img> can fail before hydration
 * attaches onError.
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
  const ref = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const img = ref.current;
    if (img && img.complete && img.naturalWidth === 0 && s !== fallback) setS(fallback);
  }, [s, fallback]);
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={ref}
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
