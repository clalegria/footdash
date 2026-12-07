import { describe, expect, it } from "vitest";
import { flagUrl } from "./flagFiles.js";

describe("flagUrl", () => {
  it("has a file for codes like ci, gb-eng and xk, and none for an unknown code", () => {
    expect(flagUrl("ci")).toContain("ci.svg");
    expect(flagUrl("gb-eng")).toContain("gb-eng.svg");
    expect(flagUrl("xk")).toContain("xk.svg");
    expect(flagUrl("nope")).toBeUndefined();
    expect(flagUrl("conmebol")).toBeUndefined();
  });
});
