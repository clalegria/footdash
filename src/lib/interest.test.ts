import { describe, expect, it } from "vitest";
import type { Match } from "../model.js";
import {
  type InterestFilter,
  matchInterest,
  passesInterestFilter,
  sortByInterest,
} from "./dashboard.js";

function between(homeId: string, awayId: string): Match {
  return {
    id: `${homeId}-${awayId}`,
    competitionId: "x",
    kickoffUtc: "2026-11-22T12:00:00Z",
    status: "SCHEDULED",
    home: { id: homeId, name: homeId },
    away: { id: awayId, name: awayId },
    importance: 0,
    source: "espn",
  };
}

const main = new Set(["main-1", "main-2"]);
const secondary = new Set(["sec-1", "sec-2"]);

describe("matchInterest", () => {
  const cases: Array<[string, string, number]> = [
    ["main-1", "main-2", 4],
    ["main-1", "sec-1", 3],
    ["main-1", "other-1", 2],
    ["sec-1", "sec-2", 2],
    ["sec-1", "other-1", 1],
    ["other-1", "other-2", 0],
  ];

  for (const [a, b, expected] of cases) {
    it(`scores ${a} v ${b} as ${expected}, home or away`, () => {
      expect(matchInterest(between(a, b), main, secondary)).toBe(expected);
      expect(matchInterest(between(b, a), main, secondary)).toBe(expected);
    });
  }
});

describe("sortByInterest", () => {
  it("puts higher interest first and keeps the given order within a level", () => {
    const early = {
      ...between("sec-1", "other-1"),
      id: "early",
      kickoffUtc: "2026-11-22T12:00:00Z",
    };
    const late = { ...between("sec-2", "other-2"), id: "late", kickoffUtc: "2026-11-22T20:00:00Z" };
    const input = [between("other-1", "other-2"), early, between("main-1", "main-2"), late];
    const ids = sortByInterest(input, main, secondary).map((m) => m.id);
    expect(ids).toEqual(["main-1-main-2", "early", "late", "other-1-other-2"]);
    // The input is left as it was.
    expect(input[0]?.id).toBe("other-1-other-2");
  });
});

describe("passesInterestFilter", () => {
  function shown(filter: InterestFilter, a: string, b: string): boolean {
    return passesInterestFilter(between(a, b), filter, main, secondary);
  }

  it("shows everything for all", () => {
    expect(shown("all", "other-1", "other-2")).toBe(true);
  });

  it("main needs a main team on either side", () => {
    expect(shown("main", "main-1", "other-1")).toBe(true);
    expect(shown("main", "other-1", "main-1")).toBe(true);
    expect(shown("main", "sec-1", "sec-2")).toBe(false);
    expect(shown("main", "other-1", "other-2")).toBe(false);
  });

  it("mainSecondary needs a main or secondary team", () => {
    expect(shown("mainSecondary", "main-1", "other-1")).toBe(true);
    expect(shown("mainSecondary", "other-1", "sec-1")).toBe(true);
    expect(shown("mainSecondary", "other-1", "other-2")).toBe(false);
  });
});

describe("matchInterest with rounds", () => {
  const none = new Set<string>();
  const m = { ...between("x", "y"), id: "round-match" };

  it("a main round counts as a main team, a secondary round as a secondary one", () => {
    expect(matchInterest(m, none, none, { main: new Set(["round-match"]), secondary: none })).toBe(
      2,
    );
    expect(matchInterest(m, none, none, { main: none, secondary: new Set(["round-match"]) })).toBe(
      1,
    );
  });
});
