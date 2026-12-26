import { describe, expect, it } from "vitest";
import { canAccessAccount, canCustomerCancelOrder, canManageMerchant, canViewMerchantPrivate, canViewOrder, isActiveUser } from "./authz";
import type { Merchant, Order, User } from "./types";

const user = (over: Partial<User>): User =>
  ({ id: "u1", name: "U", email: "u@catch.ma", passwordHash: "", passwordSalt: "", role: "customer", status: "active", createdAt: "", ...over }) as User;
const merchant = (id: string): Merchant => ({ id } as Merchant);
const order = (over: Partial<Order>): Order => ({ id: "o1", customerUserId: "cust1", merchantId: "mA", status: "placed", ...over } as Order);

describe("tenant isolation (app-level mirror of RLS)", () => {
  const ownerA = user({ id: "ownA", role: "merchant", merchantId: "mA" });
  const ownerB = user({ id: "ownB", role: "merchant", merchantId: "mB" });
  const cust1 = user({ id: "cust1" });
  const cust2 = user({ id: "cust2" });

  it("a merchant can only access their OWN private data", () => {
    expect(canViewMerchantPrivate(ownerA, merchant("mA"))).toBe(true);
    expect(canViewMerchantPrivate(ownerA, merchant("mB"))).toBe(false); // cross-tenant blocked
    expect(canManageMerchant(ownerB, merchant("mA"))).toBe(false);
    expect(canViewMerchantPrivate(cust1, merchant("mA"))).toBe(false);
  });

  it("a customer can only access their OWN orders", () => {
    const o = order({});
    expect(canViewOrder(cust1, o)).toBe(true);
    expect(canViewOrder(cust2, o)).toBe(false);
    expect(canViewOrder(ownerB, o)).toBe(false); // other merchant blocked
    expect(canViewOrder(ownerA, o)).toBe(true); // fulfilling merchant
  });

  it("customers cancel only their own early orders", () => {
    expect(canCustomerCancelOrder(cust1, order({ status: "placed" }))).toBe(true);
    expect(canCustomerCancelOrder(cust2, order({ status: "placed" }))).toBe(false);
    expect(canCustomerCancelOrder(cust1, order({ status: "delivered" }))).toBe(false);
    expect(canCustomerCancelOrder(ownerA, order({ status: "placed" }))).toBe(false);
  });

  it("account records: self or accounts.manage admin only", () => {
    expect(canAccessAccount(cust1, "cust1")).toBe(true);
    expect(canAccessAccount(cust2, "cust1")).toBe(false);
    const superAdmin = user({ id: "sa", role: "admin", adminRole: "Super Admin" });
    const analyst = user({ id: "an", role: "admin", adminRole: "Analyst" });
    expect(canAccessAccount(superAdmin, "cust1")).toBe(true);
    expect(canAccessAccount(analyst, "cust1")).toBe(false); // RBAC enforced server-side
  });

  it("suspended accounts are blocked everywhere", () => {
    const suspended = user({ id: "cust1", status: "suspended" });
    expect(isActiveUser(suspended)).toBe(false);
    expect(canViewOrder(suspended, order({}))).toBe(false);
    expect(canAccessAccount(suspended, "cust1")).toBe(false);
  });
});
