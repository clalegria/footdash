import { describe, expect, it } from "vitest";
import { parseCompact } from "./tableMode.js";

describe("parseCompact", () => {
  it("reads the stored flag", () => {
    expect(parseCompact("true")).toBe(true);
    expect(parseCompact("false")).toBe(false);
  });

  it("is off for nothing stored", () => {
    expect(parseCompact(null)).toBe(false);
  });

  it("is off for broken or foreign values", () => {
    expect(parseCompact("yes")).toBe(false);
    expect(parseCompact("1")).toBe(false);
  });
});
