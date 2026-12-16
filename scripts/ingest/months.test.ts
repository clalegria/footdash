import { describe, expect, it } from "vitest";
import { loadTeams } from "../lib/config.js";
import {
  cupMonths,
  MAX_MONTHS,
  monthOf,
  monthsToFetch,
  nationalMonths,
  qualifyingMonths,
} from "./months.js";
import { normalizeScoreboard } from "./providers/espn/normalize.js";
import { createTeamResolver } from "./teamIdentity.js";
import { loadEspnFixture } from "./testFixtures.js";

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
    expect(cupMonths(seasonStart, now, 14, 14, false, null)).toEqual(["202611", "202612"]);
  });

  it("is every month from the season start while the cup has no phases", () => {
    expect(cupMonths(seasonStart, now, 14, 14, true, null)).toEqual(
      monthsToFetch(seasonStart, now, 14),
    );
    expect(cupMonths(seasonStart, now, 14, 14, true, null)[0]).toBe("202607");
  });

  it("stops at the end of the calendar for a whole-season fetch", () => {
    // An occasional cup: last edition Jan-Jul 2025, long before now.
    const cwcNow = new Date("2026-12-16T12:00:00Z");
    expect(cupMonths("2025-01-01T00:00Z", cwcNow, 14, 14, true, "2025-08-01T00:00Z")).toEqual([
      "202501",
      "202502",
      "202503",
      "202504",
      "202505",
      "202506",
      "202507",
      "202508",
    ]);
  });

  it("ignores the calendar end when only the window is fetched", () => {
    expect(cupMonths(seasonStart, now, 14, 14, false, "2026-08-01T00:00Z")).toEqual([
      "202611",
      "202612",
    ]);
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

describe("nationalMonths", () => {
  const seasonStart = "2024-06-01T04:00Z";
  const calendarEnd = "2024-07-15T23:00:00.000Z";

  it("stops at the end of the calendar when the season is over", () => {
    const now = new Date("2026-12-07T12:00:00Z");
    expect(nationalMonths(seasonStart, calendarEnd, [], now, 14)).toEqual(["202406", "202407"]);
  });

  it("stops at now + futureDays when the calendar runs further", () => {
    const now = new Date("2026-11-22T12:00:00Z");
    const months = nationalMonths("2026-06-01T04:00Z", "2028-04-01T03:59:00.000Z", [], now, 14);
    expect(months[0]).toBe("202606");
    expect(months.at(-1)).toBe("202612");
  });

  it("behaves like monthsToFetch with no calendar", () => {
    const now = new Date("2026-11-22T12:00:00Z");
    expect(nationalMonths("2026-07-01T04:00Z", null, [], now, 7)).toEqual(
      monthsToFetch("2026-07-01T04:00Z", now, 7),
    );
  });

  it("reads the calendar end and season start from a real Nations League scoreboard", () => {
    const board = normalizeScoreboard(
      loadEspnFixture("unl-scoreboard-202611"),
      "nations-league",
      createTeamResolver(loadTeams().teams),
      "tournament",
    );
    if (!board.ok) throw new Error(board.error);
    const now = new Date("2026-11-22T12:00:00Z");
    const months = nationalMonths(
      board.data.seasonStartUtc,
      board.data.calendarEndUtc,
      board.data.calendarEntryEndsUtc,
      now,
      14,
    );
    expect(months[0]).toBe(monthOf(new Date(board.data.seasonStartUtc)));
    // The quarter-finals entry runs to 2027-04-01 (06:59 UTC), so April is the last month.
    expect(months.at(-1)).toBe("202704");
  });

  it("reads each calendar entry's end, in calendar order", () => {
    const board = normalizeScoreboard(
      loadEspnFixture("unl-scoreboard-202611"),
      "nations-league",
      createTeamResolver(loadTeams().teams),
      "tournament",
    );
    if (!board.ok) throw new Error(board.error);
    expect(board.data.calendarEntryEndsUtc.slice(0, 3)).toEqual([
      "2026-11-19T07:59:00.000Z",
      "2027-04-01T06:59:00.000Z",
      "2028-04-03T06:59:00.000Z",
    ]);
    expect(board.data.calendarEntryEndsUtc).toHaveLength(6);
  });

  it("runs to the end of the current entry, never past the calendar", () => {
    const ends = [
      "2026-11-19T07:59:00.000Z",
      "2027-04-01T06:59:00.000Z",
      "2028-04-03T06:59:00.000Z",
    ];
    const now = new Date("2026-12-07T12:00:00Z");
    expect(
      nationalMonths("2026-04-02T07:00Z", "2028-04-01T03:59:00.000Z", ends, now, 14).at(-1),
    ).toBe("202704");
    // An edition whose last entry ended before now stays bounded by the calendar.
    const euro = ["2024-06-14T00:00:00.000Z", "2024-07-15T23:00:00.000Z"];
    expect(nationalMonths("2024-06-01T04:00Z", "2024-07-15T23:00:00.000Z", euro, now, 14)).toEqual([
      "202406",
      "202407",
    ]);
  });
});
