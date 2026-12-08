import { describe, expect, it } from "vitest";
import {
  calendarDays,
  formatAge,
  formatDayKey,
  formatDuration,
  formatKickoffTime,
  formatLongDay,
  formatMatchDay,
  formatMonthYear,
  formatUpdated,
  madeiraDayKey,
} from "./time.js";

describe("formatMonthYear", () => {
  it("prints the short month and year in each language", () => {
    expect(formatMonthYear("2027-09-04T18:45:00Z")).toBe("Set 2027");
    expect(formatMonthYear("2027-09-04T18:45:00Z", "en")).toBe("Sep 2027");
  });

  it("uses the month in Madeira around midnight", () => {
    // 23:30 UTC on 31 August is 00:30 on 1 September in Madeira (UTC+1).
    expect(formatMonthYear("2027-08-31T23:30:00Z")).toBe("Set 2027");
  });
});

describe("formatMatchDay", () => {
  const now = new Date("2026-11-21T12:00:00Z");

  it("formats a winter date Portuguese-style", () => {
    expect(formatMatchDay("2026-11-21T20:00:00Z", now)).toBe("Sáb 21 Nov");
  });

  it("formats the same date English-style when asked", () => {
    expect(formatMatchDay("2026-11-21T20:00:00Z", now, "en")).toBe("Sat 21 Nov");
  });

  it("uses Madeira's date, not UTC's, around midnight in summer", () => {
    // 23:30 UTC on a Saturday in August is 00:30 Sunday in Madeira (UTC+1).
    expect(formatMatchDay("2026-08-22T23:30:00Z", now)).toBe("Dom 23 Ago");
  });

  it("adds the year beyond 180 days, in the past and in the future", () => {
    // 180 days before `now` is 2026-05-25, 180 days after is 2027-05-20.
    expect(formatMatchDay("2026-05-25T20:00:00Z", now, "en")).toBe("Mon 25 May");
    expect(formatMatchDay("2026-05-24T20:00:00Z", now, "en")).toBe("Sun 24 May 2026");
    expect(formatMatchDay("2027-05-20T20:00:00Z", now)).toBe("Qui 20 Mai");
    expect(formatMatchDay("2027-05-21T20:00:00Z", now)).toBe("Sex 21 Mai 2027");
    expect(formatMatchDay("2023-11-21T20:00:00Z", now)).toBe("Ter 21 Nov 2023");
  });
});

describe("formatKickoffTime", () => {
  it("shows UTC unchanged in winter (UTC+0)", () => {
    expect(formatKickoffTime("2026-11-21T20:00:00Z")).toBe("20:00");
  });

  it("adds an hour in summer (UTC+1), 24-hour clock", () => {
    expect(formatKickoffTime("2026-08-22T19:45:00Z")).toBe("20:45");
  });

  it("changes offset across the March DST change (Sunday 29 Mar 2026, 01:00 UTC)", () => {
    expect(formatKickoffTime("2026-03-29T00:30:00Z")).toBe("00:30");
    expect(formatKickoffTime("2026-03-29T01:30:00Z")).toBe("02:30");
  });

  it("changes offset across the October DST change (Sunday 25 Oct 2026, 01:00 UTC)", () => {
    expect(formatKickoffTime("2026-10-25T00:30:00Z")).toBe("01:30");
    expect(formatKickoffTime("2026-10-25T01:30:00Z")).toBe("01:30");
  });
});

describe("madeiraDayKey", () => {
  it("gives the Madeira day, not the UTC day, in summer", () => {
    expect(madeiraDayKey("2026-08-22T23:30:00Z")).toBe("2026-08-23");
  });

  it("matches the UTC day in winter", () => {
    expect(madeiraDayKey("2026-11-21T23:30:00Z")).toBe("2026-11-21");
  });
});

describe("calendarDays", () => {
  it("lists today minus 3 to today plus 3, today in the middle", () => {
    const days = calendarDays("2026-11-22T09:00:00Z");
    expect(days.map((d) => d.key)).toEqual([
      "2026-11-19",
      "2026-11-20",
      "2026-11-21",
      "2026-11-22",
      "2026-11-23",
      "2026-11-24",
      "2026-11-25",
    ]);
    expect(days.map((d) => d.offset)).toEqual([-3, -2, -1, 0, 1, 2, 3]);
  });

  it("slides the window with a shift, offsets staying relative to the real today", () => {
    const days = calendarDays("2026-11-22T09:00:00Z", 3, 3, 2);
    expect(days.map((d) => d.key)).toEqual([
      "2026-11-21",
      "2026-11-22",
      "2026-11-23",
      "2026-11-24",
      "2026-11-25",
      "2026-11-26",
      "2026-11-27",
    ]);
    expect(days.map((d) => d.offset)).toEqual([-1, 0, 1, 2, 3, 4, 5]);
  });

  it("has no offset 0 when the window is shifted past today", () => {
    const days = calendarDays("2026-11-22T09:00:00Z", 3, 3, -5);
    expect(days.some((d) => d.offset === 0)).toBe(false);
    expect(days[0]?.key).toBe("2026-11-14");
  });

  it("takes today from Madeira's clock", () => {
    // 23:30 UTC in August is already the next day in Madeira.
    const days = calendarDays("2026-08-22T23:30:00Z");
    expect(days.find((d) => d.offset === 0)?.key).toBe("2026-08-23");
  });

  it("has one entry per calendar day across the March DST change", () => {
    const days = calendarDays("2026-03-29T12:00:00Z");
    expect(days.map((d) => d.key)).toEqual([
      "2026-03-26",
      "2026-03-27",
      "2026-03-28",
      "2026-03-29",
      "2026-03-30",
      "2026-03-31",
      "2026-04-01",
    ]);
  });

  it("has one entry per calendar day across the October DST change", () => {
    const days = calendarDays("2026-10-25T12:00:00Z");
    expect(days.map((d) => d.key)).toEqual([
      "2026-10-22",
      "2026-10-23",
      "2026-10-24",
      "2026-10-25",
      "2026-10-26",
      "2026-10-27",
      "2026-10-28",
    ]);
  });
});

describe("formatDayKey", () => {
  it("follows the language", () => {
    const now = new Date("2026-11-21T12:00:00Z");
    expect(formatDayKey("2026-11-21", now, "pt")).toBe("Sáb 21 Nov");
    expect(formatDayKey("2026-11-21", now, "en")).toBe("Sat 21 Nov");
  });

  it("adds the year beyond 180 days, either way", () => {
    const now = new Date("2026-11-21T12:00:00Z");
    // 180 days before 2026-11-21 is 2026-05-25, 180 days after is 2027-05-20.
    expect(formatDayKey("2026-05-25", now, "en")).toBe("Mon 25 May");
    expect(formatDayKey("2026-05-24", now, "en")).toBe("Sun 24 May 2026");
    expect(formatDayKey("2027-05-20", now, "pt")).toBe("Qui 20 Mai");
    expect(formatDayKey("2027-05-21", now, "pt")).toBe("Sex 21 Mai 2027");
  });
});

describe("formatUpdated", () => {
  it("shows day and Madeira time in Portuguese", () => {
    expect(formatUpdated("2026-11-21T14:05:00Z")).toBe("Sáb 21 Nov, 14:05");
  });

  it("shows the same instant in English", () => {
    expect(formatUpdated("2026-11-21T14:05:00Z", "en")).toBe("Sat 21 Nov, 14:05");
  });

  it("adds an hour in summer (UTC+1)", () => {
    expect(formatUpdated("2026-08-22T23:30:00Z")).toBe("Dom 23 Ago, 00:30");
  });
});

describe("formatLongDay", () => {
  it("writes the whole date, in either language", () => {
    expect(formatLongDay("2026-11-29", "en")).toBe("29 November 2026");
    expect(formatLongDay("2026-11-29", "pt")).toBe("29 de novembro de 2026");
  });
});

describe("daylight saving boundaries", () => {
  it("jumps from 00:59 to 02:00 when Madeira springs forward", () => {
    expect(formatKickoffTime("2026-03-29T00:59:00Z")).toBe("00:59");
    expect(formatKickoffTime("2026-03-29T01:00:00Z")).toBe("02:00");
  });

  it("repeats the hour when Madeira falls back", () => {
    expect(formatKickoffTime("2026-10-25T00:59:00Z")).toBe("01:59");
    expect(formatKickoffTime("2026-10-25T01:00:00Z")).toBe("01:00");
  });
});

describe("formatAge", () => {
  const now = new Date("2026-12-08T12:00:00Z");

  it("counts minutes under an hour", () => {
    expect(formatAge("2026-12-08T11:48:00Z", now)).toBe("há 12 min");
    expect(formatAge("2026-12-08T11:48:00Z", now, "en")).toBe("12 min ago");
  });

  it("counts hours under a day", () => {
    expect(formatAge("2026-12-08T09:00:00Z", now)).toBe("há 3 h");
    expect(formatAge("2026-12-08T09:00:00Z", now, "en")).toBe("3 h ago");
  });

  it("shows the short date from a day on", () => {
    expect(formatAge("2026-11-21T14:05:00Z", now)).toBe("Sáb 21 Nov");
    expect(formatAge("2026-11-21T14:05:00Z", now, "en")).toBe("Sat 21 Nov");
  });

  it("treats a time ahead of now as just now", () => {
    expect(formatAge("2026-12-08T12:05:00Z", now, "en")).toBe("0 min ago");
  });
});

describe("formatDuration", () => {
  it("prints minutes and seconds under an hour", () => {
    expect(formatDuration(724)).toBe("12:04");
    expect(formatDuration(59)).toBe("0:59");
  });

  it("adds hours from an hour on", () => {
    expect(formatDuration(3723)).toBe("1:02:03");
  });
});
