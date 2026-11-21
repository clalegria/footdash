import { describe, expect, it } from "vitest";
import { formatKickoffTime, formatMatchDay } from "./time.js";

describe("formatMatchDay", () => {
  it("formats a winter date Portuguese-style", () => {
    expect(formatMatchDay("2026-11-21T20:00:00Z")).toBe("sáb 21 nov");
  });

  it("uses Madeira's date, not UTC's, around midnight in summer", () => {
    // 23:30 UTC on a Saturday in August is 00:30 Sunday in Madeira (UTC+1).
    expect(formatMatchDay("2026-08-22T23:30:00Z")).toBe("dom 23 ago");
  });
});

describe("formatKickoffTime", () => {
  it("shows UTC unchanged in winter (UTC+0)", () => {
    expect(formatKickoffTime("2026-11-21T20:00:00Z")).toBe("20:00");
  });

  it("adds an hour in summer (UTC+1), 24-hour clock", () => {
    expect(formatKickoffTime("2026-08-22T19:45:00Z")).toBe("20:45");
  });
});
