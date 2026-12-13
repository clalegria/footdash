import { describe, expect, it } from "vitest";
import {
  COLUMN_GAP,
  daysAround,
  fitCount,
  fitLayout,
  MIN_COLUMN_WIDTH,
  MIN_COLUMN_WIDTH_SIMPLE,
  PAGE_CHROME_WIDTH,
} from "./layout.js";

describe("fitCount", () => {
  it("fits whole items with their gaps", () => {
    // 3 x 100 + 2 x 10 = 320 exactly.
    expect(fitCount(320, 100, 10)).toBe(3);
    expect(fitCount(319, 100, 10)).toBe(2);
  });

  it("is never less than 1", () => {
    expect(fitCount(50, 340, 8)).toBe(1);
    expect(fitCount(-20, 340, 8)).toBe(1);
  });
});

describe("fitLayout", () => {
  it("gives 7 days and room for 8 tables on 1440p at zoom 1", () => {
    expect(fitLayout(2560, 1)).toEqual({ topColumns: 8, calendarDays: 7 });
  });

  it("gives 5 and 5 on a 1080p laptop at 125% Windows scaling", () => {
    expect(fitLayout(1536, 1)).toEqual({ topColumns: 5, calendarDays: 5 });
  });

  it("gives 6 and 6 on 1080p at 100%", () => {
    expect(fitLayout(1920, 1)).toEqual({ topColumns: 6, calendarDays: 6 });
  });

  it("fits more when zoomed out", () => {
    // 1920 / 0.9 - 68 = 2065px: 7 tables and 7 days.
    expect(fitLayout(1920, 0.9)).toEqual({ topColumns: 7, calendarDays: 7 });
  });

  it("keeps 7 and 7 below the desktop layout", () => {
    expect(fitLayout(559, 1)).toEqual({ topColumns: 7, calendarDays: 7 });
    expect(fitLayout(390, 1)).toEqual({ topColumns: 7, calendarDays: 7 });
  });

  it("fits from 560px up, with at least 1 table and 3 days", () => {
    expect(fitLayout(560, 1)).toEqual({ topColumns: 1, calendarDays: 3 });
    expect(fitLayout(768, 1)).toEqual({ topColumns: 2, calendarDays: 3 });
    expect(fitLayout(1200, 1)).toEqual({ topColumns: 3, calendarDays: 4 });
    expect(fitLayout(1200, 1.4)).toEqual({ topColumns: 2, calendarDays: 3 });
  });

  it("shows at most 7 days", () => {
    const wide = fitLayout(5120, 1);
    expect(wide.calendarDays).toBe(7);
    expect(wide.topColumns).toBeGreaterThan(9);
  });
});

describe("fitLayout without detailed columns", () => {
  it("needs less width per table, so more fit than with them", () => {
    expect(MIN_COLUMN_WIDTH_SIMPLE).toBeLessThan(MIN_COLUMN_WIDTH);
    const available = 1920 - PAGE_CHROME_WIDTH;
    const detailed = fitLayout(1920, 1, true).topColumns;
    const simple = fitLayout(1920, 1, false).topColumns;
    expect(detailed).toBe(fitCount(available, MIN_COLUMN_WIDTH, COLUMN_GAP));
    expect(simple).toBe(fitCount(available, MIN_COLUMN_WIDTH_SIMPLE, COLUMN_GAP));
    expect(simple).toBeGreaterThan(detailed);
  });

  it("never gives fewer tables than with the details, and leaves days alone", () => {
    for (const width of [1200, 1536, 1920, 2560]) {
      expect(fitLayout(width, 1, false).topColumns).toBeGreaterThanOrEqual(
        fitLayout(width, 1, true).topColumns,
      );
      expect(fitLayout(width, 1, false).calendarDays).toBe(fitLayout(width, 1, true).calendarDays);
    }
  });

  it("keeps 7 and 7 below the desktop layout", () => {
    expect(fitLayout(559, 1, false)).toEqual({ topColumns: 7, calendarDays: 7 });
  });
});

describe("daysAround", () => {
  it("splits an odd count evenly around today", () => {
    expect(daysAround(3)).toEqual({ before: 1, after: 1 });
    expect(daysAround(7)).toEqual({ before: 3, after: 3 });
    expect(daysAround(9)).toEqual({ before: 4, after: 4 });
  });

  it("gives the extra day of an even count to the future", () => {
    expect(daysAround(4)).toEqual({ before: 1, after: 2 });
  });
});
