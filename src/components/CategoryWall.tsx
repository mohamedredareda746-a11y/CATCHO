import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { SafeImg } from "@/components/SafeImg";
import type { GalleryGroup } from "@/lib/homeGallery";

/**
 * Homepage category wall — 15 big cards (5 per row × 3 rows on desktop).
 *
 * Each big card holds ONE category title plus four small cards. The text of a
 * small card always sits UNDER its picture (small kicker + big title), never on
 * top of the photo, and each picture keeps its own measured background colour so
 * the four photos of a card share one palette.
 */
export function CategoryWall({ groups, fallback }: { groups: GalleryGroup[]; fallback: string }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3 sm:gap-4">
      {groups.map((g) => (
        <article key={g.id} className="rounded-3xl bg-white border border-line shadow-card p-3 sm:p-4 flex flex-col">
          <Link
            href={g.href}
            className="group flex items-start justify-between gap-1.5 rounded-xl focus-visible:ring-2 focus-visible:ring-pine"
          >
            <h3 className="font-display font-black text-[19px] sm:text-xl leading-tight text-ink line-clamp-2">{g.title}</h3>
            <ArrowRight size={15} aria-hidden className="mt-1 shrink-0 text-pine rtl:rotate-180" />
          </Link>

          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-x-2.5 gap-y-4 sm:gap-y-3">
            {g.tiles.map((t) => (
              <Link key={t.href + t.img} href={t.href} className="block min-w-0 rounded-xl focus-visible:ring-2 focus-visible:ring-pine">
                <span
                  className="relative block aspect-[4/3] sm:aspect-square rounded-xl overflow-hidden border border-line/60"
                  style={{ backgroundColor: t.bg }}
                >
                  <SafeImg src={t.img} fallback={fallback} className="" />
                </span>
                <span className="mt-1 block truncate text-[11px] font-normal uppercase tracking-wider text-stone-400">{t.kicker}</span>
                <span className="block text-[15px] sm:text-[13px] font-bold leading-snug text-ink line-clamp-2">{t.title}</span>
              </Link>
            ))}
          </div>
        </article>
      ))}
    </div>
  );
}
