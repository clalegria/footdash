import { describe, expect, it } from "vitest";
import { parseLiveSetting } from "./liveSetting.js";

describe("parseLiveSetting", () => {
  it("reads the stored flag", () => {
    expect(parseLiveSetting("true")).toBe(true);
    expect(parseLiveSetting("false")).toBe(false);
  });

  it("is on for nothing stored", () => {
    expect(parseLiveSetting(null)).toBe(true);
  });

  it("is on for broken or foreign values", () => {
    expect(parseLiveSetting("no")).toBe(true);
    expect(parseLiveSetting("0")).toBe(true);
  });
});
