import { describe, expect, it } from "vitest";
import { DEFAULT_ZOOM, parseZoom, ZOOM_MAX, ZOOM_MIN } from "./zoom.js";

describe("parseZoom", () => {
  it("reads a stored number", () => {
    expect(parseZoom("1.2")).toBe(1.2);
  });

  it("falls back for nothing stored or an empty value", () => {
    expect(parseZoom(null)).toBe(DEFAULT_ZOOM);
    expect(parseZoom("")).toBe(DEFAULT_ZOOM);
  });

  it("falls back for broken or foreign values", () => {
    expect(parseZoom("abc")).toBe(DEFAULT_ZOOM);
    expect(parseZoom("Infinity")).toBe(DEFAULT_ZOOM);
  });

  it("clamps to the limits", () => {
    expect(parseZoom("0.1")).toBe(ZOOM_MIN);
    expect(parseZoom("5")).toBe(ZOOM_MAX);
  });

  it("rounds to two decimals", () => {
    expect(parseZoom("1.0749999")).toBe(1.07);
    expect(parseZoom("1.234")).toBe(1.23);
  });
});
