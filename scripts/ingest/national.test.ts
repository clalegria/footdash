import { describe, expect, it } from "vitest";
import type { Competition, Snapshot } from "../../src/model.js";
import { loadCompetitions } from "../lib/config.js";
import { isNationalFresh } from "./national.js";

const refetchDays = loadCompetitions().national_refetch_days;
const DAY_MS = 24 * 60 * 60 * 1000;
const now = new Date("2026-12-07T12:00:00Z");

function daysAgo(days: number): string {
  return `${new Date(now.getTime() - days * DAY_MS).toISOString().slice(0, 19)}Z`;
}

function previousWith(active: boolean, lastSuccessUtc: string | null): Snapshot {
  const competition = { id: "nations-league", active } as Competition;
  return {
    generatedUtc: daysAgo(0),
    competitions: [competition],
    teams: [],
    standings: [],
    matches: [],
    phases: [],
    leaders: [],
    sources:
      lastSuccessUtc === null
        ? []
        : [{ competitionId: "nations-league", provider: "espn", lastSuccessUtc, stale: false }],
    favourites: [],
    follow: [],
  };
}

describe("isNationalFresh", () => {
  it("is true for an inactive Tier N competition fetched less than refetch days ago", () => {
    const previous = previousWith(false, daysAgo(refetchDays - 1));
    expect(isNationalFresh("N", "nations-league", previous, now, refetchDays)).toBe(true);
  });

  it("is false once refetch days have passed", () => {
    const previous = previousWith(false, daysAgo(refetchDays + 1));
    expect(isNationalFresh("N", "nations-league", previous, now, refetchDays)).toBe(false);
  });

  it("is false while the competition is active", () => {
    const previous = previousWith(true, daysAgo(0));
    expect(isNationalFresh("N", "nations-league", previous, now, refetchDays)).toBe(false);
  });

  it("is false for any other tier", () => {
    const previous = previousWith(false, daysAgo(0));
    expect(isNationalFresh("C", "nations-league", previous, now, refetchDays)).toBe(false);
  });

  it("is false with no previous snapshot, competition or source", () => {
    expect(isNationalFresh("N", "nations-league", null, now, refetchDays)).toBe(false);
    expect(isNationalFresh("N", "euros", previousWith(false, daysAgo(0)), now, refetchDays)).toBe(
      false,
    );
    expect(
      isNationalFresh("N", "nations-league", previousWith(false, null), now, refetchDays),
    ).toBe(false);
  });
});
