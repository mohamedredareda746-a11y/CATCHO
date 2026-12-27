"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Image renderer: plain <img> so the browser loads the asset directly.
 * (The Next.js optimizer fetches server-side, which needs egress to the
 * image host — unavailable in some environments, causing broken tiles.)
 * If a source fails, we swap to a local placeholder photo — including
 * failures that happen before hydration (checked on mount).
 */
const FALLBACK_IMG = "/img/categories/electronique.jpg";

export function SmartImage({
  src,
  alt,
  fill = false,
  priority = false,
  className = "",
}: {
  src: string;
  alt: string;
  fill?: boolean;
  sizes?: string;
  priority?: boolean;
  className?: string;
}) {
  const [s, setS] = useState(src);
  const ref = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const img = ref.current;
    if (img && img.complete && img.naturalWidth === 0 && s !== FALLBACK_IMG) setS(FALLBACK_IMG);
  }, [s]);
  const onErr = () => {
    if (s !== FALLBACK_IMG) setS(FALLBACK_IMG);
  };
  if (fill) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img ref={ref} src={s} alt={alt} loading={priority ? "eager" : "lazy"} onError={onErr} className={className + " absolute inset-0 h-full w-full object-cover"} />;
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img ref={ref} src={s} alt={alt} width={900} height={675} loading={priority ? "eager" : "lazy"} onError={onErr} className={className} />;
}
