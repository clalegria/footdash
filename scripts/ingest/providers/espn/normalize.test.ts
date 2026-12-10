import { describe, expect, it } from "vitest";
import type { Match, Phase } from "../../../../src/model.js";
import { loadTeams } from "../../../lib/config.js";
import { createTeamResolver, type TeamResolver } from "../../teamIdentity.js";
import { loadEspnFixture } from "../../testFixtures.js";
import {
  asQualifyingPhases,
  formatMinute,
  groupRoundsAsTables,
  joinQualifyingPhases,
  LEADERS_TOP_N,
  mapStatus,
  mergePhases,
  normalizeLeaders,
  normalizeScoreboard,
  normalizeStandings,
  normalizeSummaryGoals,
  redCardsFromDetails,
  roundIdOf,
  seasonLabel,
  shortGroupName,
  toUtcIso,
  wentToExtraTime,
} from "./normalize.js";
import type { EspnDetail } from "./schemas.js";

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

describe("wentToExtraTime", () => {
  it("is true for a match that ended after extra time", () => {
    expect(wentToExtraTime("STATUS_FINAL_AET", "120'+2'")).toBe(true);
  });

  it("is true for a shoot-out that followed extra time", () => {
    expect(wentToExtraTime("STATUS_FINAL_PEN", "120'")).toBe(true);
  });

  it("is false for a shoot-out straight after 90 minutes, or with no clock", () => {
    expect(wentToExtraTime("STATUS_FINAL_PEN", "96'")).toBe(false);
    expect(wentToExtraTime("STATUS_FINAL_PEN", undefined)).toBe(false);
  });

  it("is false for a normal full time", () => {
    expect(wentToExtraTime("STATUS_FULL_TIME", "90'+4'")).toBe(false);
  });
});

describe("extra time on a normalized match", () => {
  /** The first event of the Primeira Liga fixture, finished, with the given status shape. */
  function firstMatch(statusName: string, displayClock: string | undefined): Match {
    const json = structuredClone(loadEspnFixture("por1-scoreboard-202611")) as {
      events: {
        status: Record<string, unknown> & {
          type: { name: string; state: string; completed: boolean };
        };
      }[];
    };
    const status = json.events[0]?.status;
    if (status === undefined) throw new Error("fixture has no event");
    status.type.name = statusName;
    status.type.state = "post";
    status.type.completed = true;
    if (displayClock !== undefined) status.displayClock = displayClock;
    const result = normalizeScoreboard(json, "liga-portugal", newResolver());
    if (!result.ok) throw new Error(result.error);
    const match = result.data.matches[0];
    if (match === undefined) throw new Error("no match");
    return match;
  }

  it("sets extraTime on a finished match that ended after extra time", () => {
    const match = firstMatch("STATUS_FINAL_AET", "120'+2'");
    expect(match.status).toBe("FINISHED");
    expect(match.score?.extraTime).toBe(true);
  });

  it("leaves it out for a plain full time", () => {
    expect(firstMatch("STATUS_FULL_TIME", "90'").score?.extraTime).toBeUndefined();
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

  it("sets a team's colour from the scoreboard's color, and ignores a malformed one", () => {
    type Competitor = { team: { color?: string } };
    const copy = structuredClone(json) as {
      events: { competitions: { competitors: Competitor[] }[] }[];
    };
    const competitors = copy.events[0]?.competitions[0]?.competitors;
    if (competitors === undefined || competitors.length < 2) throw new Error("no competitors");
    const [first, second] = competitors;
    if (first === undefined || second === undefined) throw new Error("no competitors");
    first.team.color = "0081AB";
    second.team.color = "not-hex";
    const colourResult = normalizeScoreboard(copy, "liga-portugal", newResolver());
    if (!colourResult.ok) throw new Error(colourResult.error);
    const match = colourResult.data.matches[0];
    if (match === undefined) throw new Error("no match");
    const byId = new Map(colourResult.data.teams.map((t) => [t.id, t]));
    const sides = [match.home.id, match.away.id].map((id) => byId.get(id));
    const colours = sides.map((t) => t?.colour);
    expect(colours).toContain("#0081ab");
    expect(colours.filter((c) => c === undefined)).toHaveLength(1);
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
      expect(row.previousPosition).toBeUndefined();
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

  it("gives each goal its scorer's id as espn-<id>, and none when ESPN gave no id", () => {
    const goals = byId("espn-401878759")?.goals ?? [];
    expect(goals.length).toBeGreaterThan(0);
    for (const goal of goals) expect(goal.scorerId).toMatch(/^espn-\d+$/);
    // The same player has the same id in every goal.
    const clarke = goals.filter((g) => g.scorer === "Jack Clarke");
    expect(new Set(clarke.map((g) => g.scorerId)).size).toBe(1);

    const stripped = structuredClone(json) as {
      events: { competitions: { details?: { athletesInvolved?: { id?: string }[] }[] }[] }[];
    };
    for (const event of stripped.events) {
      for (const detail of event.competitions[0]?.details ?? []) {
        for (const athlete of detail.athletesInvolved ?? []) delete athlete.id;
      }
    }
    const without = normalizeScoreboard(stripped, "premier-league", newResolver());
    if (!without.ok) throw new Error(without.error);
    const noIds = without.data.matches.find((m) => m.id === "espn-401878759")?.goals ?? [];
    expect(noIds).toHaveLength(goals.length);
    for (const goal of noIds) expect(goal.scorerId).toBeUndefined();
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

describe("red cards from the scoreboard", () => {
  const json = loadEspnFixture("eng1-scoreboard-20261129-cards");
  const result = normalizeScoreboard(json, "premier-league", newResolver());
  if (!result.ok) throw new Error(result.error);
  const byId = (id: string) => result.data.matches.find((m) => m.id === id);

  type RawEvent = {
    status: { type: { name: string; state: string; completed: boolean } };
    competitions: { details: EspnDetail[] }[];
  };
  const rawEvents = (json as { events: RawEvent[] }).events;
  const fulham = rawEvents[0]; // Fulham (370, home) v Bournemouth (349, away)
  if (fulham === undefined) throw new Error("fixture has no first event");
  const details = fulham.competitions[0]?.details ?? [];
  const HOME = "370";
  const AWAY = "349";

  it("reads a second yellow as one plain red card and ignores yellows", () => {
    // Kluivert (Bournemouth, away): yellow 80', red 90'+6', plus an unnamed yellow at 90'+6'.
    expect(byId("espn-401879228")?.redCards).toEqual([
      { minute: "90+6'", side: "away", player: "Justin Kluivert" },
    ]);
  });

  it("reads a straight red", () => {
    // Meunier (Sunderland, home) at 12'.
    expect(byId("espn-401879224")?.redCards).toEqual([
      { minute: "12'", side: "home", player: "Thomas Meunier" },
    ]);
  });

  it("gives a finished match without a red card an empty list", () => {
    const clean = details.filter((d) => d.redCard !== true);
    expect(redCardsFromDetails(clean, HOME, AWAY)).toEqual([]);
    const board = structuredClone(json) as { events: { competitions: { details: unknown[] }[] }[] };
    const first = board.events[0]?.competitions[0];
    if (first === undefined) throw new Error("fixture has no first event");
    first.details = clean;
    const again = normalizeScoreboard(board, "premier-league", newResolver());
    if (!again.ok) throw new Error(again.error);
    expect(again.data.matches[0]?.status).toBe("FINISHED");
    expect(again.data.matches[0]?.redCards).toEqual([]);
  });

  it("drops a card that names nobody (a coach's red)", () => {
    const red = details.find((d) => d.redCard === true);
    if (red === undefined) throw new Error("fixture has no red card");
    const { athletesInvolved: _named, ...unnamed } = red;
    expect(redCardsFromDetails([unnamed], HOME, AWAY)).toEqual([]);
    const empty = { ...red, athletesInvolved: [] };
    expect(redCardsFromDetails([empty], HOME, AWAY)).toEqual([]);
  });

  it("skips a shoot-out entry", () => {
    const red = details.find((d) => d.redCard === true);
    if (red === undefined) throw new Error("fixture has no red card");
    expect(redCardsFromDetails([{ ...red, shootout: true }], HOME, AWAY)).toEqual([]);
  });

  it("skips an entry whose team is neither side, or with no clock", () => {
    const red = details.find((d) => d.redCard === true);
    if (red === undefined) throw new Error("fixture has no red card");
    expect(redCardsFromDetails([{ ...red, team: { id: "999999" } }], HOME, AWAY)).toEqual([]);
    expect(redCardsFromDetails([{ ...red, team: undefined }], HOME, AWAY)).toEqual([]);
    expect(redCardsFromDetails([{ ...red, clock: undefined }], HOME, AWAY)).toEqual([]);
  });

  it("keeps several reds in the order ESPN lists them, one per side", () => {
    const red = details.find((d) => d.redCard === true);
    if (red === undefined) throw new Error("fixture has no red card");
    const other = { ...red, clock: { displayValue: "12'" }, team: { id: HOME } };
    expect(redCardsFromDetails([other, red], HOME, AWAY).map((c) => [c.minute, c.side])).toEqual([
      ["12'", "home"],
      ["90+6'", "away"],
    ]);
  });

  it("sets no redCards on a scheduled match", () => {
    const board = structuredClone(json) as { events: RawEvent[] };
    for (const event of board.events) {
      event.status.type = { name: "STATUS_SCHEDULED", state: "pre", completed: false };
    }
    const again = normalizeScoreboard(board, "premier-league", newResolver());
    if (!again.ok) throw new Error(again.error);
    expect(again.data.matches.length).toBeGreaterThan(0);
    for (const match of again.data.matches) {
      expect(match.status).toBe("SCHEDULED");
      expect(match.redCards).toBeUndefined();
    }
  });

  it("sets redCards on every finished match", () => {
    const finished = result.data.matches.filter((m) => m.status === "FINISHED");
    expect(finished.length).toBeGreaterThan(0);
    for (const match of finished) expect(Array.isArray(match.redCards)).toBe(true);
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

  it("reads the scorer's and the assist's ids as espn-<id>", () => {
    const result = normalizeSummaryGoals(
      loadEspnFixture("eng1-summary-401878755"),
      matchOf("espn-401878755"),
    );
    if (!result.ok) throw new Error(result.error);
    const [first, second, third, fourth] = result.data;
    // A goal with no assist has no assist id.
    expect(first?.scorerId).toMatch(/^espn-\d+$/);
    expect(first?.assist).toBeUndefined();
    expect(first?.assistId).toBeUndefined();
    expect(second?.scorerId).toMatch(/^espn-\d+$/);
    expect(second?.assistId).toMatch(/^espn-\d+$/);
    // Rio Ngumoha assists the 2nd goal and scores the 3rd: one id for both.
    expect(second?.assistId).toBe(third?.scorerId);
    // Florian Wirtz scores the 2nd and assists the 4th.
    expect(fourth?.assistId).toBe(second?.scorerId);
    // The summary and the scoreboard agree on a player's id.
    const board = matchOf("espn-401878755").goals ?? [];
    expect(board.map((g) => g.scorerId)).toEqual(result.data.map((g) => g.scorerId));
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
    for (const goal of result.data) {
      expect(goal.assist).toBeUndefined();
      expect(goal.assistId).toBeUndefined();
    }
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

  it("gives every knockout phase a round id, and a table phase none", () => {
    const { phases } = libertadoresBoard("202611");
    expect(phases.map((p) => p.round)).toEqual([
      "first-stage",
      "second-stage",
      "third-stage",
      undefined,
      "round-of-16",
      "quarter-final",
      "semi-final",
      "final",
    ]);
    // The key is absent, not undefined, so the JSON snapshot stays clean.
    expect("round" in (phases.find((p) => p.name === "Group") ?? {})).toBe(false);
  });

  it("names each match's round after its phase", () => {
    const { matches } = libertadoresBoard("202610");
    for (const match of matches) expect(match.round).toBe("Semifinals");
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

describe("roundIdOf", () => {
  // Each entry is ESPN's calendar label and the season.slug of that round's events.
  const pairs: { label: string; slug: string; id: string }[] = [
    { label: "4th Round", slug: "4th-round", id: "4th-round" },
    { label: "First Round", slug: "first-round", id: "first-round" },
    { label: "Seventh Round", slug: "seventh-round", id: "seventh-round" },
    { label: "Rd of 16", slug: "round-of-16", id: "round-of-16" },
    { label: "Round of 16", slug: "round-of-16", id: "round-of-16" },
    { label: "Round of 32", slug: "round-of-32", id: "round-of-32" },
    { label: "Quarterfinals", slug: "quarterfinals", id: "quarter-final" },
    { label: "Semifinals", slug: "semifinals", id: "semi-final" },
    { label: "Final", slug: "final", id: "final" },
    { label: "Knockout Round Playoffs", slug: "knockout-round-playoffs", id: "playoff" },
    { label: "Preliminary Round", slug: "preliminary-round", id: "preliminary-round" },
    { label: "First Stage", slug: "first-stage", id: "first-stage" },
    { label: "League Phase", slug: "league-phase", id: "league-phase" },
  ];

  it("gives a label and its slug the same id", () => {
    for (const { label, slug, id } of pairs) {
      expect(roundIdOf(label), label).toBe(id);
      expect(roundIdOf(slug), slug).toBe(id);
    }
  });

  it("makes an edition name (a supercup's single match) the final", () => {
    expect(roundIdOf("2026 Italian Supercoppa")).toBe("final");
    expect(roundIdOf("2026-english-fa-community-shield")).toBe("final");
    expect(roundIdOf("2026-franz-beckenbauer-supercup")).toBe("final");
    expect(roundIdOf("2026-italian-supercoppa")).toBe("final");
  });
});

/** A bare ESPN event, with as much as the normalizer reads. */
function cupEvent(id: string, date: string, slug?: string) {
  return {
    id,
    date,
    ...(slug === undefined ? {} : { season: { slug } }),
    status: { type: { name: "STATUS_SCHEDULED", state: "pre", completed: false } },
    competitions: [
      {
        competitors: [
          { homeAway: "home", score: "0", team: { id: `${id}1`, displayName: `Home ${id}` } },
          { homeAway: "away", score: "0", team: { id: `${id}2`, displayName: `Away ${id}` } },
        ],
      },
    ],
  };
}

function cupBoard(calendarType: string, entries: unknown[] | undefined, events: unknown[]) {
  return {
    leagues: [
      {
        season: { startDate: "2026-07-01T04:00Z", displayName: "2026-27 Test Cup" },
        calendarType,
        ...(entries === undefined ? {} : { calendar: [{ entries }] }),
      },
    ],
    events,
  };
}

function entry(label: string, value: number, startDate: string, endDate: string) {
  return { label, value: String(value), detail: "", startDate, endDate };
}

function cupBoardData(json: unknown, type: "cup" | "league" = "cup") {
  const result = normalizeScoreboard(json, "taca", newResolver(), type);
  if (!result.ok) throw new Error(result.error);
  return result.data;
}

describe("rounds of a cup from the event's season.slug", () => {
  // Taça de Portugal: the windows of the late rounds overlap, so dates cannot place a match.
  const overlapping = [
    entry("Quarterfinals", 1, "2026-12-26T00:00Z", "2027-07-01T00:00Z"),
    entry("Semifinals", 2, "2026-12-27T00:00Z", "2027-07-01T00:00Z"),
    entry("Final", 3, "2026-12-28T00:00Z", "2027-07-01T00:00Z"),
  ];

  it("assigns each match to the phase of its slug, whatever the dates say", () => {
    const board = cupBoard("list", overlapping, [
      cupEvent("1", "2027-01-10T20:00Z", "quarterfinals"),
      cupEvent("2", "2027-02-10T20:00Z", "semifinals"),
      cupEvent("3", "2027-05-30T20:00Z", "final"),
    ]);
    const { phases } = cupBoardData(board);
    expect(phases.map((p) => [p.round, p.matches.map((m) => m.id)])).toEqual([
      ["quarter-final", ["espn-1"]],
      ["semi-final", ["espn-2"]],
      ["final", ["espn-3"]],
    ]);
  });

  it("falls back to the date window for an event with no slug", () => {
    const board = cupBoard(
      "list",
      [entry("Final", 1, "2026-12-28T00:00Z", "2027-07-01T00:00Z")],
      [cupEvent("1", "2027-05-30T20:00Z"), cupEvent("2", "2026-11-01T20:00Z")],
    );
    const { phases } = cupBoardData(board);
    expect(phases[0]?.matches.map((m) => m.id)).toEqual(["espn-1"]);
  });

  it("sets each match's round to the provider's name, in the snapshot's field order", () => {
    const board = cupBoard("list", overlapping, [
      cupEvent("1", "2027-01-10T20:00Z", "quarterfinals"),
    ]);
    const { matches, phases } = cupBoardData(board);
    expect(matches[0]?.round).toBe("Quarterfinals");
    expect(Object.keys(matches[0] ?? {}).slice(0, 3)).toEqual(["id", "competitionId", "round"]);
    expect(phases[0]?.matches[0]).toBe(matches[0]);
  });

  it("gives a league match no round and no phases", () => {
    const board = cupBoard("day", undefined, [
      cupEvent("1", "2026-11-10T20:00Z", "regular-season"),
    ]);
    const { matches, phases } = cupBoardData(board, "league");
    expect(phases).toEqual([]);
    expect(matches[0]?.round).toBeUndefined();
  });

  it("puts a league-phase match in no knockout phase, with its table phase's name as round", () => {
    const board = cupBoard(
      "list",
      [
        entry("League Phase", 1, "2026-09-01T00:00Z", "2027-02-01T00:00Z"),
        entry("Final", 2, "2026-12-28T00:00Z", "2027-07-01T00:00Z"),
      ],
      [cupEvent("1", "2026-11-10T20:00Z", "league-phase")],
    );
    const { matches, phases } = cupBoardData(board);
    expect(phases.map((p) => p.matches.length)).toEqual([0, 0]);
    expect(matches[0]?.round).toBe("League Phase");
  });
});

describe("a supercup", () => {
  it("with calendarType day has one Final phase holding every match", () => {
    const board = cupBoard("day", undefined, [
      cupEvent("1", "2026-08-09T15:00Z", "2026-english-fa-community-shield"),
    ]);
    const { phases, matches } = cupBoardData(board);
    expect(phases).toHaveLength(1);
    expect(phases[0]).toMatchObject({ order: 1, name: "Final", kind: "ties", round: "final" });
    expect(phases[0]?.matches.map((m) => m.id)).toEqual(["espn-1"]);
    expect(matches[0]?.round).toBe("Final");
  });

  it("with one edition entry in its calendar is the final, named Final", () => {
    const board = cupBoard(
      "list",
      [entry("2026 Italian Supercoppa", 1, "2026-12-01T00:00Z", "2027-01-31T00:00Z")],
      [cupEvent("1", "2027-01-05T20:00Z", "2026-italian-supercoppa")],
    );
    const { phases, matches } = cupBoardData(board);
    expect(phases[0]).toMatchObject({ name: "Final", round: "final", kind: "ties" });
    expect(phases[0]?.matches).toHaveLength(1);
    expect(matches[0]?.round).toBe("Final");
  });
});

describe("qualifying phases", () => {
  const qualMatch = (id: string, round: string): Match => ({
    id,
    competitionId: "champions-league",
    round,
    kickoffUtc: "2026-07-14T18:00:00Z",
    status: "FINISHED",
    home: { id: "a", name: "A" },
    away: { id: "b", name: "B" },
    importance: 0,
    source: "espn",
  });
  const tiesPhase = (order: number, name: string, round: string, matches: Match[]): Phase => ({
    competitionId: "champions-league",
    order,
    name,
    kind: "ties",
    round,
    matches,
  });

  it("renames each ties phase and its matches so they never collide with the main rounds", () => {
    const phases = asQualifyingPhases([
      tiesPhase(1, "First Round", "first-round", [qualMatch("m1", "First Round")]),
      tiesPhase(2, "Playoff Round", "playoff-round", [qualMatch("m2", "Playoff Round")]),
    ]);
    expect(phases.map((p) => [p.order, p.round, p.name])).toEqual([
      [1, "qualifying-first-round", "Qualifying First Round"],
      [2, "qualifying-playoff-round", "Qualifying Playoff Round"],
    ]);
    expect(phases[0]?.matches[0]?.round).toBe("Qualifying First Round");
    expect(Object.keys(phases[0]?.matches[0] ?? {}).slice(0, 3)).toEqual([
      "id",
      "competitionId",
      "round",
    ]);
  });

  it("puts the qualifying phases first and shifts the main phases' orders", () => {
    const qualifying = asQualifyingPhases([
      tiesPhase(1, "First Round", "first-round", []),
      tiesPhase(2, "Second Round", "second-round", []),
    ]);
    const main: Phase[] = [
      {
        competitionId: "champions-league",
        order: 1,
        name: "League Phase",
        kind: "table",
        matches: [],
      },
      tiesPhase(2, "Final", "final", []),
    ];
    const joined = joinQualifyingPhases(qualifying, main);
    expect(joined.map((p) => [p.order, p.name])).toEqual([
      [1, "Qualifying First Round"],
      [2, "Qualifying Second Round"],
      [3, "League Phase"],
      [4, "Final"],
    ]);
  });
});

describe("calendarEndUtc", () => {
  it("is the latest calendar end of a list calendar, and null for a league", () => {
    const cup = normalizeScoreboard(
      loadEspnFixture("lib-scoreboard-202611"),
      "libertadores",
      newResolver(),
    );
    if (!cup.ok) throw new Error(cup.error);
    expect(cup.data.calendarEndUtc).not.toBeNull();
    const league = normalizeScoreboard(
      loadEspnFixture("por1-scoreboard-202611"),
      "liga-portugal",
      newResolver(),
    );
    if (!league.ok) throw new Error(league.error);
    expect(league.data.calendarEndUtc).toBeNull();
  });
});

describe("calendarEntryEndsUtc and the Nations League's March phases", () => {
  it("lists every calendar entry's end in order, and [] without a list calendar", () => {
    const league = normalizeScoreboard(
      loadEspnFixture("por1-scoreboard-202611"),
      "liga-portugal",
      newResolver(),
    );
    if (!league.ok) throw new Error(league.error);
    expect(league.data.calendarEntryEndsUtc).toEqual([]);
  });

  it("puts the March events in the quarter-finals and the promotion/relegation playoffs", () => {
    const board = normalizeScoreboard(
      loadEspnFixture("unl-scoreboard-202703"),
      "nations-league",
      newResolver(),
      "tournament",
    );
    if (!board.ok) throw new Error(board.error);
    expect(board.data.phases.map((p) => [p.order, p.name, p.kind, p.round])).toEqual([
      [1, "League Phase", "table", undefined],
      [2, "Quarterfinals", "ties", "quarter-final"],
      [3, "Promotion/Relegation Playoffs", "ties", "promotion-relegation-playoffs"],
      [4, "Semifinals", "ties", "semi-final"],
      [5, "3rd-Place Match", "ties", "3rd-place-match"],
      [6, "Final", "ties", "final"],
    ]);
    const counts = board.data.phases.map((p) => p.matches.length);
    expect(counts).toEqual([0, 3, 2, 0, 0, 0]);
    expect(board.data.matches.every((m) => m.status === "SCHEDULED")).toBe(true);
  });

  it("maps the event slugs to round ids", () => {
    expect(roundIdOf("quarterfinals")).toBe("quarter-final");
    expect(roundIdOf("promotionrelegation-playoffs")).toBe("promotion-relegation-playoffs");
  });
});

describe("groupRoundsAsTables", () => {
  // A ties phase holding one match for each pair of team ids.
  function phaseOf(round: string, pairs: [string, string][]): Phase {
    const [sample] = libertadoresBoard("202610").matches;
    if (sample === undefined) throw new Error("fixture too small");
    const matches = pairs.map(([home, away], i) => ({
      ...sample,
      id: `m${i}`,
      home: { ...sample.home, id: home },
      away: { ...sample.away, id: away },
    }));
    return { competitionId: "x", order: 1, name: "Third Round", kind: "ties", round, matches };
  }

  it("keeps a knockout round, where each team meets one opponent over two legs", () => {
    const phase = phaseOf("playoff", [
      ["a", "b"],
      ["b", "a"],
      ["c", "d"],
    ]);
    expect(groupRoundsAsTables([phase])).toEqual([phase]);
  });

  it("turns a round where a team meets two opponents into a table phase", () => {
    const phase = phaseOf("third-round", [
      ["a", "b"],
      ["a", "c"],
    ]);
    expect(groupRoundsAsTables([phase])).toEqual([
      { competitionId: "x", order: 1, name: "Third Round", kind: "table", matches: [] },
    ]);
  });

  it("names a group round ESPN calls Final the league phase", () => {
    const phase = phaseOf("final", [
      ["a", "b"],
      ["c", "a"],
    ]);
    expect(groupRoundsAsTables([phase])[0]?.name).toBe("League Phase");
  });
});

describe("shortGroupName", () => {
  it("keeps only the group from ESPN's long names", () => {
    expect(shortGroupName("2026 FIFA World Cup¤ CAF Qualifying - Group A")).toBe("Group A");
    expect(shortGroupName("Group B")).toBe("Group B");
    expect(shortGroupName("Eastern Conference")).toBe("Eastern Conference");
  });
});

describe("a group match the calendar spells differently", () => {
  it("goes to the table phase, not the knockout window its date falls in", () => {
    // ESPN's CAF qualifiers tag group matches "group-stage" while the calendar says "Group".
    const json = structuredClone(loadEspnFixture("lib-scoreboard-202610")) as {
      events: { season?: { slug: string } }[];
    };
    const [first] = json.events;
    if (first === undefined) throw new Error("fixture has no events");
    first.season = { slug: "group-stage" };
    const result = normalizeScoreboard(json, "libertadores", newResolver());
    if (!result.ok) throw new Error(result.error);
    const [match] = result.data.matches;
    expect(match?.round).toBe("Group");
    const inTies = result.data.phases.flatMap((p) => p.matches).some((m) => m.id === match?.id);
    expect(inTies).toBe(false);
  });
});

describe("draw placeholders", () => {
  it("leaves out a match between two placeholder teams, and keeps the rest", () => {
    type Competitor = { team: { isActive?: boolean; logo?: string } };
    const json = structuredClone(loadEspnFixture("lib-scoreboard-202610")) as {
      events: { id: string; competitions: { competitors: Competitor[] }[] }[];
    };
    const [first] = json.events;
    if (first === undefined) throw new Error("fixture has no events");
    for (const competitor of first.competitions[0]?.competitors ?? []) {
      competitor.team.isActive = false;
      competitor.team.logo = "";
    }
    const result = normalizeScoreboard(json, "libertadores", newResolver());
    if (!result.ok) throw new Error(result.error);
    expect(result.data.matches.map((m) => m.id)).not.toContain(`espn-${first.id}`);
    expect(result.data.matches).toHaveLength(json.events.length - 1);
  });

  it("leaves out a TBD Home v TBD Away match, which ESPN keeps active", () => {
    const json = loadEspnFixture("u21-scoreboard-202706-tbd") as { events: { name: string }[] };
    const real = json.events.filter((event) => !event.name.includes("TBD"));
    const result = normalizeScoreboard(json, "u21-euros", newResolver(), "tournament");
    if (!result.ok) throw new Error(result.error);
    expect(result.data.matches).toHaveLength(real.length);
    expect(result.data.phases.flatMap((phase) => phase.matches)).toHaveLength(0);
  });
});
