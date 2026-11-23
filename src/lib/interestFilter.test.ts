import { describe, expect, it } from "vitest";
import { parseInterestFilter } from "./interestFilter.js";

describe("parseInterestFilter", () => {
  it("reads the stored values", () => {
    expect(parseInterestFilter("all")).toBe("all");
    expect(parseInterestFilter("main")).toBe("main");
    expect(parseInterestFilter("mainSecondary")).toBe("mainSecondary");
  });

  it("gives all for nothing stored or an unknown value", () => {
    expect(parseInterestFilter(null)).toBe("all");
    expect(parseInterestFilter("")).toBe("all");
    expect(parseInterestFilter("everything")).toBe("all");
  });
});
