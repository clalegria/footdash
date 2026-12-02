import { describe, expect, it } from "vitest";
import {
  DRAG_MIN_PX,
  DRAG_PAGE_FRACTION,
  daysBetween,
  dayWindow,
  dragTargetSlot,
  isDrag,
  realPageAt,
  slotAt,
  startIndexFor,
  wrapTarget,
} from "./phonePager.js";

describe("league pager slots", () => {
  it("rounds a scroll position to the nearest slot", () => {
    expect(slotAt(0, 300)).toBe(0);
    expect(slotAt(149, 300)).toBe(0);
    expect(slotAt(151, 300)).toBe(1);
    expect(slotAt(600, 300)).toBe(2);
    expect(slotAt(10, 0)).toBe(0);
  });

  it("jumps from a clone to the real page, nowhere from a real page", () => {
    // 3 real pages: slots 0 (clone of page 3), 1-3 real, 4 (clone of page 1).
    expect(wrapTarget(0, 3)).toBe(3);
    expect(wrapTarget(4, 3)).toBe(1);
    expect(wrapTarget(1, 3)).toBeNull();
    expect(wrapTarget(3, 3)).toBeNull();
  });

  it("never wraps a single page", () => {
    expect(wrapTarget(0, 1)).toBeNull();
    expect(wrapTarget(0, 0)).toBeNull();
  });

  it("maps a slot to the real page it shows", () => {
    expect(realPageAt(0, 3)).toBe(2);
    expect(realPageAt(1, 3)).toBe(0);
    expect(realPageAt(3, 3)).toBe(2);
    expect(realPageAt(4, 3)).toBe(0);
    expect(realPageAt(0, 1)).toBe(0);
  });
});

describe("day pager", () => {
  it("counts days between keys, across a month end", () => {
    expect(daysBetween("2026-11-28", "2026-12-02")).toBe(4);
    expect(daysBetween("2026-12-02", "2026-11-30")).toBe(-2);
    expect(daysBetween("2026-12-02", "2026-12-02")).toBe(0);
  });

  it("spans the snapshot's days and always includes today", () => {
    const range = { first: "2026-11-29", last: "2026-12-10" };
    expect(dayWindow(range, "2026-12-02")).toEqual({ before: 3, after: 8 });
    // Today outside the range on either side still shows.
    expect(dayWindow(range, "2026-12-15")).toEqual({ before: 16, after: 0 });
    expect(dayWindow(range, "2026-11-20")).toEqual({ before: 0, after: 20 });
    expect(dayWindow(null, "2026-12-02")).toEqual({ before: 0, after: 0 });
  });

  it("finds the first day on or after today", () => {
    const keys = ["2026-11-30", "2026-12-01", "2026-12-03", "2026-12-05"];
    expect(startIndexFor(keys, "2026-12-03")).toBe(2);
    expect(startIndexFor(keys, "2026-12-02")).toBe(2);
    expect(startIndexFor(keys, "2026-11-01")).toBe(0);
    expect(startIndexFor(keys, "2026-12-09")).toBe(3);
    expect(startIndexFor([], "2026-12-09")).toBe(0);
  });
});

describe("mouse drag", () => {
  const width = 400;
  const slots = 5;

  it("is a drag only past the minimum distance, either way", () => {
    expect(isDrag(DRAG_MIN_PX)).toBe(false);
    expect(isDrag(DRAG_MIN_PX + 1)).toBe(true);
    expect(isDrag(-(DRAG_MIN_PX + 1))).toBe(true);
  });

  it("stays on the page for a short drag", () => {
    const short = width * DRAG_PAGE_FRACTION - 1;
    expect(dragTargetSlot(2, -short, width, slots)).toBe(2);
    expect(dragTargetSlot(2, short, width, slots)).toBe(2);
  });

  it("goes to the next page dragging left and the previous dragging right", () => {
    const far = width * DRAG_PAGE_FRACTION + 1;
    expect(dragTargetSlot(2, -far, width, slots)).toBe(3);
    expect(dragTargetSlot(2, far, width, slots)).toBe(1);
  });

  it("moves only one page however far the drag", () => {
    expect(dragTargetSlot(2, -width * 3, width, slots)).toBe(3);
  });

  it("never leaves the strip", () => {
    const far = width * DRAG_PAGE_FRACTION + 1;
    expect(dragTargetSlot(0, far, width, slots)).toBe(0);
    expect(dragTargetSlot(slots - 1, -far, width, slots)).toBe(slots - 1);
  });

  it("stays put with no width", () => {
    expect(dragTargetSlot(1, -100, 0, slots)).toBe(1);
  });
});
