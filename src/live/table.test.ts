import { describe, expect, it } from "vitest";
import type { Competition, LeagueResult, Match, Phase, Snapshot, StandingRow } from "../model.js";
import { liveStandings } from "./table.js";
import type { LiveCheck, LiveUpdate } from "./types.js";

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
    won: 0,
    drawn: 0,
    lost: 0,
    gf: 10,
    ga: 10,
    gd: 0,
    points,
    form: [],
    ...extra,
  };
}

function matchOf(id: string, home: string, away: string, extra: Partial<Match> = {}): Match {
  return {
    id,
    competitionId: "liga",
    kickoffUtc: "2026-12-06T15:30:00Z",
    status: "SCHEDULED",
    home: { id: home, name: home },
    away: { id: away, name: away },
    importance: 0,
    source: "espn",
    ...extra,
  };
}

function snapshotOf(
  standings: StandingRow[],
  matches: Match[],
  phases: Phase[] = [],
  extra: Partial<Snapshot> = {},
): Snapshot {
  return {
    generatedUtc: "2026-12-06T12:00:00Z",
    competitions: [],
    teams: [],
    standings,
    matches,
    phases,
    leaders: [],
    sources: [],
    favourites: [],
    follow: [],
    ...extra,
  };
}

function leagueOf(tiebreak?: "head-to-head" | "wins"): Competition {
  return {
    id: "liga",
    name: "Liga",
    tier: "A",
    type: "league",
    season: "2026-27",
    active: true,
    code: "L",
    cutLines: [],
    defaultView: "main",
    ...(tiebreak === undefined ? {} : { tiebreak }),
  };
}

function resultOf(
  homeId: string,
  awayId: string,
  homeGoals: number,
  awayGoals: number,
): LeagueResult {
  return { competitionId: "liga", homeId, awayId, homeGoals, awayGoals };
}

function orderOf(rows: StandingRow[]): string[] {
  return [...rows].sort((a, b) => a.position - b.position).map((r) => r.teamId);
}

function checkOf(updates: Record<string, LiveUpdate>): LiveCheck {
  return {
    checkedUtc: "2026-12-06T16:40:00Z",
    snapshotUtc: "2026-12-06T12:00:00Z",
    updates,
    failed: false,
  };
}

function byTeam(rows: StandingRow[], teamId: string): StandingRow {
  const row = rows.find((r) => r.teamId === teamId);
  if (row === undefined) throw new Error(`no row for ${teamId}`);
  return row;
}

describe("liveStandings", () => {
  it("adds a live win, reorders, renumbers and flags both rows", () => {
    const base = snapshotOf(
      [rowOf("a", 1, 20), rowOf("b", 2, 19), rowOf("c", 3, 10)],
      [matchOf("m1", "b", "a")],
    );
    const rows = liveStandings(
      base,
      checkOf({ m1: { status: "LIVE", score: { home: 2, away: 0 } } }),
    );
    const a = byTeam(rows, "a");
    const b = byTeam(rows, "b");
    expect(b).toMatchObject({
      position: 1,
      played: 11,
      won: 1,
      points: 22,
      gf: 12,
      ga: 10,
      gd: 2,
      live: "W",
    });
    expect(a).toMatchObject({ position: 2, played: 11, lost: 1, points: 20, gd: -2, live: "L" });
    expect(byTeam(rows, "c").position).toBe(3);
    expect(byTeam(rows, "c").live).toBeUndefined();
  });

  it("adds a live draw to both teams", () => {
    const base = snapshotOf([rowOf("a", 1, 20), rowOf("b", 2, 19)], [matchOf("m1", "a", "b")]);
    const rows = liveStandings(
      base,
      checkOf({ m1: { status: "LIVE", score: { home: 1, away: 1 } } }),
    );
    expect(byTeam(rows, "a")).toMatchObject({ drawn: 1, points: 21, position: 1, live: "D" });
    expect(byTeam(rows, "b")).toMatchObject({ drawn: 1, points: 20, position: 2, live: "D" });
  });

  it("adds a result the check says is finished, without the live flag", () => {
    const base = snapshotOf([rowOf("a", 1, 20), rowOf("b", 2, 19)], [matchOf("m1", "b", "a")]);
    const rows = liveStandings(
      base,
      checkOf({ m1: { status: "FINISHED", score: { home: 1, away: 0 } } }),
    );
    expect(byTeam(rows, "b")).toMatchObject({ points: 22, position: 1 });
    expect(byTeam(rows, "b").live).toBeUndefined();
    expect(byTeam(rows, "a").live).toBeUndefined();
  });

  it("ignores a match the snapshot already has finished", () => {
    const base = snapshotOf(
      [rowOf("a", 1, 20), rowOf("b", 2, 19)],
      [matchOf("m1", "b", "a", { status: "FINISHED", score: { home: 1, away: 0 } })],
    );
    const rows = liveStandings(
      base,
      checkOf({ m1: { status: "FINISHED", score: { home: 1, away: 0 } } }),
    );
    expect(rows).toEqual(base.standings);
  });

  it("ignores a match in a knockout phase", () => {
    const tie = matchOf("m1", "b", "a");
    const phase: Phase = {
      competitionId: "liga",
      order: 2,
      name: "Playoffs",
      kind: "ties",
      matches: [tie],
    };
    const base = snapshotOf([rowOf("a", 1, 20), rowOf("b", 2, 19)], [tie], [phase]);
    const rows = liveStandings(
      base,
      checkOf({ m1: { status: "LIVE", score: { home: 3, away: 0 } } }),
    );
    expect(rows).toEqual(base.standings);
  });

  it("ignores a match between teams of different groups", () => {
    const base = snapshotOf(
      [rowOf("a", 1, 20, { group: "A" }), rowOf("b", 1, 19, { group: "B" })],
      [matchOf("m1", "a", "b")],
    );
    const rows = liveStandings(
      base,
      checkOf({ m1: { status: "LIVE", score: { home: 1, away: 0 } } }),
    );
    expect(rows).toEqual(base.standings);
  });

  it("sorts only the table that changed", () => {
    const other = [
      rowOf("x", 2, 30, { competitionId: "other" }),
      rowOf("y", 1, 10, { competitionId: "other" }),
    ];
    const base = snapshotOf(
      [rowOf("a", 1, 20), rowOf("b", 2, 19), ...other],
      [matchOf("m1", "b", "a")],
    );
    const rows = liveStandings(
      base,
      checkOf({ m1: { status: "LIVE", score: { home: 1, away: 0 } } }),
    );
    expect(byTeam(rows, "x").position).toBe(2);
    expect(byTeam(rows, "y").position).toBe(1);
  });

  it("returns the standings as they were when nothing is live", () => {
    const base = snapshotOf([rowOf("a", 1, 20), rowOf("b", 2, 19)], [matchOf("m1", "b", "a")]);
    expect(liveStandings(base, checkOf({}))).toEqual(base.standings);
  });

  it("does not change its inputs", () => {
    const base = snapshotOf([rowOf("a", 1, 20), rowOf("b", 2, 19)], [matchOf("m1", "b", "a")]);
    const check = checkOf({ m1: { status: "LIVE", score: { home: 2, away: 0 } } });
    const before = structuredClone({ base, check });
    liveStandings(base, check);
    expect({ base, check }).toEqual(before);
  });

  it("breaks a points tie by wins before goal difference when the competition says so", () => {
    const base = snapshotOf(
      [
        rowOf("a", 1, 20, { won: 5, gd: 5, gf: 15 }),
        rowOf("b", 2, 19, { won: 6, gd: 0 }),
        rowOf("c", 3, 5),
      ],
      [matchOf("m1", "c", "b")],
      [],
      { competitions: [leagueOf("wins")] },
    );
    // b draws: 20 points like a, but with more wins and a worse goal difference.
    const rows = liveStandings(
      base,
      checkOf({ m1: { status: "LIVE", score: { home: 0, away: 0 } } }),
    );
    expect(orderOf(rows)).toEqual(["b", "a", "c"]);
    // With goal difference as the rule, a stays first.
    const gdBase = { ...base, competitions: [leagueOf()] };
    const gdRows = liveStandings(
      gdBase,
      checkOf({ m1: { status: "LIVE", score: { home: 0, away: 0 } } }),
    );
    expect(orderOf(gdRows)).toEqual(["a", "b", "c"]);
  });

  it("decides a head-to-head tie by the match between the two, not goal difference", () => {
    const base = snapshotOf(
      [rowOf("a", 1, 20, { gd: 8, gf: 20 }), rowOf("b", 2, 19, { gd: 2 }), rowOf("c", 3, 5)],
      [matchOf("m1", "c", "b")],
      [],
      { competitions: [leagueOf("head-to-head")], results: [resultOf("b", "a", 2, 0)] },
    );
    const level = liveStandings(
      base,
      checkOf({ m1: { status: "LIVE", score: { home: 1, away: 1 } } }),
    );
    expect(byTeam(level, "a").points).toBe(byTeam(level, "b").points);
    expect(orderOf(level)).toEqual(["b", "a", "c"]);
  });

  it("builds a mini-table for three teams level on points", () => {
    // a, b, c all on 30. Between them: a beat b 1-0, b beat c 3-0, c beat a 1-0.
    // Mini points are 3 each; mini gd: a +0, b +2, c -2 ... a: 1-1=0, b: 3-1=2, c: 1-3=-2.
    const base = snapshotOf(
      [
        rowOf("a", 1, 30, { gd: 9 }),
        rowOf("c", 2, 30, { gd: 5 }),
        rowOf("b", 3, 30, { gd: 1 }),
        rowOf("d", 4, 2),
        rowOf("e", 5, 1),
      ],
      [matchOf("m1", "e", "d")],
      [],
      {
        competitions: [leagueOf("head-to-head")],
        results: [resultOf("a", "b", 1, 0), resultOf("b", "c", 3, 0), resultOf("c", "a", 1, 0)],
      },
    );
    const rows = liveStandings(
      base,
      checkOf({ m1: { status: "LIVE", score: { home: 0, away: 0 } } }),
    );
    // None of a, b, c plays, so they keep ESPN's order (a, c, b) instead of the mini-table's.
    expect(orderOf(rows)).toEqual(["a", "c", "b", "d", "e"]);
  });

  it("counts a live match between two tied teams in the head-to-head", () => {
    const base = snapshotOf(
      [rowOf("a", 1, 20, { gd: 8, gf: 20 }), rowOf("b", 2, 17, { gd: 2 }), rowOf("c", 3, 5)],
      [matchOf("m1", "b", "a")],
      [],
      // Earlier this season a beat b away.
      { competitions: [leagueOf("head-to-head")], results: [resultOf("a", "b", 2, 0)] },
    );
    // b wins 3-0 now (20 points each); on aggregate b leads the mini-table 3-2, so b is first.
    const rows = liveStandings(
      base,
      checkOf({ m1: { status: "LIVE", score: { home: 3, away: 0 } } }),
    );
    expect(byTeam(rows, "a").points).toBe(byTeam(rows, "b").points);
    expect(orderOf(rows)).toEqual(["b", "a", "c"]);
  });

  it("keeps teams that are not playing in ESPN's order", () => {
    // a, b, c level on 33 in ESPN's order; the head-to-head results alone would put c first.
    const base = snapshotOf(
      [
        rowOf("a", 1, 33, { gd: 28 }),
        rowOf("b", 2, 33, { gd: 19 }),
        rowOf("c", 3, 33, { gd: 16 }),
        rowOf("d", 4, 10),
        rowOf("e", 5, 9),
      ],
      [matchOf("m1", "d", "e")],
      [],
      {
        competitions: [leagueOf("head-to-head")],
        results: [resultOf("c", "a", 3, 1), resultOf("c", "b", 2, 0), resultOf("a", "b", 1, 0)],
      },
    );
    const rows = liveStandings(
      base,
      checkOf({ m1: { status: "LIVE", score: { home: 1, away: 0 } } }),
    );
    expect(orderOf(rows)).toEqual(["a", "b", "c", "d", "e"]);
    expect(byTeam(rows, "a").position).toBe(1);
    expect(byTeam(rows, "b").position).toBe(2);
    expect(byTeam(rows, "c").position).toBe(3);
  });

  it("places a team that climbs among teams that are not playing", () => {
    const base = snapshotOf(
      [
        rowOf("a", 1, 30),
        rowOf("b", 2, 25),
        rowOf("c", 3, 20),
        rowOf("d", 4, 19),
        rowOf("e", 5, 18),
        rowOf("f", 6, 1),
      ],
      [matchOf("m1", "e", "f")],
    );
    // e wins and goes to 21 points: past c and d, still behind b.
    const rows = liveStandings(
      base,
      checkOf({ m1: { status: "LIVE", score: { home: 1, away: 0 } } }),
    );
    expect(orderOf(rows)).toEqual(["a", "b", "e", "c", "d", "f"]);
  });

  it("orders two playing teams by our sort relative to each other", () => {
    const base = snapshotOf(
      [rowOf("a", 1, 30), rowOf("b", 2, 20), rowOf("c", 3, 19), rowOf("d", 4, 5)],
      [matchOf("m1", "c", "b")],
    );
    // c wins 2-0: c on 22, b on 20, both placed relative to each other and to untouched a and d.
    const rows = liveStandings(
      base,
      checkOf({ m1: { status: "LIVE", score: { home: 2, away: 0 } } }),
    );
    expect(orderOf(rows)).toEqual(["a", "c", "b", "d"]);
  });

  it("falls back to goal difference when the snapshot has no results", () => {
    const base = snapshotOf(
      [rowOf("a", 1, 20, { gd: 8, gf: 20 }), rowOf("b", 2, 19, { gd: 2 }), rowOf("c", 3, 5)],
      [matchOf("m1", "c", "b")],
      [],
      { competitions: [leagueOf("head-to-head")] },
    );
    const rows = liveStandings(
      base,
      checkOf({ m1: { status: "LIVE", score: { home: 1, away: 1 } } }),
    );
    expect(orderOf(rows)).toEqual(["a", "b", "c"]);
  });
});
