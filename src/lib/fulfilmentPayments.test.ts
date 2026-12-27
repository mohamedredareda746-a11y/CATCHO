import { describe, it, expect } from "vitest";
import { canDeliveryTransition, codOutstandingCents, type DeliveryOp } from "./logic";
import { paymentProviderStatus, getConfiguredProvider, ONLINE_PAYMENT_CONFIGURED } from "./payments";
import type { DeliveryStatus } from "./types";

const OPS: DeliveryOp[] = ["picked_up", "in_transit", "deliver", "fail", "retry", "return"];
type Provider = "courier_manuel" | "merchant_fleet" | "third_party";
const allowed = (s: DeliveryStatus, p: Provider): DeliveryOp[] => OPS.filter((op) => canDeliveryTransition(s, op, p));

describe("delivery transition matrix — independent/third-party courier", () => {
  it("awaiting courier: only fail", () => { expect(allowed("awaiting_courier", "courier_manuel")).toEqual(["fail"]); });
  it("assigned: pick up or fail", () => { expect(allowed("courier_assigned", "courier_manuel").sort()).toEqual(["fail", "picked_up", "return"]); });
  it("picked up: transit, deliver, fail, return", () => { expect(allowed("picked_up", "courier_manuel").sort()).toEqual(["deliver", "fail", "in_transit", "return"]); });
  it("in transit: deliver, fail, return", () => { expect(allowed("in_transit", "third_party").sort()).toEqual(["deliver", "fail", "return"]); });
  it("failed: retry or return to merchant", () => { expect(allowed("failed", "courier_manuel").sort()).toEqual(["retry", "return"]); });
  it("terminal states accept nothing", () => {
    for (const s of ["delivered", "returned", "cancelled"] as DeliveryStatus[]) expect(allowed(s, "courier_manuel")).toEqual([]);
  });
  it("third-party company behaves like independent courier", () => {
    expect(allowed("courier_assigned", "third_party")).toEqual(allowed("courier_assigned", "courier_manuel"));
  });
});

describe("delivery transition matrix — merchant fleet (own delivery)", () => {
  it("merchant may deliver directly from awaiting_merchant (handover to customer driver)", () => {
    expect(canDeliveryTransition("awaiting_merchant", "deliver", "merchant_fleet")).toBe(true);
  });
  it("merchant may deliver directly from courier_assigned", () => {
    expect(canDeliveryTransition("courier_assigned", "deliver", "merchant_fleet")).toBe(true);
    expect(canDeliveryTransition("courier_assigned", "deliver", "courier_manuel")).toBe(false);
  });
  it("courier may NOT deliver straight from awaiting_courier (no pickup before assignment)", () => {
    expect(canDeliveryTransition("awaiting_courier", "deliver", "courier_manuel")).toBe(false);
  });
  it("merchant fleet: awaiting_merchant allows direct deliver or fail only", () => {
    expect(allowed("awaiting_merchant", "merchant_fleet").sort()).toEqual(["deliver", "fail"]);
  });
});

describe("COD money tracking", () => {
  it("outstanding = collected − remitted", () => {
    expect(codOutstandingCents({ codCollectedCents: 50000, codRemittedCents: 0 })).toBe(50000);
    expect(codOutstandingCents({ codCollectedCents: 50000, codRemittedCents: 20000 })).toBe(30000);
    expect(codOutstandingCents({ codCollectedCents: 50000, codRemittedCents: 50000 })).toBe(0);
  });
  it("never negative (over-remittance floored)", () => {
    expect(codOutstandingCents({ codCollectedCents: 100, codRemittedCents: 500 })).toBe(0);
  });
  it("handles legacy payments without remittance fields", () => {
    expect(codOutstandingCents({ codCollectedCents: 0 })).toBe(0);
  });
});

describe("online payment adapter stays OFFLINE", () => {
  it("no provider is configured by default", () => { expect(getConfiguredProvider()).toBeNull(); });
  it("ONLINE_PAYMENT_CONFIGURED() is false (adapter not shipped)", () => { expect(ONLINE_PAYMENT_CONFIGURED()).toBe(false); });
  it("status reports cod_only and says so explicitly", () => {
    const s = paymentProviderStatus();
    expect(s.configured).toBe(false);
    expect(s.mode).toBe("cod_only");
    expect(s.note).toMatch(/non activé|COD uniquement/i);
  });
});
