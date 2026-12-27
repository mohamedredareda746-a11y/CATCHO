import { describe, it, expect } from "vitest";
import { deriveParentStatus, computeReturnRefundCents, findIdempotentParent } from "./logic";

describe("deriveParentStatus (parent aggregates merchant children)", () => {
  it("stays at the earliest active child stage", () => {
    expect(deriveParentStatus(["delivered", "placed"])).toBe("placed");
    expect(deriveParentStatus(["delivered", "preparing"])).toBe("preparing");
    expect(deriveParentStatus(["confirmed", "dispatched"])).toBe("confirmed");
  });
  it("is delivered when every child is delivered/returned/cancelled with at least one success", () => {
    expect(deriveParentStatus(["delivered", "delivered"])).toBe("delivered");
    expect(deriveParentStatus(["delivered", "cancelled"])).toBe("delivered");
    expect(deriveParentStatus(["returned"])).toBe("delivered");
  });
  it("is cancelled only when every child is cancelled/rejected", () => {
    expect(deriveParentStatus(["cancelled", "rejected"])).toBe("cancelled");
    expect(deriveParentStatus(["cancelled"])).toBe("cancelled");
  });
  it("defaults empty input to placed", () => {
    expect(deriveParentStatus([])).toBe("placed");
  });
});

describe("computeReturnRefundCents", () => {
  it("refunds goods only for a partial return", () => {
    expect(computeReturnRefundCents(10000, 2000, false)).toBe(10000);
  });
  it("also refunds the delivery fee when the whole merchant order is returned", () => {
    expect(computeReturnRefundCents(10000, 2000, true)).toBe(12000);
  });
  it("never goes negative", () => {
    expect(computeReturnRefundCents(-5, -10, true)).toBe(0);
  });
});

describe("findIdempotentParent", () => {
  const parents = [
    { id: "p1", idempotencyKey: "ck-1", customerUserId: "u1", guestId: undefined },
    { id: "p2", idempotencyKey: "ck-1", customerUserId: "u2", guestId: undefined },
    { id: "p3", idempotencyKey: "ck-9", customerUserId: undefined, guestId: "g1" },
  ];
  it("replays the same actor's parent for the same key", () => {
    expect(findIdempotentParent(parents, "ck-1", "u1")?.id).toBe("p1");
    expect(findIdempotentParent(parents, "ck-1", "u2")?.id).toBe("p2");
    expect(findIdempotentParent(parents, "ck-9", null, "g1")?.id).toBe("p3");
  });
  it("does not match other actors or empty keys", () => {
    expect(findIdempotentParent(parents, "ck-1", "someone-else")).toBeUndefined();
    expect(findIdempotentParent(parents, "", "u1")).toBeUndefined();
    expect(findIdempotentParent(parents, "ck-unknown", "u1")).toBeUndefined();
  });
});
