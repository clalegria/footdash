import { describe, expect, it } from "vitest";
import { parseGoalsOpen } from "./goalsToggle.js";

describe("parseGoalsOpen", () => {
  it("reads the stored flag", () => {
    expect(parseGoalsOpen("true")).toBe(true);
    expect(parseGoalsOpen("false")).toBe(false);
  });

  it("is off for nothing stored", () => {
    expect(parseGoalsOpen(null)).toBe(false);
  });

  it("is off for broken or foreign values", () => {
    expect(parseGoalsOpen("yes")).toBe(false);
    expect(parseGoalsOpen("1")).toBe(false);
  });
});
