import { describe, expect, it } from "vitest";
import { parseShare } from "./tableMode.js";

describe("parseShare", () => {
  it("reads a stored number", () => {
    expect(parseShare("0")).toBe(0);
    expect(parseShare("0.35")).toBe(0.35);
    expect(parseShare("1")).toBe(1);
  });

  it("clamps numbers outside 0 to 1", () => {
    expect(parseShare("-2")).toBe(0);
    expect(parseShare("3")).toBe(1);
  });

  it("is null for nothing stored or broken values", () => {
    expect(parseShare(null)).toBeNull();
    expect(parseShare("")).toBeNull();
    expect(parseShare("true")).toBeNull();
    expect(parseShare("abc")).toBeNull();
  });
});
