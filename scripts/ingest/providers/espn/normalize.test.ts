import { describe, expect, it } from "vitest";
import { loadTeams } from "../../../lib/config.js";
import { createTeamResolver, type TeamResolver } from "../../teamIdentity.js";
import { loadEspnFixture } from "../../testFixtures.js";
import {
  LEADERS_TOP_N,
  mapStatus,
  normalizeLeaders,
  normalizeScoreboard,
  normalizeStandings,
  seasonLabel,
  toUtcIso,
} from "./normalize.js";

function newResolver(): TeamResolver {
  return createTeamResolver(loadTeams().teams);
}

describe("toUtcIso", () => {
  it("adds the seconds ESPN leaves out", () => {
    expect(toUtcIso("2026-11-01T15:30Z")).toBe("2026-11-01T15:30:00Z");
  });
  it("is null for a bad date", () => {
    expect(toUtcIso("not a date")).toBeNull();
  });
});

describe("seasonLabel", () => {
  it("takes the year part of the display name", () => {
    expect(seasonLabel("2026-27 Portuguese Primeira Liga", "2026-27")).toBe("2026-27");
    expect(seasonLabel("2026-27 Spanish LALIGA", "2026-27 LALIGA")).toBe("2026-27");
    expect(seasonLabel("2026-27 UEFA Champions League", "League Phase")).toBe("2026-27");
    expect(seasonLabel("2026 Brazilian Serie A", undefined)).toBe("2026");
  });
  it("falls back to the abbreviation, then the display name", () => {
    expect(seasonLabel("Some Cup", "Final")).toBe("Final");
    expect(seasonLabel("Some Cup", undefined)).toBe("Some Cup");
  });
});

describe("mapStatus", () => {
  it("maps the states seen in the fixtures", () => {
    expect(mapStatus("STATUS_SCHEDULED", "pre", false)).toBe("SCHEDULED");
    expect(mapStatus("STATUS_FIRST_HALF", "in", false)).toBe("LIVE");
    expect(mapStatus("STATUS_HALFTIME", "in", false)).toBe("LIVE");
    expect(mapStatus("STATUS_SECOND_HALF", "in", false)).toBe("LIVE");
    expect(mapStatus("STATUS_FULL_TIME", "post", true)).toBe("FINISHED");
    expect(mapStatus("STATUS_SUSPENDED", "post", false)).toBe("POSTPONED");
  });
  it("maps postponed and cancelled by name, whatever the state", () => {
    expect(mapStatus("STATUS_POSTPONED", "post", false)).toBe("POSTPONED");
    expect(mapStatus("STATUS_CANCELED", "post", false)).toBe("CANCELLED");
  });
  it("is null for a state it does not know", () => {
    expect(mapStatus("STATUS_WEIRD", "limbo", false)).toBeNull();
  });
});

describe("normalizeScoreboard", () => {
  const json = loadEspnFixture("por1-scoreboard-202611");
  const result = normalizeScoreboard(json, "liga-portugal", newResolver());

  it("normalizes every event", () => {
    if (!result.ok) throw new Error(result.error);
    const events = (json as { events: unknown[] }).events;
    expect(result.data.matches).toHaveLength(events.length);
    expect(result.data.season).toBe("2026-27");
    expect(result.data.seasonStartUtc).toBe("2026-07-01T04:00:00Z");
  });

  it("gives every match a canonical id, UTC time, source and no importance yet", () => {
    if (!result.ok) throw new Error(result.error);
    for (const match of result.data.matches) {
      expect(match.id).toMatch(/^espn-\d+$/);
      expect(match.competitionId).toBe("liga-portugal");
      expect(match.kickoffUtc).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:00Z$/);
      expect(match.source).toBe("espn");
      expect(match.importance).toBe(0);
    }
  });

  it("scores finished matches and leaves scheduled ones without a score", () => {
    if (!result.ok) throw new Error(result.error);
    const finished = result.data.matches.filter((m) => m.status === "FINISHED");
    const scheduled = result.data.matches.filter((m) => m.status === "SCHEDULED");
    expect(finished.length).toBeGreaterThan(0);
    expect(scheduled.length).toBeGreaterThan(0);
    for (const match of finished) expect(match.score).toBeDefined();
    for (const match of scheduled) expect(match.score).toBeUndefined();
  });

  it("matches ESPN's score for the first event", () => {
    if (!result.ok) throw new Error(result.error);
    // Arouca 1-0 C.D. Nacional, event 401885410 (home team listed first by ESPN).
    const match = result.data.matches.find((m) => m.id === "espn-401885410");
    expect(match?.home.name).toBe("Arouca");
    expect(match?.away.name).toBe("C.D. Nacional");
    expect(match?.score).toEqual({ home: 1, away: 0 });
    expect(match?.status).toBe("FINISHED");
    expect(match?.kickoffUtc).toBe("2026-11-01T15:30:00Z");
  });

  it("lists each team once, with the slug from config/teams.yaml when it is mapped", () => {
    if (!result.ok) throw new Error(result.error);
    const ids = result.data.teams.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const match of result.data.matches) {
      expect(ids).toContain(match.home.id);
      expect(ids).toContain(match.away.id);
    }
    // Porto and Benfica are mapped: their ESPN names are not their slugs.
    expect(ids).toContain("fc-porto");
    expect(ids).toContain("sl-benfica");
  });

  it("reads an empty month (before the season) as no matches, still with the season start", () => {
    const empty = normalizeScoreboard(
      loadEspnFixture("por1-scoreboard-202607"),
      "liga-portugal",
      newResolver(),
    );
    if (!empty.ok) throw new Error(empty.error);
    expect(empty.data.matches).toEqual([]);
    expect(empty.data.seasonStartUtc).toBe("2026-07-01T04:00:00Z");
  });

  it("calls a live match LIVE and keeps its running score", () => {
    for (const name of ["esp1-scoreboard-202611-halftime", "ger1-scoreboard-202611-second-half"]) {
      const live = normalizeScoreboard(loadEspnFixture(name), "x", newResolver());
      if (!live.ok) throw new Error(live.error);
      expect(live.data.matches).toHaveLength(1);
      expect(live.data.matches[0]?.status).toBe("LIVE");
      expect(live.data.matches[0]?.score).toBeDefined();
    }
  });

  it("calls a suspended match POSTPONED and drops its 0-0 placeholder score", () => {
    const suspended = normalizeScoreboard(
      loadEspnFixture("esp1-scoreboard-202612-suspended"),
      "la-liga",
      newResolver(),
    );
    if (!suspended.ok) throw new Error(suspended.error);
    expect(suspended.data.matches[0]?.status).toBe("POSTPONED");
    expect(suspended.data.matches[0]?.score).toBeUndefined();
  });

  it("uses the display-name year for the Champions League, not 'League Phase'", () => {
    const ucl = normalizeScoreboard(loadEspnFixture("ucl-scoreboard-202611"), "x", newResolver());
    if (!ucl.ok) throw new Error(ucl.error);
    expect(ucl.data.season).toBe("2026-27");
  });

  it("fails, without throwing, on a response of the wrong shape", () => {
    const bad = normalizeScoreboard({ events: "nope" }, "x", newResolver());
    expect(bad.ok).toBe(false);
  });
});

describe("normalizeStandings", () => {
  it("reads one row per entry, in table order, with the numbers from the stats", () => {
    const json = loadEspnFixture("por1-standings");
    const result = normalizeStandings(json, "liga-portugal", newResolver());
    if (!result.ok) throw new Error(result.error);
    const entries = (json as { children: { standings: { entries: unknown[] } }[] }).children[0]
      ?.standings.entries;
    expect(result.data.rows).toHaveLength(entries?.length ?? -1);

    const positions = result.data.rows.map((r) => r.position);
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
    for (const row of result.data.rows) {
      expect(row.competitionId).toBe("liga-portugal");
      expect(row.played).toBe(row.won + row.drawn + row.lost);
      expect(row.gd).toBe(row.gf - row.ga);
      expect(row.form).toEqual([]); // computed later, from matches
      expect(row.group).toBeUndefined(); // a single table has no group
      expect(row.trend).toBeUndefined();
    }
    // Porto leads, with the numbers ESPN gave (11 won of 11, 27 for, 5 against, 33 points).
    const porto = result.data.rows.find((r) => r.teamId === "fc-porto");
    expect(porto).toMatchObject({
      position: 1,
      played: 11,
      won: 11,
      gf: 27,
      ga: 5,
      gd: 22,
      points: 33,
    });
  });

  it("reads the Champions League league phase as one table", () => {
    const json = loadEspnFixture("ucl-standings");
    const result = normalizeStandings(json, "champions-league", newResolver());
    if (!result.ok) throw new Error(result.error);
    expect(result.data.rows.length).toBeGreaterThan(0);
    for (const row of result.data.rows) expect(row.group).toBeUndefined();
  });

  it("fails when an entry lacks a stat we need", () => {
    const json = structuredClone(loadEspnFixture("por1-standings")) as {
      children: { standings: { entries: { stats: { name: string }[] }[] } }[];
    };
    const entry = json.children[0]?.standings.entries[0];
    if (entry === undefined) throw new Error("fixture has no entries");
    entry.stats = entry.stats.filter((s) => s.name !== "points");
    expect(normalizeStandings(json, "liga-portugal", newResolver()).ok).toBe(false);
  });
});

describe("normalizeLeaders", () => {
  const json = loadEspnFixture("por1-statistics");

  it("keeps the top N of each list, highest first, with the team resolved to its slug", () => {
    const result = normalizeLeaders(json, "liga-portugal", newResolver());
    if (!result.ok) throw new Error(result.error);
    const { goals, assists } = result.data.leaders;
    expect(goals).toHaveLength(LEADERS_TOP_N);
    expect(assists).toHaveLength(LEADERS_TOP_N);
    const values = goals.map((l) => l.value);
    expect(values).toEqual([...values].sort((a, b) => b - a));
    // The fixture's top scorer: Pavlidis, Benfica (mapped in config/teams.yaml).
    expect(goals[0]).toEqual({ playerName: "Vangelis Pavlidis", teamId: "sl-benfica", value: 11 });
  });

  it("takes a smaller N when asked", () => {
    const result = normalizeLeaders(json, "liga-portugal", newResolver(), 3);
    if (!result.ok) throw new Error(result.error);
    expect(result.data.leaders.goals).toHaveLength(3);
  });

  it("lists the teams the leaders belong to, once each", () => {
    const result = normalizeLeaders(json, "liga-portugal", newResolver());
    if (!result.ok) throw new Error(result.error);
    const ids = result.data.teams.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const leader of [...result.data.leaders.goals, ...result.data.leaders.assists]) {
      expect(ids).toContain(leader.teamId);
    }
  });

  it("fails when a leaderboard is missing", () => {
    const withoutAssists = {
      stats: (json as { stats: { name: string }[] }).stats.filter(
        (s) => s.name !== "assistsLeaders",
      ),
    };
    expect(normalizeLeaders(withoutAssists, "liga-portugal", newResolver()).ok).toBe(false);
  });
});
