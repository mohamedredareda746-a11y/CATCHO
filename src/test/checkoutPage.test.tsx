import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";

// The checkout page is a client component using the app router.
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), back: vi.fn() }),
}));

import { AppProvider } from "@/components/AppProvider";
import { madShort } from "@/lib/logic";
import { DICTS } from "@/lib/i18n";
import CheckoutPage from "@/app/(customer)/checkout/page";

const t = DICTS.fr;

const cart = {
  cartId: "c1",
  totalCents: 34900,
  items: [{ productId: "p1", qty: 1 }],
  groups: [{
    merchant: { id: "m1", name: "Boutique démo", deliveryMethods: ["courier"], verificationStatus: "verified", labels: [] },
    items: [{ productId: "p1", variantId: "v1", qty: 1, unitPriceCents: 34900, product: { id: "p1", name: "Casque démo" } }],
    subtotalCents: 34900,
  }],
};

function stubApi(settings: Record<string, unknown>) {
  const fetchMock = vi.fn(async (input: unknown) => {
    const url = decodeURIComponent(String(input)); // api() URL-encodes the action name
    const body = url.includes("action=site:settings") ? settings : url.includes("action=cart:get") ? cart : {};
    return { ok: true, json: async () => body } as unknown as Response;
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function renderCheckout(settings: Record<string, unknown>) {
  stubApi(settings);
  return render(<AppProvider initialLang="fr"><CheckoutPage /></AppProvider>);
}

const baseSettings = {
  freeDeliveryAboveCents: 100000, deliveryFeeTangierCents: 2000, deliveryFeeOtherCents: 3500,
  currency: "MAD", onlinePaymentConfigured: false,
};

describe("checkout — online payment hidden while no gateway is configured (AUD-04)", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("does not offer the online payment option", async () => {
    renderCheckout(baseSettings);
    await waitFor(() => expect(screen.getAllByText(t.cod).length).toBeGreaterThan(0));
    expect(screen.queryByText(t.onlinePay)).toBeNull();
  });

  it("offers it again once a real provider is configured", async () => {
    renderCheckout({ ...baseSettings, onlinePaymentConfigured: true });
    await waitFor(() => expect(screen.getByText(t.onlinePay)).toBeInTheDocument());
  });
});

describe("checkout — free-delivery threshold comes from admin settings (AUD-07)", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("prints the configured threshold, not a hardcoded 500 MAD", async () => {
    const { container } = renderCheckout(baseSettings);
    await waitFor(() => expect(container.textContent).toContain(`${t.freeDeliveryFrom} ${madShort(100000)}`));
    expect(container.textContent).not.toContain("500 MAD");
  });

  it("prints nothing about free delivery when the admin disables it (0)", async () => {
    const { container } = renderCheckout({ ...baseSettings, freeDeliveryAboveCents: 0 });
    await waitFor(() => expect(container.textContent).toContain(t.deliveryFeeNote));
    expect(container.textContent).not.toContain(t.freeDeliveryFrom);
  });
});
