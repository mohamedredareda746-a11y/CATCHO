"use client";
import React, { useEffect, useState } from "react";
import { useApp } from "./AppProvider";

/**
 * Amazon-style sticky tabs on the product page (Top / Details / Explore /
 * Reviews). Pure anchor navigation — no JS needed to jump — plus an
 * IntersectionObserver only to highlight the section currently on screen.
 */
export function ProductTabs() {
  const { t } = useApp();
  const [active, setActive] = useState("top");
  const tabs = [
    { id: "top", label: t.tabTop },
    { id: "details", label: t.tabDetails },
    { id: "explore", label: t.tabExplore },
    { id: "reviews", label: t.tabReviews },
  ];

  useEffect(() => {
    const sections = tabs
      .map((tab) => document.getElementById(tab.id))
      .filter((el): el is HTMLElement => !!el);
    if (!sections.length || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (visible?.target?.id) setActive(visible.target.id);
      },
      { rootMargin: "-96px 0px -55% 0px", threshold: [0.15, 0.4, 0.75] }
    );
    sections.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <nav
      aria-label={t.tabDetails}
      className="sticky top-[92px] z-30 -mx-3 sm:mx-0 px-3 sm:px-0 bg-white/95 backdrop-blur border-b border-line"
    >
      <ul className="flex items-stretch gap-1 overflow-x-auto no-scrollbar">
        {tabs.map((tab) => {
          const isActive = active === tab.id;
          return (
            <li key={tab.id} className="shrink-0">
              <a
                href={"#" + tab.id}
                aria-current={isActive ? "true" : undefined}
                className={
                  "inline-flex items-center px-4 py-2.5 text-[13px] font-bold border-b-[3px] transition " +
                  (isActive ? "border-pine text-pine" : "border-transparent text-stone-500 hover:text-ink")
                }
              >
                {tab.label}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
