import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace: vi.fn(), refresh: vi.fn(), back: vi.fn() }) }));
vi.mock("@/components/RecentlyViewed", () => ({ rememberProduct: () => {} }));

import { AppProvider } from "@/components/AppProvider";
import { ProductSection } from "@/components/ProductClient";
import { DICTS } from "@/lib/i18n";
import type { Product } from "@/lib/types";

const t = DICTS.fr;

const product = {
  id: "p1", merchantId: "m1", name: "Casque audio sans fil", slug: "casque-audio-sans-fil",
  description: "desc", shortDescription: "short", categoryId: "c1", brand: "TechTangier",
  priceCents: 34900, images: ["/img/casque.jpg"], gallery: [], variants: [
    { id: "v1", name: "Noir", stock: 14, priceDeltaCents: 0, colorName: "Noir", active: true },
    { id: "v2", name: "Blanc", stock: 3, priceDeltaCents: 0, colorName: "Blanc", active: true },
  ], status: "active", lowStockThreshold: 5,
} as unknown as Product;

const cart = { cartId: "c1", totalCents: 34900, items: [{ productId: "p1", variantId: "v1", qty: 1 }], groups: [] };

function stubApi() {
  const fetchMock = vi.fn(async (input: unknown, init?: RequestInit) => {
    const payload = init?.body ? JSON.parse(String(init.body)) : {};
    const action = String((input as string).match(/action=([^&]+)/)?.[1] || payload.action || "");
    const body = action === "cart:add" ? cart : action === "cart:get" ? cart : {};
    return { ok: true, json: async () => body } as unknown as Response;
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("product page — add to cart", () => {
  beforeEach(() => { push.mockClear(); });

  it("adds the selected variant and confirms it visibly", async () => {
    const fetchMock = stubApi();
    render(<AppProvider initialLang="fr"><ProductSection product={product}>{null}</ProductSection></AppProvider>);
    fireEvent.click(screen.getAllByRole("button", { name: new RegExp(t.addToCart, "i") })[0]);

    // the API is actually called with the selected variant and quantity
    await waitFor(() => {
      const call = fetchMock.mock.calls.find(([, init]) => init && String(init.body).includes("cart:add"));
      expect(call).toBeTruthy();
      const body = JSON.parse(String(call![1]!.body));
      expect(body).toMatchObject({ action: "cart:add", productId: "p1", variantId: "v1", qty: 1 });
    });

    // …and the buyer gets an explicit confirmation (toast + inline state), not silence
    await waitFor(() => expect(screen.getAllByText(new RegExp(t.addedToCart, "i")).length).toBeGreaterThan(0));
  });

  it("exposes the same action in the mobile sticky bar", async () => {
    stubApi();
    render(<AppProvider initialLang="fr"><ProductSection product={product}>{null}</ProductSection></AppProvider>);
    // two entry points: the buy box CTA and the sticky bar (thumb reach on phones)
    expect(screen.getAllByRole("button", { name: new RegExp(t.addToCart, "i") })).toHaveLength(2);
  });

  it("opens the cart drawer request (openCart) through the provider", async () => {
    stubApi();
    render(<AppProvider initialLang="fr"><ProductSection product={product}>{null}</ProductSection></AppProvider>);
    fireEvent.click(screen.getAllByRole("button", { name: new RegExp(t.addToCart, "i") })[0]);
    await waitFor(() => expect(screen.getByRole("link", { name: new RegExp(t.viewCart, "i") })).toBeInTheDocument());
  });
});
