import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import { CategoryLoop } from "@/components/CategoryLoop";

// jsdom does not implement smooth scrolling on elements.
const scrollBy = vi.fn();
const scrollTo = vi.fn();
beforeEach(() => {
  scrollBy.mockClear();
  (Element.prototype as unknown as Record<string, unknown>).scrollBy = scrollBy;
  (Element.prototype as unknown as Record<string, unknown>).scrollTo = scrollTo;
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const items = Array.from({ length: 10 }, (_, i) => ({
  id: "cat-" + i,
  href: "/shop?category=cat-" + i,
  name: "Catégorie " + i,
  count: 3 + i,
  img: "/img/categories/electronique.jpg",
  fallback: "/img/categories/electronique.jpg",
}));

describe("CategoryLoop (homepage category strip)", () => {
  it("renders 10 category cards, duplicated once for a seamless wrap", () => {
    render(<CategoryLoop items={items} resultLabel="résultat(s)" />);
    // 10 real cards + 10 hidden copies
    expect(document.querySelectorAll("[data-card]")).toHaveLength(20);
    // all ten categories are present, with their product count
    for (let i = 0; i < 10; i++) {
      expect(screen.getAllByText("Catégorie " + i).length).toBeGreaterThan(0);
    }
    expect(screen.getAllByText(/^3 · résultat\(s\)$/).length).toBeGreaterThan(0);
  });

  it("hides the duplicate copy from assistive tech and the tab order", () => {
    render(<CategoryLoop items={items} resultLabel="résultat(s)" />);
    const cards = [...document.querySelectorAll("[data-card]")];
    const hidden = cards.filter((c) => c.getAttribute("aria-hidden") === "true");
    expect(hidden).toHaveLength(10);
    for (const c of hidden) expect(c.getAttribute("tabindex")).toBe("-1");
  });

  it("advances one card to the left every 5 seconds", () => {
    vi.useFakeTimers();
    render(<CategoryLoop items={items} resultLabel="résultat(s)" />);
    expect(scrollBy).not.toHaveBeenCalled();

    act(() => { vi.advanceTimersByTime(5000); });
    expect(scrollBy).toHaveBeenCalledTimes(1);
    const first = scrollBy.mock.calls[0][0] as ScrollToOptions;
    expect(first.behavior).toBe("smooth");
    expect(first.left).toBeGreaterThan(0); // positive scrollLeft = content moves left

    act(() => { vi.advanceTimersByTime(15000); });
    expect(scrollBy).toHaveBeenCalledTimes(4); // ticks at 5s, 10s, 15s, 20s
    for (const call of scrollBy.mock.calls) expect((call[0] as ScrollToOptions).left).toBeGreaterThan(0);
  });

  it("does not animate when the visitor prefers reduced motion", () => {
    vi.useFakeTimers();
    const original = window.matchMedia;
    window.matchMedia = ((q: string) => ({ matches: q.includes("reduced-motion"), media: q, onchange: null, addListener: vi.fn(), removeListener: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn() })) as unknown as typeof window.matchMedia;
    render(<CategoryLoop items={items} resultLabel="résultat(s)" />);
    act(() => { vi.advanceTimersByTime(20000); });
    expect(scrollBy).not.toHaveBeenCalled();
    window.matchMedia = original;
  });
});
