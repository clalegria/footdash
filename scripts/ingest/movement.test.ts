import { describe, expect, it } from "vitest";
import type { Match, StandingRow } from "../../src/model.js";
import { positionKey, positionsBefore } from "./movement.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = new Date("2026-12-08T12:00:00Z");
const SINCE = new Date(NOW.getTime() - 3 * DAY_MS);
/** A kickoff well inside the window, and one before it. */
const INSIDE = new Date(NOW.getTime() - 1 * DAY_MS).toISOString();
const BEFORE = new Date(NOW.getTime() - 10 * DAY_MS).toISOString();

function rowOf(
  teamId: string,
  position: number,
  points: number,
  extra: Partial<StandingRow> = {},
): StandingRow {
  return {
    competitionId: "liga",
    position,
    teamId,
    played: 10,
    won: 5,
    drawn: 3,
    lost: 2,
    gf: 10,
    ga: 10,
    gd: 0,
    points,
    form: [],
    ...extra,
  };
}

function matchOf(
  id: string,
  home: string,
  away: string,
  score: { home: number; away: number },
  kickoffUtc: string,
  extra: Partial<Match> = {},
): Match {
  return {
    id,
    competitionId: "liga",
    kickoffUtc,
    status: "FINISHED",
    home: { id: home, name: home },
    away: { id: away, name: away },
    score,
    importance: 0,
    source: "espn",
    ...extra,
  };
}

/** Today: C leads after beating A 2-0 in the window; before it, B (same points, better goal difference) was above C. */
function today(): StandingRow[] {
  return [
    rowOf("c", 1, 12, { gd: 5, gf: 15, ga: 10 }),
    rowOf("a", 2, 10, { gd: 3, gf: 12, ga: 9 }),
    rowOf("b", 3, 9, { gd: 4, gf: 12, ga: 8 }),
    rowOf("d", 4, 5, { gd: -9, gf: 5, ga: 14 }),
  ];
}

function positionOf(
  positions: Map<string, number>,
  teamId: string,
  group?: string,
): number | undefined {
  return positions.get(positionKey({ competitionId: "liga", group, teamId }));
}

describe("positionsBefore", () => {
  it("puts a team that won in the window lower before it", () => {
    const matches = [matchOf("m1", "c", "a", { home: 2, away: 0 }, INSIDE)];
    const positions = positionsBefore(today(), matches, SINCE, NOW, undefined);
    // Without the win C had 9 points and a worse goal difference than B: third, now first.
    expect(positionOf(positions, "c")).toBe(3);
    expect(positionOf(positions, "b")).toBe(2);
  });

  it("puts a team that lost in the window higher before it", () => {
    const matches = [matchOf("m1", "c", "a", { home: 2, away: 0 }, INSIDE)];
    const positions = positionsBefore(today(), matches, SINCE, NOW, undefined);
    // A was first before losing to C, now second.
    expect(positionOf(positions, "a")).toBe(1);
    expect(positionOf(positions, "d")).toBe(4);
  });

  it("changes nothing when the table had no match in the window", () => {
    // Positions that disagree with the points on purpose: an untouched table keeps ESPN's.
    const rows = [rowOf("a", 1, 3), rowOf("b", 2, 9)];
    const matches = [matchOf("m1", "a", "b", { home: 1, away: 0 }, BEFORE)];
    const positions = positionsBefore(rows, matches, SINCE, NOW, undefined);
    expect(positionOf(positions, "a")).toBe(1);
    expect(positionOf(positions, "b")).toBe(2);
  });

  it("does not count a match just before the window, but counts one exactly at its start", () => {
    const justBefore = new Date(SINCE.getTime() - 1).toISOString();
    const early = [matchOf("m1", "c", "a", { home: 2, away: 0 }, justBefore)];
    const outside = positionsBefore(today(), early, SINCE, NOW, undefined);
    expect(positionOf(outside, "c")).toBe(1);
    expect(positionOf(outside, "a")).toBe(2);

    const onTheEdge = [matchOf("m1", "c", "a", { home: 2, away: 0 }, SINCE.toISOString())];
    const inside = positionsBefore(today(), onTheEdge, SINCE, NOW, undefined);
    expect(positionOf(inside, "c")).toBe(3);
  });

  it("ignores matches that are not finished, have no score, or kick off from now on", () => {
    const score = { home: 2, away: 0 };
    const { score: _score, ...noScore } = matchOf("m2", "c", "a", score, INSIDE);
    const matches = [
      matchOf("m1", "c", "a", score, INSIDE, { status: "LIVE" }),
      noScore,
      matchOf("m3", "c", "a", score, NOW.toISOString()),
    ];
    const positions = positionsBefore(today(), matches, SINCE, NOW, undefined);
    expect(positionOf(positions, "c")).toBe(1);
  });

  it("keeps groups apart", () => {
    const rows = [
      rowOf("a1", 1, 6, { group: "A", gd: 2, gf: 6, ga: 4 }),
      rowOf("a2", 2, 4, { group: "A" }),
      rowOf("b1", 1, 6, { group: "B" }),
      rowOf("b2", 2, 4, { group: "B" }),
    ];
    // Only group A played in the window; a1 v b1 sits in two tables and counts for neither.
    const matches = [
      matchOf("m1", "a2", "a1", { home: 3, away: 2 }, INSIDE),
      matchOf("m2", "a1", "b1", { home: 5, away: 0 }, INSIDE),
    ];
    const positions = positionsBefore(rows, matches, SINCE, NOW, undefined);
    // a2 won: without it a2 had 1 point, so it stays second; a1 had 6 before losing.
    expect(positionOf(positions, "a1", "A")).toBe(1);
    expect(positionOf(positions, "a2", "A")).toBe(2);
    expect(positionOf(positions, "b1", "B")).toBe(1);
    expect(positionOf(positions, "b2", "B")).toBe(2);
    expect(positions.size).toBe(rows.length);
  });

  it("does not move level teams nobody passed, whatever the tie-break", () => {
    const rows = [
      rowOf("y", 1, 6, { gd: 3, gf: 5, ga: 2 }),
      rowOf("x", 2, 6, { gd: 3, gf: 5, ga: 2 }),
      rowOf("z", 3, 3),
      rowOf("w", 4, 3, { gd: -1 }),
    ];
    // Something to take back out, so the table counts as changed: z beat w yesterday.
    const window = matchOf("m1", "z", "w", { home: 1, away: 0 }, INSIDE);
    // x beat y long before the window.
    const earlier = matchOf("m0", "x", "y", { home: 1, away: 0 }, BEFORE);

    const withoutH2h = positionsBefore(rows, [window], SINCE, NOW, undefined);
    // Nothing separates x and y but ESPN's order.
    expect(positionOf(withoutH2h, "y")).toBe(1);
    expect(positionOf(withoutH2h, "x")).toBe(2);

    // Head-to-head puts x above y both before and today, so neither moved: they keep ESPN's
    // order rather than showing arrows where the approximate tie-break disagrees with ESPN.
    const withH2h = positionsBefore(rows, [earlier, window], SINCE, NOW, "head-to-head");
    expect(positionOf(withH2h, "y")).toBe(1);
    expect(positionOf(withH2h, "x")).toBe(2);
  });

  it("uses head-to-head from before the window when a team really moved", () => {
    const rows = [rowOf("y", 1, 6), rowOf("x", 2, 3), rowOf("z", 3, 0)];
    // y beat z yesterday, leaving x and y level on 3 before it; x had beaten y long before.
    const window = matchOf("m1", "y", "z", { home: 1, away: 0 }, INSIDE);
    const earlier = matchOf("m0", "x", "y", { home: 1, away: 0 }, BEFORE);
    const positions = positionsBefore(rows, [earlier, window], SINCE, NOW, "head-to-head");
    expect(positionOf(positions, "x")).toBe(1);
    expect(positionOf(positions, "y")).toBe(2);
    expect(positionOf(positions, "z")).toBe(3);
  });

  it("does not change the standings it is given", () => {
    const rows = today();
    const matches = [matchOf("m1", "c", "a", { home: 2, away: 0 }, INSIDE)];
    positionsBefore(rows, matches, SINCE, NOW, undefined);
    expect(rows).toEqual(today());
  });
});
