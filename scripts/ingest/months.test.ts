import { describe, expect, it } from "vitest";
import { cupMonths, MAX_MONTHS, monthOf, monthsToFetch, qualifyingMonths } from "./months.js";

describe("monthOf", () => {
  it("is the UTC year and month", () => {
    expect(monthOf(new Date("2026-11-22T10:00:00Z"))).toBe("202611");
    expect(monthOf(new Date("2026-12-31T23:59:00Z"))).toBe("202612");
  });
});

describe("monthsToFetch", () => {
  const seasonStart = "2026-07-01T04:00Z"; // as ESPN writes it, no seconds

  it("runs from the season's first month to the month holding now + the future window", () => {
    const now = new Date("2026-11-22T12:00:00Z");
    // 22 Nov + 7 days is 29 Nov: still November.
    expect(monthsToFetch(seasonStart, now, 7)).toEqual([
      "202607",
      "202608",
      "202609",
      "202610",
      "202611",
    ]);
  });

  it("includes the next month when the future window crosses into it", () => {
    const now = new Date("2026-11-27T12:00:00Z");
    const months = monthsToFetch(seasonStart, now, 7);
    expect(months.at(-1)).toBe("202612");
    expect(months[0]).toBe("202607");
  });

  it("crosses a year boundary", () => {
    const now = new Date("2027-01-02T12:00:00Z");
    const months = monthsToFetch(seasonStart, now, 7);
    expect(months).toContain("202612");
    expect(months).toContain("202701");
    expect(months).toEqual([...months].sort());
  });

  it("is just the current month when the season starts this month", () => {
    const now = new Date("2026-07-10T12:00:00Z");
    expect(monthsToFetch(seasonStart, now, 7)).toEqual(["202607"]);
  });

  it("caps an old season at MAX_MONTHS, keeping the latest", () => {
    const now = new Date("2026-11-22T12:00:00Z");
    const months = monthsToFetch("2024-08-01T04:00Z", now, 7);
    expect(months).toHaveLength(MAX_MONTHS);
    expect(months.at(-1)).toBe("202611");
  });

  it("falls back to the last window month when the season starts after the window", () => {
    const now = new Date("2026-05-20T12:00:00Z");
    expect(monthsToFetch(seasonStart, now, 7)).toEqual(["202605"]);
  });
});

describe("cupMonths", () => {
  const seasonStart = "2026-07-01T04:00Z";
  const now = new Date("2026-11-22T12:00:00Z");

  it("is only the window's months once the cup has phases", () => {
    expect(cupMonths(seasonStart, now, 14, 14, false)).toEqual(["202611", "202612"]);
  });

  it("is every month from the season start while the cup has no phases", () => {
    expect(cupMonths(seasonStart, now, 14, 14, true)).toEqual(monthsToFetch(seasonStart, now, 14));
    expect(cupMonths(seasonStart, now, 14, 14, true)[0]).toBe("202607");
  });
});

describe("qualifyingMonths", () => {
  const start = "2026-06-01T04:00Z";

  it("stops at the end of the calendar when that is before now + futureDays", () => {
    const now = new Date("2026-12-06T12:00:00Z");
    expect(qualifyingMonths(start, "2026-08-31T22:00:00Z", now, 7)).toEqual([
      "202606",
      "202607",
      "202608",
    ]);
  });

  it("stops at now + futureDays when that comes first", () => {
    const now = new Date("2026-07-10T12:00:00Z");
    expect(qualifyingMonths(start, "2026-08-31T22:00:00Z", now, 7)).toEqual(["202606", "202607"]);
  });

  it("uses only now + futureDays without a calendar", () => {
    const now = new Date("2026-07-10T12:00:00Z");
    expect(qualifyingMonths(start, null, now, 30)).toEqual(["202606", "202607", "202608"]);
  });
});
