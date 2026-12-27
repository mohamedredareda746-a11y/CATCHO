import { describe, it, expect } from "vitest";
import {
  ADMIN_PERMISSIONS, ADMIN_ROLE_PERMS, adminEffectivePerms, adminRank,
  canManageAdmin, canGrantAdminRole, canGrantPermissions, isLastActiveBoss, hasPerm,
} from "./logic";

const admin = (adminRole: string, permissions?: string[], status = "active") => ({ id: Math.random().toString(36).slice(2), role: "admin", adminRole, permissions, status });

describe("role catalogue (8 official roles)", () => {
  it("defines exactly the 8 roles", () => {
    expect(Object.keys(ADMIN_ROLE_PERMS).sort()).toEqual([
      "Analyst", "Boss Admin", "Finance Admin", "Merchant Verification Admin",
      "Operations Admin", "Product Moderator", "Super Admin", "Support Admin",
    ]);
  });
  it("Boss and Super hold every permission", () => {
    for (const r of ["Boss Admin", "Super Admin"]) expect(ADMIN_ROLE_PERMS[r].sort()).toEqual([...ADMIN_PERMISSIONS].sort());
  });
  it("specialist roles are least-privilege", () => {
    expect(ADMIN_ROLE_PERMS["Analyst"]).toEqual(["analytics.read"]);
    expect(ADMIN_ROLE_PERMS["Product Moderator"]).toEqual(["products.moderate"]);
    expect(ADMIN_ROLE_PERMS["Support Admin"].sort()).toEqual(["audit.read", "complaints.manage", "orders.manage"]);
    expect(ADMIN_ROLE_PERMS["Merchant Verification Admin"]).toContain("merchants.suspend");
    expect(ADMIN_ROLE_PERMS["Finance Admin"]).not.toContain("admins.invite");
  });
  it("ranks: Boss > Super > specialists", () => {
    expect(adminRank("Boss Admin")).toBeGreaterThan(adminRank("Super Admin"));
    expect(adminRank("Super Admin")).toBeGreaterThan(adminRank("Analyst"));
    expect(adminRank("Support Admin")).toBe(adminRank("Finance Admin"));
    expect(adminRank("nobody")).toBe(0);
  });
});

describe("effective permissions", () => {
  it("falls back to role defaults when no custom list", () => {
    expect(adminEffectivePerms(admin("Analyst"))).toEqual(["analytics.read"]);
    expect(hasPerm(admin("Analyst") as any, "analytics.read")).toBe(true);
    expect(hasPerm(admin("Analyst") as any, "cod.reconcile")).toBe(false);
  });
  it("custom list REPLACES role defaults (no silent union)", () => {
    const u = admin("Finance Admin", ["analytics.read"]);
    expect(adminEffectivePerms(u)).toEqual(["analytics.read"]);
    expect(hasPerm(u as any, "cod.reconcile")).toBe(false);
  });
  it("non-admins get nothing", () => {
    expect(adminEffectivePerms({ role: "customer", adminRole: "Boss Admin" } as any)).toEqual([]);
    expect(hasPerm(null, "analytics.read")).toBe(false);
  });
});

describe("canManageAdmin (hierarchy)", () => {
  const boss = admin("Boss Admin"), sup = admin("Super Admin"), fin = admin("Finance Admin"), ana = admin("Analyst");
  it("Boss manages everyone below", () => {
    expect(canManageAdmin(boss, "Super Admin")).toBe(true);
    expect(canManageAdmin(boss, "Analyst")).toBe(true);
  });
  it("Super manages specialists but not Boss or peer Supers", () => {
    expect(canManageAdmin(sup, "Finance Admin")).toBe(true);
    expect(canManageAdmin(sup, "Boss Admin")).toBe(false);
    expect(canManageAdmin(sup, "Super Admin")).toBe(false);
  });
  it("specialists manage nobody (peers included)", () => {
    expect(canManageAdmin(fin, "Analyst")).toBe(false);
    expect(canManageAdmin(ana, "Support Admin")).toBe(false);
  });
  it("Boss→Boss peer management only while another Boss exists", () => {
    expect(canManageAdmin(boss, "Boss Admin", 2)).toBe(true);
    expect(canManageAdmin(boss, "Boss Admin", 1)).toBe(false);
  });
  it("non-admins manage nobody", () => { expect(canManageAdmin({ role: "merchant" } as any, "Analyst")).toBe(false); });
});

describe("canGrantAdminRole (anti-escalation)", () => {
  const boss = admin("Boss Admin"), sup = admin("Super Admin"),
    ops = admin("Operations Admin"), ana = admin("Analyst");
  it("only a Boss grants Boss or Super", () => {
    expect(canGrantAdminRole(boss, "Boss Admin")).toBe(true);
    expect(canGrantAdminRole(boss, "Super Admin")).toBe(true);
    expect(canGrantAdminRole(sup, "Boss Admin")).toBe(false);
    expect(canGrantAdminRole(sup, "Super Admin")).toBe(false);
  });
  it("Super (all perms) may grant any specialist role", () => {
    expect(canGrantAdminRole(sup, "Finance Admin")).toBe(true);
    expect(canGrantAdminRole(sup, "Product Moderator")).toBe(true);
  });
  it("a specialist may grant only roles whose perms they already hold", () => {
    const opsWithInvite = admin("Operations Admin", ["orders.manage", "couriers.manage", "analytics.read", "audit.read", "admins.invite"]);
    expect(canGrantAdminRole(opsWithInvite, "Analyst")).toBe(true);          // analytics.read ⊆ ops
    expect(canGrantAdminRole(opsWithInvite, "Product Moderator")).toBe(false); // products.moderate ∉ ops
    // Analyst's own role perms are a subset of itself, so the pure helper allows
    // it — but the handler additionally requires admins.invite, which a plain
    // Analyst does not hold. Assert the composed gate:
    expect(canGrantAdminRole(ana, "Analyst")).toBe(true);
    expect(hasPerm(ana as any, "admins.invite")).toBe(false);
  });
  it("unknown roles cannot be granted", () => { expect(canGrantAdminRole(boss, "Grand Poobah")).toBe(false); });
});

describe("canGrantPermissions (no amplification)", () => {
  const fin = admin("Finance Admin");
  const finPlus = admin("Finance Admin", ["cod.reconcile", "analytics.read", "admins.roles"]);
  it("grantor may only pass on permissions they hold", () => {
    expect(canGrantPermissions(finPlus, ["analytics.read"])).toBe(true);
    expect(canGrantPermissions(finPlus, ["cod.reconcile", "admins.suspend"])).toBe(false);
    expect(canGrantPermissions(fin, ["orders.refund"])).toBe(true);
  });
  it("unknown permissions are rejected even for Boss-shaped actors", () => {
    expect(canGrantPermissions(admin("Boss Admin"), ["root.access"])).toBe(false);
  });
});

describe("last active Boss lockout protection", () => {
  const b1 = { ...admin("Boss Admin"), id: "boss1" };
  const b2 = { ...admin("Boss Admin"), id: "boss2" };
  const sup = { ...admin("Super Admin"), id: "sup1" };
  it("detects the only active Boss", () => {
    expect(isLastActiveBoss([b1, sup], "boss1")).toBe(true);
    expect(isLastActiveBoss([b1, b2, sup], "boss1")).toBe(false);
  });
  it("a suspended Boss does not count as active protection", () => {
    const b2s = { ...b2, status: "suspended" };
    expect(isLastActiveBoss([b1, b2s], "boss1")).toBe(true);
    // ...and the suspended Boss himself is NOT protected (removing him while
    // another Boss is active cannot lock the platform)
    expect(isLastActiveBoss([b1, b2s], "boss2")).toBe(false);
  });
  it("non-Boss targets are never 'last boss'", () => {
    expect(isLastActiveBoss([b1, sup], "sup1")).toBe(false);
  });
});
