import { describe, expect, it } from "vitest";
import type { Match, Phase } from "../../../../src/model.js";
import { loadTeams } from "../../../lib/config.js";
import { createTeamResolver, type TeamResolver } from "../../teamIdentity.js";
import { loadEspnFixture } from "../../testFixtures.js";
import {
  formatMinute,
  LEADERS_TOP_N,
  mapStatus,
  mergePhases,
  normalizeLeaders,
  normalizeScoreboard,
  normalizeStandings,
  normalizeSummaryGoals,
  seasonLabel,
  toUtcIso,
} from "./normalize.js";

function newResolver(): TeamResolver {
  return createTeamResolver(loadTeams().teams);
}

/** The Primeira Liga fixture, with the given broadcasts set on its first event. */
function scoreboardWithFirstEvent(broadcasts: unknown[]): { json: unknown } {
  const json = structuredClone(loadEspnFixture("por1-scoreboard-202611")) as {
    events: { competitions: { broadcasts?: unknown[] }[] }[];
  };
  const competition = json.events[0]?.competitions[0];
  if (competition === undefined) throw new Error("fixture has no event");
  competition.broadcasts = broadcasts;
  return { json };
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

  it("reads ESPN's US broadcasts as the confirmed US channel, once per name", () => {
    const { json } = scoreboardWithFirstEvent([
      { market: "national", names: ["USA Net", "Peacock"] },
      { market: "national", names: ["USA Net"] },
    ]);
    const result = normalizeScoreboard(json, "x", newResolver());
    if (!result.ok) throw new Error(result.error);
    expect(result.data.matches[0]?.tvAbroad).toEqual([
      { country: "us", channels: ["USA Net", "Peacock"], confidence: "confirmed" },
    ]);
  });

  it("leaves tvAbroad out when ESPN lists no broadcast", () => {
    const { json } = scoreboardWithFirstEvent([]);
    const result = normalizeScoreboard(json, "x", newResolver());
    if (!result.ok) throw new Error(result.error);
    expect(result.data.matches[0]?.tvAbroad).toBeUndefined();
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

describe("formatMinute", () => {
  it("drops ESPN's apostrophe before the added time", () => {
    expect(formatMinute("45'+1'")).toBe("45+1'");
    expect(formatMinute("90'+5'")).toBe("90+5'");
  });
  it("leaves a plain minute as it is", () => {
    expect(formatMinute("13'")).toBe("13'");
  });
  it("is null without a minute", () => {
    expect(formatMinute(undefined)).toBeNull();
    expect(formatMinute("")).toBeNull();
  });
});

describe("goals from the scoreboard", () => {
  const json = loadEspnFixture("eng1-scoreboard-202611-goals");
  const result = normalizeScoreboard(json, "premier-league", newResolver());
  if (!result.ok) throw new Error(result.error);
  const byId = (id: string) => result.data.matches.find((m) => m.id === id);

  it("gives every finished match goals that add up to its score, marked scorers-only", () => {
    const finished = result.data.matches.filter((m) => m.status === "FINISHED");
    expect(finished.length).toBeGreaterThan(0);
    for (const match of finished) {
      expect(match.goalDetail).toBe("scorers");
      expect(match.goals?.filter((g) => g.side === "home")).toHaveLength(match.score?.home ?? -1);
      expect(match.goals?.filter((g) => g.side === "away")).toHaveLength(match.score?.away ?? -1);
      for (const goal of match.goals ?? []) expect(goal.assist).toBeUndefined();
    }
  });

  it("gives a 0-0 an empty goal list, and a scheduled match none at all", () => {
    const goalless = result.data.matches.filter(
      (m) => m.status === "FINISHED" && m.score?.home === 0 && m.score.away === 0,
    );
    expect(goalless.length).toBeGreaterThan(0);
    for (const match of goalless) expect(match.goals).toEqual([]);
    for (const match of result.data.matches.filter((m) => m.status === "SCHEDULED")) {
      expect(match.goals).toBeUndefined();
      expect(match.goalDetail).toBeUndefined();
    }
  });

  it("credits an own goal to the benefiting side and flags penalties", () => {
    // Ipswich 1-2 Bournemouth: Leif Davis (Ipswich) own goal 46', Jack Clarke penalty 73'.
    const goals = byId("espn-401878759")?.goals;
    expect(goals?.map((g) => [g.minute, g.side, g.scorer, g.ownGoal, g.penalty])).toEqual([
      ["5'", "away", "Evanilson", false, false],
      ["46'", "away", "Leif Davis", true, false],
      ["73'", "home", "Jack Clarke", false, true],
    ]);
  });

  it("writes added time as 90+5'", () => {
    const goals = byId("espn-401879243")?.goals ?? [];
    expect(goals.map((g) => g.minute)).toContain("90+5'");
  });

  it("leaves a match without goals when a goal is not the score's (better none than wrong)", () => {
    const broken = structuredClone(json) as {
      events: { competitions: { details: unknown[] }[] }[];
    };
    // Drop the last detail of the first event: one goal short of its score.
    broken.events[0]?.competitions[0]?.details.pop();
    const board = normalizeScoreboard(broken, "premier-league", newResolver());
    if (!board.ok) throw new Error(board.error);
    expect(board.data.matches[0]?.goals).toBeUndefined();
    expect(board.data.matches[0]?.goalDetail).toBeUndefined();
  });

  it("ignores penalty shoot-out kicks", () => {
    const withShootout = structuredClone(json) as {
      events: { competitions: { details: unknown[] }[] }[];
    };
    withShootout.events[0]?.competitions[0]?.details.push({
      type: { text: "Penalty - Scored" },
      clock: { displayValue: "120'" },
      team: { id: "364" },
      scoringPlay: true,
      penaltyKick: true,
      ownGoal: false,
      shootout: true,
      athletesInvolved: [{ displayName: "Somebody" }],
    });
    const board = normalizeScoreboard(withShootout, "premier-league", newResolver());
    if (!board.ok) throw new Error(board.error);
    expect(board.data.matches[0]?.goals).toEqual(result.data.matches[0]?.goals);
  });
});

describe("normalizeSummaryGoals", () => {
  const scoreboard = normalizeScoreboard(
    loadEspnFixture("eng1-scoreboard-202611-goals"),
    "premier-league",
    newResolver(),
  );
  if (!scoreboard.ok) throw new Error(scoreboard.error);
  const matchOf = (id: string): Match => {
    const match = scoreboard.data.matches.find((m) => m.id === id);
    if (match === undefined) throw new Error(`no ${id} in the fixture`);
    return match;
  };

  it("reads scorers and assists", () => {
    // Liverpool 4-0 Manchester United.
    const result = normalizeSummaryGoals(
      loadEspnFixture("eng1-summary-401878755"),
      matchOf("espn-401878755"),
    );
    if (!result.ok) throw new Error(result.error);
    expect(result.data.map((g) => [g.minute, g.side, g.scorer, g.assist])).toEqual([
      ["10'", "home", "Dominik Szoboszlai", undefined],
      ["13'", "home", "Florian Wirtz", "Rio Ngumoha"],
      ["66'", "home", "Rio Ngumoha", "Bradley Barcola"],
      ["82'", "home", "Víctor Muñoz", "Florian Wirtz"],
    ]);
  });

  it("flags own goals and penalties from the event type, and gives an own goal no assist", () => {
    const result = normalizeSummaryGoals(
      loadEspnFixture("eng1-summary-401878759"),
      matchOf("espn-401878759"),
    );
    if (!result.ok) throw new Error(result.error);
    expect(result.data.map((g) => [g.scorer, g.side, g.ownGoal, g.penalty])).toEqual([
      ["Evanilson", "away", false, false],
      ["Leif Davis", "away", true, false],
      ["Jack Clarke", "home", false, true],
    ]);
    for (const goal of result.data) expect(goal.assist).toBeUndefined();
  });

  it("credits La Liga's own goal to the benefiting side (Barcelona 3-2 Villarreal)", () => {
    const match: Match = {
      ...matchOf("espn-401878755"),
      id: "espn-401882804",
      score: { home: 3, away: 2 },
    };
    const result = normalizeSummaryGoals(loadEspnFixture("esp1-summary-401882804"), match);
    if (!result.ok) throw new Error(result.error);
    const own = result.data.find((g) => g.ownGoal);
    expect(own).toMatchObject({ minute: "67'", side: "home", scorer: "Pau Navarro" });
    expect(result.data.filter((g) => g.side === "home")).toHaveLength(3);
  });

  it("works without assists (leagues where ESPN gives only the scorer)", () => {
    const json = structuredClone(loadEspnFixture("eng1-summary-401878755")) as {
      keyEvents: { participants: unknown[] }[];
    };
    for (const event of json.keyEvents) event.participants = event.participants.slice(0, 1);
    const result = normalizeSummaryGoals(json, matchOf("espn-401878755"));
    if (!result.ok) throw new Error(result.error);
    expect(result.data).toHaveLength(4);
    for (const goal of result.data) expect(goal.assist).toBeUndefined();
  });

  it("fails when the goals do not add up to the score, so the caller keeps its own", () => {
    const wrongScore: Match = { ...matchOf("espn-401878755"), score: { home: 5, away: 0 } };
    const result = normalizeSummaryGoals(loadEspnFixture("eng1-summary-401878755"), wrongScore);
    expect(result.ok).toBe(false);
  });

  it("fails on JSON that is not a summary", () => {
    expect(normalizeSummaryGoals({}, matchOf("espn-401878755")).ok).toBe(false);
  });
});

function libertadoresBoard(month: "202610" | "202611") {
  const result = normalizeScoreboard(
    loadEspnFixture(`lib-scoreboard-${month}`),
    "libertadores",
    newResolver(),
  );
  if (!result.ok) throw new Error(result.error);
  return result.data;
}

describe("phases of a cup", () => {
  it("lists every phase of the calendar in order, a group as a table and the rest as ties", () => {
    const { phases } = libertadoresBoard("202611");
    expect(phases.map((p) => p.order)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(phases.map((p) => p.name)).toEqual([
      "First Stage",
      "Second Stage",
      "Third Stage",
      "Group",
      "Rd of 16",
      "Quarterfinals",
      "Semifinals",
      "Final",
    ]);
    for (const phase of phases) {
      expect(phase.competitionId).toBe("libertadores");
      expect(phase.kind).toBe(phase.name === "Group" ? "table" : "ties");
    }
  });

  it("marks the semi-finals and the final with a stage, no other phase", () => {
    const { phases } = libertadoresBoard("202611");
    expect(phases.map((p) => p.stage)).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      "semi-final",
      "final",
    ]);
    // The key is absent, not undefined, so the JSON snapshot stays clean.
    expect("stage" in (phases.find((p) => p.name === "Quarterfinals") ?? {})).toBe(false);
  });

  it("puts each match in the phase whose window holds its kickoff", () => {
    const october = libertadoresBoard("202610");
    const semifinals = october.phases.find((p) => p.name === "Semifinals");
    expect(semifinals?.matches.map((m) => m.id)).toEqual(october.matches.map((m) => m.id));
    expect(october.phases.find((p) => p.name === "Final")?.matches).toEqual([]);
    const november = libertadoresBoard("202611");
    const final = november.phases.find((p) => p.name === "Final");
    expect(final?.matches.map((m) => m.id)).toEqual(november.matches.map((m) => m.id));
  });

  it("has no phases for a league (another calendarType)", () => {
    const result = normalizeScoreboard(
      loadEspnFixture("por1-scoreboard-202611"),
      "liga-portugal",
      newResolver(),
    );
    if (!result.ok) throw new Error(result.error);
    expect(result.data.phases).toEqual([]);
  });

  it("fails on a list calendar it cannot read", () => {
    const json = structuredClone(loadEspnFixture("lib-scoreboard-202611")) as {
      leagues: { calendar: unknown[] }[];
    };
    const league = json.leagues[0];
    if (league === undefined) throw new Error("fixture has no league");
    league.calendar = [{ entries: [{ label: "Final" }] }];
    expect(normalizeScoreboard(json, "libertadores", newResolver()).ok).toBe(false);
  });

  it("sets the leg of a two-legged tie and none on the single final", () => {
    expect(libertadoresBoard("202610").matches.map((m) => m.leg)).toEqual([1, 1, 2, 2]);
    expect(libertadoresBoard("202611").matches[0]?.leg).toBeUndefined();
  });

  it("names the side that went through once the series is completed, penalties included", () => {
    const [firstLeg, , secondLeg, otherSecondLeg] = libertadoresBoard("202610").matches;
    // The series is not completed after the first leg.
    expect(firstLeg?.tieWinnerId).toBeUndefined();
    // Palmeiras (home) went through on penalties, 5-3.
    expect(secondLeg?.score?.pens).toEqual({ home: 5, away: 3 });
    expect(secondLeg?.tieWinnerId).toBe(secondLeg?.home.id);
    // Flamengo (home) lost on penalties to Estudiantes (away).
    expect(otherSecondLeg?.tieWinnerId).toBe(otherSecondLeg?.away.id);
    expect(libertadoresBoard("202611").matches[0]?.tieWinnerId).toBeUndefined();
  });
});

describe("mergePhases", () => {
  it("joins the months' matches under each phase, once, oldest first", () => {
    const october = libertadoresBoard("202610");
    const november = libertadoresBoard("202611");
    // The October board twice: a match on a month's edge comes from both boards.
    const phases = mergePhases([october.phases, november.phases, october.phases]);
    expect(phases.map((p) => p.order)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    const semifinals = phases.find((p) => p.name === "Semifinals");
    expect(semifinals?.matches.map((m) => m.id)).toEqual(october.matches.map((m) => m.id));
    expect(phases.find((p) => p.name === "Final")?.matches.map((m) => m.id)).toEqual(
      november.matches.map((m) => m.id),
    );
  });

  // Two phases from the fixture's own list, holding the given matches, for the leg tests.
  function twoPhases(first: Match[], second: Match[]): Phase[] {
    const [early, late] = libertadoresBoard("202610").phases.filter((p) => p.kind === "ties");
    if (early === undefined || late === undefined)
      throw new Error("fixture has no two ties phases");
    return [
      { ...early, matches: first },
      { ...late, matches: second },
    ];
  }

  it("moves a second leg that falls in a later window to its first leg's phase", () => {
    const [firstLeg, , secondLeg] = libertadoresBoard("202610").matches;
    if (firstLeg === undefined || secondLeg === undefined) throw new Error("fixture too small");
    // The second leg has the same two teams, home and away swapped.
    const lateSecondLeg: Match = {
      ...secondLeg,
      home: firstLeg.away,
      away: firstLeg.home,
      leg: 2,
      // A week after the first leg, whatever the fixture says.
      kickoffUtc: new Date(Date.parse(firstLeg.kickoffUtc) + 7 * 24 * 3600 * 1000).toISOString(),
    };
    const merged = mergePhases([twoPhases([firstLeg], [lateSecondLeg])]);
    expect(merged[0]?.matches.map((m) => m.id)).toEqual([firstLeg.id, lateSecondLeg.id]);
    expect(merged[1]?.matches).toEqual([]);
  });

  it("leaves a second leg without a first leg where the dates put it", () => {
    const [firstLeg] = libertadoresBoard("202610").matches;
    if (firstLeg === undefined) throw new Error("fixture too small");
    const alone: Match = { ...firstLeg, leg: 2 };
    const merged = mergePhases([twoPhases([], [alone])]);
    expect(merged[0]?.matches).toEqual([]);
    expect(merged[1]?.matches.map((m) => m.id)).toEqual([alone.id]);
  });

  it("never moves a match without a leg", () => {
    const [firstLeg] = libertadoresBoard("202610").matches;
    if (firstLeg === undefined) throw new Error("fixture too small");
    const { leg: _leg, ...withoutLeg } = firstLeg;
    const single: Match = { ...withoutLeg, id: "single-tie" };
    const other: Match = { ...firstLeg, leg: 1 };
    const merged = mergePhases([twoPhases([other], [single])]);
    expect(merged[1]?.matches.map((m) => m.id)).toEqual(["single-tie"]);
  });
});
