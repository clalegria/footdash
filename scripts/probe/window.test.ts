import { describe, expect, it } from "vitest";
import { isInWindow, isoDay, monthsCovering, windowAround } from "./window.js";

const today = new Date("2026-11-21T12:00:00Z");

describe("windowAround / isInWindow", () => {
  const window = windowAround(today, 14, 14);

  it("spans the given days either side of today", () => {
    expect(isoDay(window.from)).toBe("2026-11-07");
    expect(isoDay(window.to)).toBe("2026-12-05");
  });

  it("includes dates inside and excludes dates outside", () => {
    expect(isInWindow("2026-11-21T20:00Z", window)).toBe(true);
    expect(isInWindow("2026-11-01T16:30Z", window)).toBe(false);
    expect(isInWindow("2026-12-20T20:00:00Z", window)).toBe(false);
  });
});

describe("monthsCovering", () => {
  it("lists each month the window touches", () => {
    expect(monthsCovering(windowAround(today, 14, 14))).toEqual(["202611", "202612"]);
  });

  it("crosses a year boundary", () => {
    const window = { from: new Date("2026-12-20T00:00Z"), to: new Date("2027-01-03T00:00Z") };
    expect(monthsCovering(window)).toEqual(["202612", "202701"]);
  });

  it("returns one month when the window fits inside it", () => {
    const window = { from: new Date("2026-11-02T00:00Z"), to: new Date("2026-11-20T00:00Z") };
    expect(monthsCovering(window)).toEqual(["202611"]);
  });
});
