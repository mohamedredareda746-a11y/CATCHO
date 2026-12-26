import { describe, expect, it } from "vitest";
import { centsToDh, dhToCents, mad, madShort, percentOf } from "./index";

describe("money (integer MAD cents)", () => {
  it("formats MAD amounts", () => {
    expect(mad(34900)).toContain("MAD");
    expect(mad(34900)).toContain("349");
    expect(madShort(50000)).toContain("DH");
  });
  it("converts dirhams to cents without float drift", () => {
    expect(dhToCents("199.50")).toBe(19950);
    expect(dhToCents(0.1 + 0.2)).toBe(30);
    expect(centsToDh(19950)).toBe(199.5);
  });
  it("rejects negative/invalid amounts", () => {
    expect(() => dhToCents(-5)).toThrow();
    expect(() => dhToCents("abc")).toThrow();
  });
  it("percentOf rounds to integer cents (commission splits)", () => {
    expect(percentOf(36000, 12)).toBe(4320);
    expect(percentOf(9999, 12)).toBe(1200);
  });
});
