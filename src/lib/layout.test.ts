import { describe, expect, it } from "vitest";
import {
  CALENDAR_DAYS_MAX,
  CALENDAR_DAYS_MIN,
  DEFAULT_CALENDAR_DAYS,
  DEFAULT_TOP_COLUMNS,
  daysAround,
  parseCalendarDays,
  parseTopColumns,
  TOP_COLUMNS_MAX,
  TOP_COLUMNS_MIN,
} from "./layout.js";

describe("parseTopColumns", () => {
  it("falls back for null, empty and junk", () => {
    expect(parseTopColumns(null)).toBe(DEFAULT_TOP_COLUMNS);
    expect(parseTopColumns("")).toBe(DEFAULT_TOP_COLUMNS);
    expect(parseTopColumns("abc")).toBe(DEFAULT_TOP_COLUMNS);
  });

  it("falls back when out of range", () => {
    expect(parseTopColumns("2")).toBe(DEFAULT_TOP_COLUMNS);
    expect(parseTopColumns("9")).toBe(DEFAULT_TOP_COLUMNS);
  });

  it("falls back for a non-integer", () => {
    expect(parseTopColumns("4.5")).toBe(DEFAULT_TOP_COLUMNS);
  });

  it("accepts the limits and values between", () => {
    expect(parseTopColumns(String(TOP_COLUMNS_MIN))).toBe(TOP_COLUMNS_MIN);
    expect(parseTopColumns(String(TOP_COLUMNS_MAX))).toBe(TOP_COLUMNS_MAX);
    expect(parseTopColumns("5")).toBe(5);
  });
});

describe("parseCalendarDays", () => {
  it("falls back for null, empty and junk", () => {
    expect(parseCalendarDays(null)).toBe(DEFAULT_CALENDAR_DAYS);
    expect(parseCalendarDays(" ")).toBe(DEFAULT_CALENDAR_DAYS);
    expect(parseCalendarDays("x")).toBe(DEFAULT_CALENDAR_DAYS);
  });

  it("falls back when out of range or not an integer", () => {
    expect(parseCalendarDays("2")).toBe(DEFAULT_CALENDAR_DAYS);
    expect(parseCalendarDays("10")).toBe(DEFAULT_CALENDAR_DAYS);
    expect(parseCalendarDays("6.5")).toBe(DEFAULT_CALENDAR_DAYS);
  });

  it("accepts the limits and values between", () => {
    expect(parseCalendarDays(String(CALENDAR_DAYS_MIN))).toBe(CALENDAR_DAYS_MIN);
    expect(parseCalendarDays(String(CALENDAR_DAYS_MAX))).toBe(CALENDAR_DAYS_MAX);
    expect(parseCalendarDays("5")).toBe(5);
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
