import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { SmartImage } from "./SmartImage";
import { madShort } from "@/lib/logic";

export interface ShowcaseItem { href: string; image: string; name: string; priceCents?: number; alt?: string }

/**
 * Media showcase (§6): full-width band of REAL catalog imagery in an
 * auto-scrolling marquee (pauses on hover/focus; static scrollable row
 * under reduced-motion). Items are duplicated for a seamless loop.
 */
export function MediaShowcase({ items, title, subtitle, ctaLabel, ctaHref }: { items: ShowcaseItem[]; title: string; subtitle?: string; ctaLabel?: string; ctaHref?: string }) {
  if (items.length < 3) return null;
  const row = (hidden: boolean) => (
    <div className="flex gap-3 pe-3 shrink-0" aria-hidden={hidden || undefined}>
      {items.map((it, i) => (
        <Link key={i} href={it.href} tabIndex={hidden ? -1 : undefined}
          className="group relative w-60 sm:w-72 shrink-0 overflow-hidden rounded-2xl border border-white/15 bg-ink shadow-card card-shine focus-visible:ring-2 focus-visible:ring-gold">
          <div className="aspect-[16/10] overflow-hidden">
            <SmartImage src={it.image} alt={hidden ? "" : (it.alt || it.name)} fill sizes="288px" className="object-cover transition duration-700 ease-out group-hover:scale-110" />
          </div>
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink/85 via-ink/40 to-transparent p-3 pt-8">
            <p className="text-white font-bold text-sm leading-tight line-clamp-1">{it.name}</p>
            {it.priceCents != null && <p className="text-gold text-xs font-extrabold mt-0.5">{madShort(it.priceCents)}</p>}
          </div>
        </Link>
      ))}
    </div>
  );
  return (
    <section aria-label={title} className="relative overflow-hidden rounded-[2rem] bg-ink text-white shadow-card">
      {/* ambient glows (static, cheap) */}
      <div aria-hidden className="absolute -top-24 -start-24 h-64 w-64 rounded-full bg-pine2/40 blur-3xl" />
      <div aria-hidden className="absolute -bottom-28 -end-16 h-72 w-72 rounded-full bg-gold/25 blur-3xl" />
      <div className="relative p-5 sm:p-8 pb-0 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl sm:text-3xl font-black">{title}</h2>
          {subtitle && <p className="text-white/70 text-sm mt-1 max-w-xl">{subtitle}</p>}
        </div>
        {ctaLabel && ctaHref && (
          <Link href={ctaHref} className="text-sm font-bold text-gold inline-flex items-center gap-1 hover:gap-2 transition-all">
            {ctaLabel} <ArrowRight size={15} className="rtl:rotate-180" />
          </Link>
        )}
      </div>
      <div className="marquee-wrap relative mt-5 pb-6 sm:pb-8" dir="ltr">
        <div className="marquee-track flex w-max motion-reduce:overflow-x-auto">
          {row(false)}
          {row(true)}
        </div>
        <div aria-hidden className="pointer-events-none absolute inset-y-0 start-0 w-10 sm:w-16 bg-gradient-to-r from-ink to-transparent" />
        <div aria-hidden className="pointer-events-none absolute inset-y-0 end-0 w-10 sm:w-16 bg-gradient-to-l from-ink to-transparent" />
      </div>
    </section>
  );
}

/** Section transition divider: soft wave in the section's own tone,
 *  easing the eye between bands. Fill via text-* color class. */
export function SectionDivider({ className = "text-sand", flip = false }: { className?: string; flip?: boolean }) {
  return (
    <div aria-hidden="true" className="overflow-hidden leading-[0] -mb-px">
      <svg viewBox="0 0 1440 64" preserveAspectRatio="none" className={"block h-8 sm:h-12 w-full " + className + (flip ? " rotate-180" : "")}>
        <path fill="currentColor" d="M0,32 C240,64 480,0 720,24 C960,48 1200,16 1440,40 L1440,64 L0,64 Z" />
      </svg>
    </div>
  );
}
