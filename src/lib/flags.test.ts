import { describe, expect, it } from "vitest";
import { isEuropeanFlag } from "./flags";

describe("isEuropeanFlag", () => {
  it("accepts eu and the eu-* variants", () => {
    expect(isEuropeanFlag("eu")).toBe(true);
    expect(isEuropeanFlag("eu-ucl")).toBe(true);
    expect(isEuropeanFlag("eu-uel")).toBe(true);
    expect(isEuropeanFlag("eu-uecl")).toBe(true);
  });

  it("rejects country codes and undefined", () => {
    expect(isEuropeanFlag("pt")).toBe(false);
    expect(isEuropeanFlag("gb-eng")).toBe(false);
    expect(isEuropeanFlag("eur")).toBe(false);
    expect(isEuropeanFlag(undefined)).toBe(false);
  });
});
