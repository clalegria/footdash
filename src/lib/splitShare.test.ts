import { describe, expect, it } from "vitest";
import {
  clampShare,
  isCompact,
  railBottomOffset,
  shareFromDrag,
  shareOfRows,
} from "./splitShare.js";

describe("isCompact", () => {
  it("is matches mode when sized and shorter than the threshold", () => {
    expect(isCompact(0.2, 100, 250)).toBe(true);
    expect(isCompact(0.8, 250, 250)).toBe(false);
    expect(isCompact(1, 400, 250)).toBe(false);
  });

  it("never is for the default layout", () => {
    expect(isCompact(null, 100, 250)).toBe(false);
  });
});

describe("clampShare", () => {
  it("keeps the share inside 0 to 1", () => {
    expect(clampShare(-0.3)).toBe(0);
    expect(clampShare(0.4)).toBe(0.4);
    expect(clampShare(1.7)).toBe(1);
  });

  it("falls back to 1 for nonsense", () => {
    expect(clampShare(Number.NaN)).toBe(1);
  });
});

describe("shareOfRows", () => {
  it("is the tables' fraction of both rows", () => {
    expect(shareOfRows(300, 100)).toBe(0.75);
    expect(shareOfRows(0, 400)).toBe(0);
  });

  it("is 1 with nothing to share", () => {
    expect(shareOfRows(0, 0)).toBe(1);
  });
});

describe("shareFromDrag", () => {
  const base = { tablesPx: 200, calendarPx: 200, deltaScreenPx: 0 };

  it("moves the line with the pointer", () => {
    expect(shareFromDrag({ ...base, deltaScreenPx: 100 })).toBeCloseTo(0.75);
    expect(shareFromDrag({ ...base, deltaScreenPx: -100 })).toBeCloseTo(0.25);
  });

  it("goes all the way to either end", () => {
    expect(shareFromDrag({ ...base, deltaScreenPx: -900 })).toBe(0);
    expect(shareFromDrag({ ...base, deltaScreenPx: 900 })).toBe(1);
  });

  it("snaps to the ends when close", () => {
    expect(shareFromDrag({ ...base, deltaScreenPx: -195 })).toBe(0);
    expect(shareFromDrag({ ...base, deltaScreenPx: 195 })).toBe(1);
    expect(shareFromDrag({ ...base, deltaScreenPx: 160 })).toBeCloseTo(0.9);
  });

  it("is 1 with nothing to share", () => {
    expect(shareFromDrag({ tablesPx: 0, calendarPx: 0, deltaScreenPx: 10 })).toBe(1);
  });
});

describe("railBottomOffset", () => {
  const base = {
    calendarTop: 300,
    railTopHeight: 100,
    railBottomHeight: 60,
    areaHeight: 500,
    gap: 8,
  };

  it("follows the calendar's top", () => {
    expect(railBottomOffset(base)).toBe(300);
  });

  it("stops under the top rail and its gap", () => {
    expect(railBottomOffset({ ...base, calendarTop: 20 })).toBe(108);
  });

  it("stops where the rail would pass the area's end", () => {
    expect(railBottomOffset({ ...base, calendarTop: 495 })).toBe(440);
  });

  it("keeps the rails apart when the area is too short for both", () => {
    expect(railBottomOffset({ ...base, areaHeight: 120 })).toBe(108);
  });
});
