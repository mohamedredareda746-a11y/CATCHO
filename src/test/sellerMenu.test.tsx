import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }) }));

import { AppProvider } from "@/components/AppProvider";
import { SellerMenu } from "@/components/SellerMenu";
import { DICTS } from "@/lib/i18n";

const t = DICTS.fr;

function stubApi() {
  const fetchMock = vi.fn(async (_input: unknown, init?: RequestInit) => {
    const body = init?.body ? JSON.parse(String(init.body)) : {};
    return { ok: true, json: async () => (body.action === "report" ? { ok: true } : {}) } as unknown as Response;
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("sold-by ⋯ menu", () => {
  beforeEach(() => stubApi());

  it("is closed until the ⋯ button is pressed, then shows the options", async () => {
    render(<AppProvider initialLang="fr"><SellerMenu storeHref="/tanger/shops/tech-tangier" storeName="Tech Tangier" merchantId="m1" /></AppProvider>);
    const trigger = screen.getByRole("button", { name: t.moreOptions });
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();

    fireEvent.click(trigger);
    expect(screen.getByRole("menu")).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: new RegExp(t.visitStore) })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: new RegExp(t.shareProduct) })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: new RegExp(t.copyLink) })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: new RegExp(t.reportStore) })).toBeInTheDocument();
  });

  it("opens the report form and posts the reason for that store", async () => {
    const fetchMock = stubApi();
    render(<AppProvider initialLang="fr"><SellerMenu storeHref="/tanger/shops/tech-tangier" storeName="Tech Tangier" merchantId="m1" /></AppProvider>);
    fireEvent.click(screen.getByRole("button", { name: t.moreOptions }));
    fireEvent.click(screen.getByRole("menuitem", { name: new RegExp(t.reportStore) }));

    const submit = screen.getByRole("button", { name: t.report });
    fireEvent.click(submit);
    await waitFor(() => {
      const call = fetchMock.mock.calls.find(([, init]) => init && String(init.body).includes("report"));
      expect(call).toBeTruthy();
      expect(JSON.parse(String(call![1]!.body))).toMatchObject({ action: "report", targetType: "merchant", targetId: "m1" });
    });
    await waitFor(() => expect(screen.getAllByText(new RegExp(t.reportSent)).length).toBeGreaterThan(0));
  });

  it("closes on Escape", async () => {
    render(<AppProvider initialLang="fr"><SellerMenu storeHref="/tanger/shops/tech-tangier" storeName="Tech Tangier" merchantId="m1" /></AppProvider>);
    fireEvent.click(screen.getByRole("button", { name: t.moreOptions }));
    expect(screen.getByRole("menu")).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
  });
});
