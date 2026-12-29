import Link from "next/link";
import { cookies } from "next/headers";
import { ChevronLeft, ChevronRight, SlidersHorizontal, LayoutGrid, Star, X } from "lucide-react";
import { loadDB } from "@/lib/db";
import { catName } from "@/lib/server";
import { DICTS, isLang } from "@/lib/i18n";
import { queryCatalog, type CatalogQuery } from "@/lib/catalogQuery";
import { ProductRow } from "@/components/ProductRow";
import { madShort, sellerTypeLabel, inputCls } from "@/lib/logic";
import { CityCookie } from "@/components/CityCookie";
import { cleanBrandName } from "@/lib/displayText";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 12;

export async function generateMetadata({ searchParams }: { searchParams: Record<string, string | undefined> }) {
  const lang = isLang(cookies().get("catch_lang")?.value);
  const t = DICTS[lang];
  const crumb = searchParams.q ? ` — «${searchParams.q}»` : "";
  return {
    title: `${t.shop}${crumb} | Catch Tanger`,
    description: t.tagline + " " + (searchParams.q ? `«${searchParams.q}»` : t.categories),
    alternates: { canonical: "/shop" },
  };
}

function pageUrl(params: Record<string, string | undefined>, page: number): string {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v && k !== "page") qs.set(k, v);
  if (page > 1) qs.set("page", String(page));
  const s = qs.toString();
  return "/shop" + (s ? "?" + s : "");
}

export default async function Shop({ searchParams }: { searchParams: Record<string, string | undefined> }) {
  const lang = isLang(cookies().get("catch_lang")?.value);
  const t = DICTS[lang];
  const nearbyCity = cookies().get("catch_city")?.value ? decodeURIComponent(cookies().get("catch_city")!.value) : "Tanger";

  // A category card sends ?category=…&q=<category name>&src=cat: the clicked word is
  // display-only (it fills the search field), the listing shows the whole category.
  const cardClick = searchParams.src === "cat";
  const query: CatalogQuery = {
    q: cardClick ? undefined : searchParams.q || undefined,
    categoryId: searchParams.category || undefined,
    brand: searchParams.brand || undefined,
    storeId: searchParams.store || undefined,
    sellerType: searchParams.type || undefined,
    city: searchParams.city || undefined,
    district: searchParams.district || undefined,
    minCents: searchParams.min ? Math.round(parseFloat(searchParams.min) * 100) : undefined,
    maxCents: searchParams.max ? Math.round(parseFloat(searchParams.max) * 100) : undefined,
    onlyAvailable: searchParams.avail === "1",
    minRating: searchParams.rating ? Math.min(5, Math.max(1, parseFloat(searchParams.rating) || 0)) || undefined : undefined,
    sort: (["relevance", "priceAsc", "priceDesc", "newest", "best"].includes(searchParams.sort || "") ? searchParams.sort : "relevance") as CatalogQuery["sort"],
    page: parseInt(searchParams.page || "1"),
    pageSize: PAGE_SIZE,
    nearbyCity,
  };
  const r = await queryCatalog(query);

  const types = ["physical_store", "online_brand", "manufacturer", "authorized_distributor", "producer_creator"];

  const pageWindow = [...new Set([1, r.page - 1, r.page, r.page + 1, r.totalPages].filter((n) => n >= 1 && n <= r.totalPages))].sort((a, b) => a - b);

  // Amazon-style department navigation (real counts from the live catalog)
  const shopDb = loadDB();
  const verifiedActive = new Set(shopDb.merchants.filter((m) => m.status === "active" && m.verificationStatus === "verified").map((m) => m.id));
  const activeProds = shopDb.products.filter((x) => x.status === "active" && verifiedActive.has(x.merchantId));
  const countOf = (cid: string) => activeProds.filter((x) => x.categoryId === cid).length;
  // Delivery estimate + free-delivery threshold, computed on the server so the
  // client rows render the exact same date during hydration.
  const freeAboveCents = Number((shopDb as any).settings?.freeDeliveryAboveCents) || 0;
  const localeOf = { fr: "fr-MA", en: "en-GB", ar: "ar-MA" } as const;
  const etaFor = (merchantCity?: string) => {
    const d = new Date();
    d.setDate(d.getDate() + (merchantCity && merchantCity === nearbyCity ? 2 : 4));
    return new Intl.DateTimeFormat(localeOf[lang], { weekday: "short", day: "numeric", month: "short" }).format(d);
  };
  const parents = shopDb.categories.filter((c) => !c.parentId && c.active !== false);
  const currentCat = searchParams.category || "";
  const deptUrl = (cid: string) => pageUrl({ ...searchParams, category: cid }, 1);
  const ratingUrl = (v: string) => pageUrl({ ...searchParams, rating: v }, 1);
  const priceUrl = (min: string, max: string) => pageUrl({ ...searchParams, min, max }, 1);
  const deptNav = (
    <nav aria-label={t.departments} className="mb-6">
      <h3 className="font-display font-black text-base flex items-center gap-2"><LayoutGrid size={18} className="text-pine" /> {t.departments}</h3>
      <ul className="mt-2 space-y-0.5 text-sm">
        <li>
          <Link href={deptUrl("")} aria-current={!currentCat ? "true" : undefined}
            className={"flex items-center justify-between rounded-lg px-2.5 py-1.5 transition " + (!currentCat ? "bg-pine/10 text-pine font-extrabold" : "hover:bg-sand font-semibold")}>
            <span>{t.allDepartments}</span><span className="text-[11px] text-stone-400 font-bold">{activeProds.length}</span>
          </Link>
        </li>
        {parents.map((c) => {
          const children = shopDb.categories.filter((s) => s.parentId === c.id && s.active !== false);
          const scope = countOf(c.id) + children.reduce((a, s) => a + countOf(s.id), 0);
          if (!scope) return null;
          const branchActive = currentCat === c.id || children.some((s) => s.id === currentCat);
          return (
            <li key={c.id}>
              <Link href={deptUrl(c.id)} aria-current={currentCat === c.id ? "true" : undefined}
                className={"flex items-center justify-between rounded-lg px-2.5 py-1.5 transition " + (branchActive ? "bg-pine/10 text-pine font-extrabold" : "hover:bg-sand font-semibold")}>
                <span>{c.icon ? c.icon + " " : ""}{catName(c.name, lang)}</span>
                <span className="text-[11px] text-stone-400 font-bold">{scope}</span>
              </Link>
              {children.length > 0 && (
                <ul className="ps-4 mt-0.5 space-y-0.5">
                  {children.map((s) => (
                    <li key={s.id}>
                      <Link href={deptUrl(s.id)} aria-current={currentCat === s.id ? "true" : undefined}
                        className={"flex items-center justify-between rounded-lg px-2.5 py-1.5 transition text-[13px] " + (currentCat === s.id ? "text-pine font-extrabold" : "text-stone-600 hover:bg-sand hover:text-pine")}>
                        <span>{catName(s.name, lang)}</span><span className="text-[11px] text-stone-400 font-bold">{countOf(s.id)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
      <div className="mt-5">
        <h4 className="text-xs font-bold uppercase tracking-wide text-stone-500 flex items-center gap-1.5"><Star size={13} className="text-gold fill-gold" /> {t.customerReviews}</h4>
        <div className="mt-1.5 space-y-0.5">
          {[4, 3].map((rv) => (
            <Link key={rv} href={ratingUrl(String(rv))} aria-current={searchParams.rating === String(rv) ? "true" : undefined}
              className={"flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm transition " + (searchParams.rating === String(rv) ? "bg-pine/10 text-pine font-extrabold" : "hover:bg-sand font-semibold")}>
              <span className="text-gold tracking-tight" aria-hidden>{"★".repeat(rv)}{"☆".repeat(5 - rv)}</span>
              <span>&amp; {lang === "ar" ? "أكثر" : lang === "en" ? "up" : "plus"}</span>
            </Link>
          ))}
          {searchParams.rating && <Link href={ratingUrl("")} className="block px-2.5 py-1 text-xs font-bold text-clay">{t.resetFilters}</Link>}
        </div>
      </div>
      <div className="mt-5">
        <h4 className="text-xs font-bold uppercase tracking-wide text-stone-500">{lang === "ar" ? "السعر" : lang === "en" ? "Price" : "Prix"}</h4>
        <div className="mt-1.5 space-y-0.5 text-sm">
          {[["", "100"], ["100", "300"], ["300", "1000"], ["1000", ""]].map(([mn, mx]) => {
            const active = (searchParams.min || "") === mn && (searchParams.max || "") === mx && (!!mn || !!mx);
            return (
              <Link key={mn + "-" + mx} href={priceUrl(mn, mx)} aria-current={active ? "true" : undefined}
                className={"block rounded-lg px-2.5 py-1.5 transition " + (active ? "bg-pine/10 text-pine font-extrabold" : "hover:bg-sand font-semibold")}>
                {mn ? madShort(parseInt(mn) * 100) : "0"} — {mx ? madShort(parseInt(mx) * 100) : "+"}
              </Link>
            );
          })}
        </div>
      </div>
    </nav>
  );

  const filtersForm = (
    <form method="GET" action="/shop" className="space-y-3">
      <div><label className="text-xs font-bold uppercase text-stone-500" htmlFor="f-sort">{t.sort}</label>
        <select id="f-sort" name="sort" defaultValue={query.sort} className={inputCls + " mt-1"}>
          <option value="relevance">{t.relevance}</option><option value="newest">{t.newest}</option><option value="best">{t.bestSellers}</option><option value="priceAsc">{t.priceAsc}</option><option value="priceDesc">{t.priceDesc}</option>
        </select>
      </div>
      <div><label className="text-xs font-bold uppercase text-stone-500" htmlFor="f-q">{t.search}</label><input id="f-q" name="q" defaultValue={searchParams.q || ""} placeholder={t.search} className={inputCls + " mt-1"} /></div>
      <div><label className="text-xs font-bold uppercase text-stone-500" htmlFor="f-cat">{t.categories}</label><select id="f-cat" name="category" defaultValue={searchParams.category || ""} className={inputCls + " mt-1"}><option value="">{t.allCategories}</option>{r.categories.map((c) => <option key={c.id} value={c.id}>{c.icon} {catName(c.name, lang)}</option>)}</select></div>
      <div><label className="text-xs font-bold uppercase text-stone-500" htmlFor="f-brand">{t.brand}</label><select id="f-brand" name="brand" defaultValue={searchParams.brand || ""} className={inputCls + " mt-1"}><option value="">—</option>{r.allBrands.map((b) => <option key={b}>{b}</option>)}</select></div>
      <div><label className="text-xs font-bold uppercase text-stone-500" htmlFor="f-store">{t.store}</label><select id="f-store" name="store" defaultValue={searchParams.store || ""} className={inputCls + " mt-1"}><option value="">—</option>{r.stores.map((m) => <option key={m.id} value={m.id}>{cleanBrandName(m.name)}</option>)}</select></div>
      <div><label className="text-xs font-bold uppercase text-stone-500" htmlFor="f-type">{t.sellerType}</label><select id="f-type" name="type" defaultValue={searchParams.type || ""} className={inputCls + " mt-1"}><option value="">—</option>{types.map((ty) => <option key={ty} value={ty}>{sellerTypeLabel(ty, lang)}</option>)}</select></div>
      <div><label className="text-xs font-bold uppercase text-stone-500" htmlFor="f-city">{t.location}</label><select id="f-city" name="city" defaultValue={searchParams.city || ""} className={inputCls + " mt-1"}><option value="">—</option>{r.allCities.map((c) => <option key={c}>{c}</option>)}</select></div>
      <div><label className="text-xs font-bold uppercase text-stone-500" htmlFor="f-district">{t.district}</label><select id="f-district" name="district" defaultValue={searchParams.district || ""} className={inputCls + " mt-1"}><option value="">—</option>{r.districts.map((d) => <option key={d}>{d}</option>)}</select></div>
      <div className="grid grid-cols-2 gap-2">
        <div><label className="text-xs font-bold uppercase text-stone-500" htmlFor="f-min">{t.minPrice}</label><input id="f-min" name="min" type="number" min="0" defaultValue={searchParams.min || ""} className={inputCls + " mt-1"} /></div>
        <div><label className="text-xs font-bold uppercase text-stone-500" htmlFor="f-max">{t.maxPrice}</label><input id="f-max" name="max" type="number" min="0" defaultValue={searchParams.max || ""} placeholder={madShort(100000)} className={inputCls + " mt-1"} /></div>
      </div>
      <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" name="avail" value="1" defaultChecked={query.onlyAvailable} className="w-4 h-4 accent-[#0E5A46]" /> {t.onlyAvailable}</label>
      <button className="w-full rounded-full bg-pine text-white py-2.5 font-bold min-h-[44px]">{t.apply}</button>
      <Link href="/shop" className="block text-center text-sm font-bold text-clay py-1">{t.resetFilters}</Link>
    </form>
  );

  return (
    <div className="mx-auto max-w-7xl px-3 sm:px-6 py-6">
      <CityCookie city={searchParams.city} />
      {/* the shop title/result line/sort bar was removed on request; a thin sticky bar keeps orientation */}
      <h1 className="sr-only">{t.shop}</h1>
      <div className="sticky top-[92px] z-30 -mx-3 sm:mx-0 px-3 sm:px-0 py-2 bg-white/95 backdrop-blur border-b border-line/80 flex items-center gap-2">
        <span className="font-display font-black text-[13.5px] sm:text-sm truncate">
          {shopDb.categories.find((c) => c.id === currentCat) ? catName(shopDb.categories.find((c) => c.id === currentCat)!.name, lang) : t.allCategories}
        </span>
        <span className="shrink-0 rounded-full bg-sand px-2 py-0.5 text-[11px] font-bold text-stone-600">{r.total} {t.results}</span>
        <a href="#filters" className="ms-auto lg:hidden shrink-0 rounded-full border border-line bg-white px-3 py-1.5 text-[11.5px] font-bold inline-flex items-center gap-1 hover:bg-sand min-h-[34px]">
          <SlidersHorizontal size={13} className="text-pine" /> {t.filters}
        </a>
      </div>

      {/* ACTIVE FILTERS — every applied filter is removable in one tap */}
      {(() => {
        const url = (patch: Record<string, string>) => pageUrl({ ...searchParams, ...patch }, 1);
        const chips: { label: string; href: string }[] = [];
        if (searchParams.q) chips.push({ label: `«${searchParams.q}»`, href: url({ q: "" }) });
        if (currentCat) {
          const c = shopDb.categories.find((x) => x.id === currentCat);
          chips.push({ label: catName(c?.name, lang) || currentCat, href: url({ category: "" }) });
        }
        if (searchParams.brand) chips.push({ label: searchParams.brand, href: url({ brand: "" }) });
        if (searchParams.store) {
          const m = shopDb.merchants.find((x) => x.id === searchParams.store || x.slug === searchParams.store);
          chips.push({ label: cleanBrandName(m?.name) || searchParams.store, href: url({ store: "" }) });
        }
        if (searchParams.city) chips.push({ label: searchParams.city, href: url({ city: "" }) });
        if (searchParams.district) chips.push({ label: searchParams.district, href: url({ district: "" }) });
        if (searchParams.min || searchParams.max) {
          const label = searchParams.min && searchParams.max ? `${searchParams.min} – ${searchParams.max} DH`
            : searchParams.min ? `${searchParams.min} DH +` : `≤ ${searchParams.max} DH`;
          chips.push({ label, href: url({ min: "", max: "" }) });
        }
        if (searchParams.avail === "1") chips.push({ label: t.onlyAvailable, href: url({ avail: "" }) });
        if (searchParams.rating) chips.push({ label: `${searchParams.rating}★ +`, href: url({ rating: "" }) });
        if (searchParams.sort === "best") chips.push({ label: t.dealsOnly, href: url({ sort: "" }) });
        if (!chips.length) return null;
        return (
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-black uppercase tracking-wide text-stone-400">{t.filters}</span>
            {chips.map((c) => (
              <a key={c.label + c.href} href={c.href} className="inline-flex items-center gap-1 rounded-full border border-pine/30 bg-pine/5 px-2.5 py-1 text-[12px] font-bold text-pine hover:bg-pine/10 min-h-[30px]">
                <span className="max-w-[160px] truncate">{c.label}</span>
                <X size={12} aria-hidden />
                <span className="sr-only">{t.resetFilters}</span>
              </a>
            ))}
            <a href={pageUrl({}, 1)} className="ms-1 text-[11.5px] font-bold text-clay hover:underline">{t.resetFilters}</a>
          </div>
        );
      })()}

      <div className="grid lg:grid-cols-[260px_1fr] gap-6 items-start">
        {/* Filters: collapsible drawer on mobile, sticky sidebar on desktop */}
        <details id="filters" className="group rounded-3xl bg-white border border-line shadow-card lg:sticky lg:top-32 scroll-mt-32">
          <summary className="lg:hidden flex items-center gap-2 font-bold px-4 py-3 cursor-pointer list-none min-h-[44px]">
            <SlidersHorizontal size={17} className="text-pine" /> {t.filters} <span className="ms-auto text-xs text-stone-400">{r.total} {t.results}</span>
          </summary>
          <div className="hidden group-open:block lg:block p-4 lg:pt-4">
            {deptNav}
            <h3 className="font-bold mb-3 hidden lg:block border-t border-line pt-4">⚙ {t.filters}</h3>
            {filtersForm}
          </div>
        </details>

        <div>
          {/* Amazon-style suggested filters: one tap to narrow the results */}
          <div className="mb-4 -mx-3 px-3 sm:mx-0 sm:px-0">
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1">
              <span className="shrink-0 inline-flex items-center gap-1.5 rounded-full bg-ink text-white text-[11.5px] font-bold px-2.5 py-1.5">
                <SlidersHorizontal size={12} /> {t.suggestedFilters}
              </span>
              {(() => {
                const current = shopDb.categories.find((c) => c.id === currentCat);
                const chips: { label: string; href: string; active: boolean }[] = [];
                const seenChip = new Set<string>();
                const pushChip = (label: string, href: string, active: boolean) => {
                  const key = label + href;
                  if (seenChip.has(key)) return;
                  seenChip.add(key);
                  chips.push({ label, href, active });
                };
                if (current) {
                  pushChip(t.allCategories, pageUrl({ ...searchParams, category: "", q: "" }, 1), false);
                  for (const kid of shopDb.categories.filter((k) => k.parentId === current.id && k.active !== false)) {
                    if (!countOf(kid.id)) continue;
                    pushChip(catName(kid.name, lang) + " (" + countOf(kid.id) + ")", deptUrl(kid.id), false);
                  }
                  const parent = current.parentId ? shopDb.categories.find((k) => k.id === current.parentId) : null;
                  if (parent) pushChip(catName(parent.name, lang) + " (" + (countOf(parent.id) + shopDb.categories.filter((k) => k.parentId === parent.id).reduce((a, k) => a + countOf(k.id), 0)) + ")", deptUrl(parent.id), false);
                } else {
                  for (const c of parents) {
                    const kids = shopDb.categories.filter((k) => k.parentId === c.id && k.active !== false);
                    const scope = countOf(c.id) + kids.reduce((a, k) => a + countOf(k.id), 0);
                    if (!scope) continue;
                    if (chips.length >= 8) break;
                    pushChip(catName(c.name, lang) + " (" + scope + ")", deptUrl(c.id), false);
                  }
                }
                pushChip(t.onlyAvailable, pageUrl({ ...searchParams, avail: searchParams.avail === "1" ? "" : "1" }, 1), searchParams.avail === "1");
                pushChip(t.fourStarsUp, pageUrl({ ...searchParams, rating: searchParams.rating === "4" ? "" : "4" }, 1), searchParams.rating === "4");
                pushChip(t.dealsOnly, pageUrl({ ...searchParams, sort: searchParams.sort === "best" ? "" : "best" }, 1), searchParams.sort === "best");
                return chips.map((c) => (
                  <Link key={c.label + c.href} href={c.href} aria-current={c.active ? "true" : undefined}
                    className={"shrink-0 rounded-full border px-3 py-1.5 text-[12.5px] font-bold transition min-h-[34px] inline-flex items-center " + (c.active ? "bg-pine text-white border-pine" : "bg-white border-line text-stone-700 hover:bg-sand hover:border-pine/40")}>
                    {c.label}
                  </Link>
                ));
              })()}
            </div>
          </div>
          {(r.sponsored || []).length > 0 && !searchParams.q && !searchParams.categoryId && (searchParams.page || "1") === "1" && (
            <section className="mb-6">
              <h2 className="font-display text-lg font-black mb-1">⭐ {t.sponsored}</h2>
              <p className="text-[11px] text-yellow-800 bg-gold/15 border border-gold/40 rounded-xl px-3 py-1.5 mb-3">{lang === "ar" ? "مواضع ممولة — مميزة دائماً بعلامة «مممول»، ولا تؤثر على الترتيب العضوي للنتائج أدناه." : lang === "en" ? "Sponsored placements — always labelled, never affecting the organic results below." : "Placements sponsorisés — toujours étiquetés, sans aucun effet sur le classement organique des résultats ci-dessous."}</p>
              <div className="space-y-3">{r.sponsored.map((p) => (
                <ProductRow key={"sp-" + p.id} product={p} merchant={r.merchants.get(p.merchantId)} sponsored
                  eta={etaFor(r.merchants.get(p.merchantId)?.city)} freeDeliveryFromCents={freeAboveCents || undefined} />
              ))}</div>
            </section>
          )}
          {r.products.length ? (
            <>
              <div className="space-y-3">
                {r.products.map((p) => (
                  <ProductRow
                    key={p.id}
                    product={p}
                    merchant={r.merchants.get(p.merchantId)}
                    eta={etaFor(r.merchants.get(p.merchantId)?.city)}
                    freeDeliveryFromCents={freeAboveCents || undefined}
                  />
                ))}
              </div>
              {/* Pagination (server-side, preserves every filter) */}
              {r.totalPages > 1 && (
                <nav aria-label={t.results} className="mt-8 flex flex-wrap items-center justify-center gap-1.5">
                  {r.page > 1 && <Link href={pageUrl(searchParams, r.page - 1)} rel="prev" className="inline-flex items-center gap-1 rounded-full border border-line bg-white px-3 py-2 text-sm font-bold min-h-[44px]"><ChevronLeft size={16} className="rtl:rotate-180" />‹</Link>}
                  {pageWindow.map((n, i) => (
                    <span key={n} className="inline-flex items-center gap-1.5">
                      {i > 0 && n - pageWindow[i - 1] > 1 && <span className="text-stone-400 px-1">…</span>}
                      <Link href={pageUrl(searchParams, n)} aria-current={n === r.page ? "page" : undefined} className={"rounded-full px-3.5 py-2 text-sm font-bold min-h-[44px] inline-flex items-center " + (n === r.page ? "bg-pine text-white" : "border border-line bg-white")}>{n}</Link>
                    </span>
                  ))}
                  {r.page < r.totalPages && <Link href={pageUrl(searchParams, r.page + 1)} rel="next" className="inline-flex items-center gap-1 rounded-full border border-line bg-white px-3 py-2 text-sm font-bold min-h-[44px]">›<ChevronRight size={16} className="rtl:rotate-180" /></Link>}
                  <span className="text-xs text-stone-400 ms-2">{r.page}/{r.totalPages}</span>
                </nav>
              )}
            </>
          ) : (
            <div className="rounded-3xl bg-white border border-line p-10 text-center">
              <p className="text-4xl" aria-hidden>🔍</p><p className="mt-3 text-stone-500">{t.noProducts}</p>
              <Link href="/shop" className="inline-block mt-4 rounded-full bg-pine text-white px-5 py-2.5 font-bold text-sm min-h-[44px]">{t.resetFilters}</Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
