import { describe, expect, it } from "vitest";
import { loginSchema, merchantApplicationSchema, registerSchema } from "./schemas";

describe("auth schemas (Zod)", () => {
  it("login requires a valid email and a password", () => {
    expect(loginSchema.safeParse({ email: "a@b.ma", password: "x" }).success).toBe(true);
    expect(loginSchema.safeParse({ email: "nope", password: "x" }).success).toBe(false);
    expect(loginSchema.safeParse({ email: "a@b.ma", password: "" }).success).toBe(false);
  });
  it("register enforces password length and Moroccan phone", () => {
    const ok = { name: "Test", email: "t@catch.ma", password: "catch1234", phone: "0612345678", city: "Tanger" };
    expect(registerSchema.safeParse(ok).success).toBe(true);
    expect(registerSchema.safeParse({ ...ok, password: "123" }).success).toBe(false);
    expect(registerSchema.safeParse({ ...ok, phone: "1234" }).success).toBe(false);
    expect(registerSchema.safeParse({ ...ok, phone: "" }).success).toBe(true);
  });
  it("merchant application requires a seller type + fulfilment method", () => {
    const ok = {
      name: "Boutique Test", type: "physical_store", category: "Mode", description: "",
      city: "Tanger", district: "Centre", address: "Rue 1", phone: "0612345678",
      openingHours: "9h-19h", returnPolicy: "", deliveryMethods: ["pickup"],
    };
    expect(merchantApplicationSchema.safeParse(ok).success).toBe(true);
    expect(merchantApplicationSchema.safeParse({ ...ok, deliveryMethods: [] }).success).toBe(false);
    expect(merchantApplicationSchema.safeParse({ ...ok, type: "unknown" }).success).toBe(false);
  });
});
