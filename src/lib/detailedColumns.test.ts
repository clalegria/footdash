import { describe, expect, it } from "vitest";
import { parseDetailed } from "./detailedColumns.js";

describe("parseDetailed", () => {
  it("reads the stored flag", () => {
    expect(parseDetailed("true")).toBe(true);
    expect(parseDetailed("false")).toBe(false);
  });

  it("is on for nothing stored", () => {
    expect(parseDetailed(null)).toBe(true);
  });

  it("is on for broken or foreign values", () => {
    expect(parseDetailed("no")).toBe(true);
    expect(parseDetailed("0")).toBe(true);
    expect(parseDetailed("")).toBe(true);
  });
});
