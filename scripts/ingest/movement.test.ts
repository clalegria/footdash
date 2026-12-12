import { describe, expect, it } from "vitest";
import type { Competition, Match, Phase, Snapshot, StandingRow } from "../../src/model.js";
import { positionKey, positionsBefore, withMovement } from "./movement.js";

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
    const positions = positionsBefore(today(), matches, SINCE, NOW);
    // Without the win C had 9 points and a worse goal difference than B: third, now first.
    expect(positionOf(positions, "c")).toBe(3);
    expect(positionOf(positions, "b")).toBe(2);
  });

  it("puts a team that lost in the window higher before it", () => {
    const matches = [matchOf("m1", "c", "a", { home: 2, away: 0 }, INSIDE)];
    const positions = positionsBefore(today(), matches, SINCE, NOW);
    // A was first before losing to C, now second.
    expect(positionOf(positions, "a")).toBe(1);
    expect(positionOf(positions, "d")).toBe(4);
  });

  it("changes nothing when the table had no match in the window", () => {
    // Positions that disagree with the points on purpose: an untouched table keeps ESPN's.
    const rows = [rowOf("a", 1, 3), rowOf("b", 2, 9)];
    const matches = [matchOf("m1", "a", "b", { home: 1, away: 0 }, BEFORE)];
    const positions = positionsBefore(rows, matches, SINCE, NOW);
    expect(positionOf(positions, "a")).toBe(1);
    expect(positionOf(positions, "b")).toBe(2);
  });

  it("does not count a match just before the window, but counts one exactly at its start", () => {
    const justBefore = new Date(SINCE.getTime() - 1).toISOString();
    const early = [matchOf("m1", "c", "a", { home: 2, away: 0 }, justBefore)];
    const outside = positionsBefore(today(), early, SINCE, NOW);
    expect(positionOf(outside, "c")).toBe(1);
    expect(positionOf(outside, "a")).toBe(2);

    const onTheEdge = [matchOf("m1", "c", "a", { home: 2, away: 0 }, SINCE.toISOString())];
    const inside = positionsBefore(today(), onTheEdge, SINCE, NOW);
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
    const positions = positionsBefore(today(), matches, SINCE, NOW);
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
    const positions = positionsBefore(rows, matches, SINCE, NOW);
    // a2 won: without it a2 had 1 point, so it stays second; a1 had 6 before losing.
    expect(positionOf(positions, "a1", "A")).toBe(1);
    expect(positionOf(positions, "a2", "A")).toBe(2);
    expect(positionOf(positions, "b1", "B")).toBe(1);
    expect(positionOf(positions, "b2", "B")).toBe(2);
    expect(positions.size).toBe(rows.length);
  });

  it("shows no arrow for level teams nobody passed, though ESPN orders them by goal difference", () => {
    // La Liga shape: ESPN has X (gd 1) above Y (gd -11) on 20 points. A won 5-0 away yesterday
    // and passed p7 and p8; it was level with X and Y before, but ahead on goal difference.
    const rows = [
      rowOf("t1", 1, 30, { gd: 15 }),
      rowOf("t2", 2, 29, { gd: 14 }),
      rowOf("t3", 3, 28, { gd: 13 }),
      rowOf("t4", 4, 27, { gd: 12 }),
      rowOf("t5", 5, 26, { gd: 11 }),
      rowOf("a", 6, 23, { gd: 9, gf: 15, ga: 6 }),
      rowOf("p7", 7, 22, { gd: 2 }),
      rowOf("p8", 8, 21, { gd: 1 }),
      rowOf("x", 9, 20, { gd: 1 }),
      rowOf("y", 10, 20, { gd: -11 }),
      rowOf("o", 11, 10, { gd: -5, gf: 5, ga: 10 }),
    ];
    const window = matchOf("m1", "o", "a", { home: 0, away: 5 }, INSIDE);
    const positions = positionsBefore(rows, [window], SINCE, NOW);
    // A really passed two teams.
    expect(positionOf(positions, "a")).toBe(8);
    expect(positionOf(positions, "p7")).toBe(6);
    expect(positionOf(positions, "p8")).toBe(7);
    // X and Y were not passed by anyone: no arrow.
    expect(positionOf(positions, "x")).toBe(9);
    expect(positionOf(positions, "y")).toBe(10);
  });

  it("keeps ESPN's order for teams that did not play, even where our sort disagrees", () => {
    // Liga Portugal shape: ESPN orders the teams level on 21 by head-to-head, so it has Gil (gd 4),
    // Académico (gd -1), Braga (gd 3) in that order. Académico drew 1-1 with Arouca in the window.
    const rows = [
      rowOf("t1", 1, 40, { gd: 20 }),
      rowOf("t2", 2, 38, { gd: 18 }),
      rowOf("t3", 3, 30, { gd: 12 }),
      rowOf("t4", 4, 25, { gd: 9 }),
      rowOf("arouca", 5, 22, { gd: 6, gf: 16, ga: 10 }),
      rowOf("gil", 6, 21, { gd: 4 }),
      rowOf("academico", 7, 21, { gd: -1 }),
      rowOf("braga", 8, 21, { gd: 3 }),
      rowOf("other", 9, 18, { gd: -3 }),
    ];
    const window = matchOf("m1", "academico", "arouca", { home: 1, away: 1 }, INSIDE);
    const positions = positionsBefore(rows, [window], SINCE, NOW);
    // Before the draw Académico had 20 points: below Braga, so 8th and Braga 7th.
    expect(positionOf(positions, "academico")).toBe(8);
    expect(positionOf(positions, "braga")).toBe(7);
    // Gil did not play and did not move; Arouca had 21 and a better goal difference than Gil: still 5th.
    expect(positionOf(positions, "gil")).toBe(6);
    expect(positionOf(positions, "arouca")).toBe(5);
    expect(positionOf(positions, "other")).toBe(9);
  });

  it("does not change the standings it is given", () => {
    const rows = today();
    const matches = [matchOf("m1", "c", "a", { home: 2, away: 0 }, INSIDE)];
    positionsBefore(rows, matches, SINCE, NOW);
    expect(rows).toEqual(today());
  });
});

const liga = {
  id: "liga",
  name: "Liga",
  tier: "A",
  type: "league",
  season: "2026-27",
  active: true,
  code: "LP",
  cutLines: [],
  defaultView: "main",
  tiebreak: "head-to-head",
} as Competition;

function snapshotOf(overrides: Partial<Snapshot> = {}): Snapshot {
  return {
    generatedUtc: NOW.toISOString(),
    competitions: [liga],
    teams: [],
    standings: [rowOf("y", 1, 6), rowOf("x", 2, 3), rowOf("z", 3, 0)],
    matches: [matchOf("m1", "y", "z", { home: 1, away: 0 }, INSIDE)],
    phases: [],
    leaders: [],
    sources: [],
    favourites: [],
    follow: [],
    ...overrides,
  };
}

function previousOf(snapshot: Snapshot, teamId: string): number | undefined {
  return snapshot.standings.find((row) => row.teamId === teamId)?.previousPosition;
}

describe("withMovement", () => {
  it("sets previousPosition from the window's matches", () => {
    // y beat z yesterday: before it x and y were level on 3 points, x ahead on goal difference.
    const out = withMovement(snapshotOf(), NOW, 3);
    expect(previousOf(out, "x")).toBe(1);
    expect(previousOf(out, "y")).toBe(2);
    expect(previousOf(out, "z")).toBe(3);
  });

  it("replaces a stale previousPosition carried over from the previous snapshot", () => {
    const standings = [
      rowOf("y", 1, 6, { previousPosition: 1 }),
      rowOf("x", 2, 3, { previousPosition: 2 }),
      rowOf("z", 3, 0, { previousPosition: 3 }),
    ];
    const out = withMovement(snapshotOf({ standings }), NOW, 3);
    expect(previousOf(out, "x")).toBe(1);
    expect(previousOf(out, "y")).toBe(2);
  });

  it("leaves knockout matches out", () => {
    // The same match is also a tie of a knockout phase: it must not be taken out of the table.
    const phase: Phase = {
      competitionId: "liga",
      order: 2,
      name: "Final",
      kind: "ties",
      matches: [matchOf("m1", "y", "z", { home: 1, away: 0 }, INSIDE)],
    };
    const out = withMovement(snapshotOf({ phases: [phase] }), NOW, 3);
    expect(previousOf(out, "y")).toBe(1);
    expect(previousOf(out, "z")).toBe(3);
  });

  it("leaves a competition without standings untouched", () => {
    const cup = { ...liga, id: "cup", type: "cup" } as Competition;
    const cupMatch = matchOf("c1", "y", "z", { home: 1, away: 0 }, INSIDE, {
      competitionId: "cup",
    });
    const snapshot = snapshotOf({ competitions: [liga, cup], matches: [cupMatch] });
    const out = withMovement(snapshot, NOW, 3);
    expect(out.matches).toEqual([cupMatch]);
    expect(out.standings.every((row) => row.competitionId === "liga")).toBe(true);
    // The cup's match is not a league match: the league table had nothing taken out.
    expect(previousOf(out, "y")).toBe(1);
  });

  it("does not change the snapshot it is given", () => {
    const snapshot = snapshotOf();
    const copy = structuredClone(snapshot);
    withMovement(snapshot, NOW, 3);
    expect(snapshot).toEqual(copy);
  });
});
