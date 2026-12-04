import { describe, expect, it } from "vitest";
import {
  contrastRatio,
  faintPerTheme,
  pickedProps,
  relativeLuminance,
  textOn,
  washProps,
} from "./clubColour.js";

describe("contrastRatio", () => {
  it("is 21 for black on white and 1 for the same colour", () => {
    expect(relativeLuminance("#ffffff")).toBeCloseTo(1, 5);
    expect(relativeLuminance("#000000")).toBe(0);
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrastRatio("#99c5ea", "#99c5ea")).toBeCloseTo(1, 5);
  });
});

describe("textOn", () => {
  it("picks white on dark blue and black on yellow", () => {
    expect(textOn("#0000dd")).toBe("#ffffff");
    expect(textOn("#ffea01")).toBe("#111418");
  });
});

describe("faintPerTheme", () => {
  it("flags white on light only, black on dark only", () => {
    expect(faintPerTheme("#ffffff")).toEqual({ light: true, dark: false });
    expect(faintPerTheme("#000000")).toEqual({ light: false, dark: true });
  });

  it("flags neither for a mid colour", () => {
    expect(faintPerTheme("#ca281d")).toEqual({ light: false, dark: false });
    // Yellow and light blue stay themselves on the light card.
    expect(faintPerTheme("#ffea01")).toEqual({ light: false, dark: false });
    expect(faintPerTheme("#99c5ea")).toEqual({ light: false, dark: false });
  });
});

describe("props", () => {
  it("returns nothing without a colour", () => {
    expect(washProps(undefined)).toBeUndefined();
    expect(pickedProps(undefined)).toBeUndefined();
  });

  it("carries the faint classes and the custom properties", () => {
    expect(washProps("#ffffff")?.className).toBe("club-wash faint-light");
    expect(pickedProps("#000000")?.className).toBe("sel-colour faint-dark");
    expect(pickedProps("#0000dd")?.style).toEqual({ "--c": "#0000dd", "--on-c": "#ffffff" });
  });
});
