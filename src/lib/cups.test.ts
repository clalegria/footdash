import { describe, expect, it } from "vitest";
import type { Competition, Match, Phase } from "../model.js";
import { type HostedCup, hostedCups, isHosted, nearestCupId } from "./cups.js";

function competition(id: string, hostId?: string): Competition {
  const base: Competition = {
    id,
    name: id,
    tier: "A",
    type: "cup",
    season: "2026-27",
    active: true,
    code: id.slice(0, 2).toUpperCase(),
    cutLines: [],
    defaultView: "main",
  };
  return hostId === undefined ? base : { ...base, hostId };
}

function cup(id: string, kickoffs: string[]): HostedCup {
  const matches: Match[] = kickoffs.map((kickoffUtc, i) => ({
    id: `${id}-${i}`,
    competitionId: id,
    kickoffUtc,
    status: "SCHEDULED",
    home: { id: "a", name: "a" },
    away: { id: "b", name: "b" },
    importance: 0,
    source: "espn",
  }));
  const phases: Phase[] =
    matches.length === 0
      ? []
      : [{ competitionId: id, order: 1, name: "Final", kind: "ties", matches }];
  return { competition: competition(id, "league"), phases, rows: [] };
}

const now = new Date("2026-11-29T12:00:00Z");

describe("isHosted and hostedCups", () => {
  it("picks the cups of one host, in order", () => {
    const all = [
      competition("league"),
      competition("cup-b", "league"),
      competition("other-cup", "other"),
      competition("cup-a", "league"),
    ];
    expect(hostedCups(all, "league").map((c) => c.id)).toEqual(["cup-b", "cup-a"]);
    expect(all.map(isHosted)).toEqual([false, true, true, true]);
  });
});

describe("nearestCupId", () => {
  it("is undefined for no cups", () => {
    expect(nearestCupId([], now)).toBeUndefined();
  });
  it("picks the cup with the nearest match, past or future", () => {
    const far = cup("far", ["2026-12-20T12:00:00Z"]);
    const near = cup("near", ["2026-11-27T12:00:00Z", "2027-03-01T12:00:00Z"]);
    expect(nearestCupId([far, near], now)).toBe("near");
  });
  it("gives a tie to the first cup in config order", () => {
    const before = cup("before", ["2026-11-28T12:00:00Z"]);
    const after = cup("after", ["2026-11-30T12:00:00Z"]);
    expect(nearestCupId([before, after], now)).toBe("before");
    expect(nearestCupId([after, before], now)).toBe("after");
  });
  it("falls back to the first cup when none has matches", () => {
    expect(nearestCupId([cup("one", []), cup("two", [])], now)).toBe("one");
  });
  it("skips a cup without matches in favour of one with", () => {
    expect(nearestCupId([cup("empty", []), cup("full", ["2027-05-01T12:00:00Z"])], now)).toBe(
      "full",
    );
  });
});
