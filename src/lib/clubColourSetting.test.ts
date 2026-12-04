import { describe, expect, it } from "vitest";
import { parseClubColours } from "./clubColourSetting.js";

describe("parseClubColours", () => {
  it("reads the stored flag", () => {
    expect(parseClubColours("true")).toBe(true);
    expect(parseClubColours("false")).toBe(false);
  });

  it("is on for nothing stored", () => {
    expect(parseClubColours(null)).toBe(true);
  });

  it("is on for broken or foreign values", () => {
    expect(parseClubColours("no")).toBe(true);
    expect(parseClubColours("0")).toBe(true);
  });
});
