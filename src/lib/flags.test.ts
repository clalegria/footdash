import { describe, expect, it } from "vitest";
import { isContinentalFlag, isEuropeanFlag, showsTeamFlags } from "./flags";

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

describe("isContinentalFlag", () => {
  it("accepts the European flags and conmebol", () => {
    expect(isContinentalFlag("eu-ucl")).toBe(true);
    expect(isContinentalFlag("eu")).toBe(true);
    expect(isContinentalFlag("conmebol")).toBe(true);
  });

  it("accepts the other confederations and world", () => {
    for (const code of ["world", "caf", "afc", "concacaf", "ofc"]) {
      expect(isContinentalFlag(code)).toBe(true);
    }
  });

  it("rejects country codes and undefined", () => {
    expect(isContinentalFlag("br")).toBe(false);
    expect(isContinentalFlag("ar")).toBe(false);
    expect(isContinentalFlag(undefined)).toBe(false);
  });
});

describe("showsTeamFlags", () => {
  it("is true for national and continental competitions", () => {
    expect(showsTeamFlags({ tier: "N", flag: "eu" })).toBe(true);
    expect(showsTeamFlags({ tier: "N" })).toBe(true);
    expect(showsTeamFlags({ tier: "A", flag: "eu-ucl" })).toBe(true);
    expect(showsTeamFlags({ tier: "A", flag: "conmebol" })).toBe(true);
    expect(showsTeamFlags({ tier: "C", flag: "world" })).toBe(true);
  });

  it("is false for a domestic competition", () => {
    expect(showsTeamFlags({ tier: "A", flag: "pt" })).toBe(false);
  });
});
