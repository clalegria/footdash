import { describe, expect, it } from "vitest";
import type { Match } from "../../../../src/model.js";
import { loadCompetitions, loadTeams } from "../../../lib/config.js";
import { loadTheSportsDbFixture } from "../../testFixtures.js";
import {
  FREE_TIER_EVENT_CAP,
  kickoffOf,
  mapStatus,
  normalizeLeague,
  normalizeSeasonEvents,
  type SeasonInput,
  seasonLabel,
} from "./normalize.js";

const teams = loadTeams().teams;
const competitions = loadCompetitions().competitions;

/** The cup's real config: its round_sizes are read, not restated. */
function inputFor(competitionId: string): SeasonInput {
  const config = competitions.find((c) => c.id === competitionId);
  if (config?.round_sizes === undefined) throw new Error(`no round_sizes for ${competitionId}`);
  return { competitionId, roundSizes: config.round_sizes, teams, known: [] };
}

function seasonOf(file: string, rawSeason: string, input: SeasonInput) {
  const result = normalizeSeasonEvents(loadTheSportsDbFixture(file), rawSeason, input);
  if (!result.ok) throw new Error(result.error);
  return result.data;
}

/** The fixture's events as raw objects, to build edge cases from. */
function eventsOf(file: string): Record<string, unknown>[] {
  const json = loadTheSportsDbFixture(file) as { events: Record<string, unknown>[] };
  return json.events;
}

function matchesOfRound(phases: { round?: string; matches: Match[] }[], round: string): Match[] {
  return phases.find((phase) => phase.round === round)?.matches ?? [];
}

const bareEvent = { idEvent: "1", strHomeTeam: "A", strAwayTeam: "B" };

describe("seasonLabel", () => {
  it("shortens a two-year season and leaves anything else as given", () => {
    expect(seasonLabel("2026-2027")).toBe("2026-27");
    expect(seasonLabel("2026")).toBe("2026");
    expect(seasonLabel("26/27")).toBe("26/27");
  });
});

describe("normalizeLeague", () => {
  it("reads the current season from the recorded responses", () => {
    expect(normalizeLeague(loadTheSportsDbFixture("lookupleague-4509"))).toEqual({
      ok: true,
      data: "2026-2027",
    });
    expect(normalizeLeague(loadTheSportsDbFixture("lookupleague-5924"))).toEqual({
      ok: true,
      data: "2026",
    });
  });

  it("fails on a response with no league", () => {
    expect(normalizeLeague({ leagues: [] }).ok).toBe(false);
    expect(normalizeLeague({ leagues: null }).ok).toBe(false);
    expect(normalizeLeague("error code: 1015").ok).toBe(false);
  });
});

describe("mapStatus", () => {
  it("maps the provider's codes and names", () => {
    for (const code of ["FT", "AET", "PEN", "AP", "Match Finished"]) {
      expect(mapStatus(code, "no"), code).toBe("FINISHED");
    }
    for (const code of ["NS", "TBD", "Not Started"]) {
      expect(mapStatus(code, "no"), code).toBe("SCHEDULED");
    }
    for (const code of ["PST", "Match Postponed"]) {
      expect(mapStatus(code, "no"), code).toBe("POSTPONED");
    }
    for (const code of ["CANC", "ABD", "Match Cancelled", "Match Abandoned"]) {
      expect(mapStatus(code, "no"), code).toBe("CANCELLED");
    }
    for (const code of ["1H", "HT", "2H", "ET", "BT", "P", "LIVE", "INT"]) {
      expect(mapStatus(code, "no"), code).toBe("LIVE");
    }
  });

  it("strPostponed yes wins over a not-started status", () => {
    expect(mapStatus("NS", "yes")).toBe("POSTPONED");
  });

  it("an unknown or missing status is null", () => {
    expect(mapStatus("SUSP", "no")).toBeNull();
    expect(mapStatus(null, null)).toBeNull();
  });
});

describe("kickoffOf", () => {
  it("reads the timestamp as UTC in the format ESPN's normalize writes", () => {
    const event = { ...bareEvent, strTimestamp: "2026-01-10T20:00:00" };
    expect(kickoffOf(event)).toBe("2026-01-10T20:00:00Z");
  });

  it("falls back to the date and time, or midnight when there is no time", () => {
    const base = { ...bareEvent, strTimestamp: null };
    expect(kickoffOf({ ...base, dateEvent: "2026-01-10", strTime: "20:15:00" })).toBe(
      "2026-01-10T20:15:00Z",
    );
    expect(kickoffOf({ ...base, dateEvent: "2026-01-10", strTime: null })).toBe(
      "2026-01-10T00:00:00Z",
    );
    expect(kickoffOf(base)).toBeNull();
  });
});

describe("normalizeSeasonEvents: Taça da Liga 2026-27, mid-season", () => {
  const input = inputFor("taca-da-liga");
  const data = seasonOf("eventsseason-4509-2026-2027", "2026-2027", input);
  const rounds = Object.keys(input.roundSizes);
  const { matches, phases } = data.competition;

  it("labels the season, with no table or leaders", () => {
    expect(data.competition.season).toBe("2026-27");
    expect(data.competition.standings).toEqual([]);
    expect(data.competition.leaders).toEqual({
      competitionId: "taca-da-liga",
      goals: [],
      assists: [],
    });
  });

  it("has one ties phase per round_sizes entry, in order, with ESPN's round names", () => {
    expect(phases.map((phase) => phase.round)).toEqual(rounds);
    expect(phases.map((phase) => phase.order)).toEqual(rounds.map((_, index) => index + 1));
    expect(phases.every((phase) => phase.kind === "ties")).toBe(true);
    expect(phases.map((phase) => phase.name)).toEqual(["Quarterfinals", "Semifinals", "Final"]);
    // Each match carries its phase's name as its round.
    for (const phase of phases) {
      for (const match of phase.matches) expect(match.round).toBe(phase.name);
    }
  });

  it("deals the matches oldest first into the rounds, leaving a round with none empty", () => {
    const sorted = [...matches].sort((a, b) => a.kickoffUtc.localeCompare(b.kickoffUtc));
    expect(matches).toEqual(sorted);
    const firstRound = rounds[0] ?? "";
    expect(phases[0]?.matches).toEqual(matches.slice(0, input.roundSizes[firstRound]));
    const lastRound = rounds[rounds.length - 1] ?? "";
    expect(matchesOfRound(phases, lastRound)).toEqual([]);
    // The 18:45 Braga match is played before the 20:45 Benfica one on the same day.
    const braga = matches.findIndex((m) => m.home.id === "braga");
    const benfica = matches.findIndex((m) => m.home.id === "sl-benfica");
    expect(braga).toBeGreaterThanOrEqual(0);
    expect(braga).toBeLessThan(benfica);
  });

  it("writes the canonical match fields, in the order ESPN's matches have them", () => {
    const first = matches[0];
    expect(first).toEqual({
      id: "thesportsdb-2533254",
      competitionId: "taca-da-liga",
      round: "Quarterfinals",
      kickoffUtc: "2026-10-27T20:15:00Z",
      status: "FINISHED",
      home: { id: "sporting-cp", name: "Sporting CP" },
      away: { id: "cs-maritimo", name: "Marítimo" },
      importance: 0,
      source: "thesportsdb",
      score: { home: 2, away: 1 },
    });
    expect(Object.keys(first ?? {})).toEqual([
      "id",
      "competitionId",
      "round",
      "kickoffUtc",
      "status",
      "home",
      "away",
      "importance",
      "source",
      "score",
    ]);
  });

  it("gives no score to a match not started, and none has goals or red cards", () => {
    const scheduled = matches.filter((m) => m.status === "SCHEDULED");
    expect(scheduled.length).toBeGreaterThan(0);
    for (const match of scheduled) expect(match.score).toBeUndefined();
    for (const match of matches) {
      expect(match.goals).toBeUndefined();
      expect(match.redCards).toBeUndefined();
    }
  });

  it("names the winner of a level finished match as the team that plays on", () => {
    const level = matches.filter((m) => m.status === "FINISHED" && m.score?.home === m.score?.away);
    expect(level).toHaveLength(1);
    expect(level[0]?.score).toEqual({ home: 2, away: 2 });
    expect(level[0]?.away.id).toBe("fc-famalicao");
    expect(level[0]?.tieWinnerId).toBe("fc-famalicao");
    expect(matches.filter((m) => m.tieWinnerId !== undefined)).toHaveLength(1);
  });

  it("lists each team once, and every team a match mentions", () => {
    const ids = data.competition.teams.map((team) => team.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const match of matches) {
      expect(ids).toContain(match.home.id);
      expect(ids).toContain(match.away.id);
    }
  });

  it("notes every team name that matched nothing, and none that matched", () => {
    const configured = new Set(Object.keys(teams));
    const unmatched = data.competition.teams.filter((team) => !configured.has(team.id));
    expect(data.notes).toHaveLength(unmatched.length);
    for (const team of unmatched) {
      expect(data.notes.some((note) => note.includes(`"${team.name}"`))).toBe(true);
    }
    expect(data.notes.every((note) => note.includes("taca-da-liga"))).toBe(true);
  });
});

describe("normalizeSeasonEvents: Taça da Liga 2025-26, complete", () => {
  const input = inputFor("taca-da-liga");
  const data = seasonOf("eventsseason-4509-2025-2026", "2025-2026", input);

  it("fills every round, the final last", () => {
    for (const [round, size] of Object.entries(input.roundSizes)) {
      expect(matchesOfRound(data.competition.phases, round)).toHaveLength(size);
    }
    const finalMatch = data.competition.matches[data.competition.matches.length - 1];
    expect(finalMatch?.round).toBe("Final");
    expect(finalMatch?.kickoffUtc).toBe("2026-01-10T20:00:00Z");
    expect(finalMatch?.score).toEqual({ home: 2, away: 1 });
    expect(data.competition.season).toBe("2025-26");
  });

  it("sets no winner when no match is level", () => {
    expect(data.competition.matches.every((match) => match.tieWinnerId === undefined)).toBe(true);
  });
});

describe("normalizeSeasonEvents: Supertaça", () => {
  const input = inputFor("supertaca");
  const data = seasonOf("eventsseason-5924-2026", "2026", input);

  it("is one Final phase with the one match, the season as given", () => {
    expect(data.competition.season).toBe("2026");
    expect(data.competition.phases).toHaveLength(1);
    expect(data.competition.phases[0]).toMatchObject({ round: "final", name: "Final", order: 1 });
    expect(data.competition.matches).toHaveLength(1);
    expect(data.competition.matches[0]).toMatchObject({
      id: "thesportsdb-2532943",
      round: "Final",
      kickoffUtc: "2026-08-01T19:15:00Z",
      score: { home: 1, away: 0 },
    });
    expect(data.competition.matches[0]?.home.id).toBe("fc-porto");
  });
});

describe("normalizeSeasonEvents: sorting and ties", () => {
  const input = inputFor("taca-da-liga");

  it("gives the same result whatever order the events arrive in", () => {
    const events = eventsOf("eventsseason-4509-2025-2026");
    const forward = normalizeSeasonEvents({ events }, "2025-2026", input);
    const backward = normalizeSeasonEvents({ events: [...events].reverse() }, "2025-2026", input);
    expect(forward.ok).toBe(true);
    expect(backward).toEqual(forward);
  });

  it("orders two events at the same time by event id", () => {
    const single: SeasonInput = { competitionId: "x", roundSizes: { final: 2 }, teams, known: [] };
    const base = { strTimestamp: "2026-01-10T20:00:00", strStatus: "NS", strPostponed: "no" };
    const events = [
      { ...base, idEvent: "10", strHomeTeam: "Alfa", strAwayTeam: "Beta" },
      { ...base, idEvent: "9", strHomeTeam: "Gama", strAwayTeam: "Delta" },
    ];
    const result = normalizeSeasonEvents({ events }, "2026", single);
    expect(result.ok && result.data.competition.matches.map((m) => m.id)).toEqual([
      "thesportsdb-9",
      "thesportsdb-10",
    ]);
  });

  it("leaves the winner out when neither team of a level match plays in a later round", () => {
    const sizes: SeasonInput = {
      competitionId: "x",
      roundSizes: { "semi-final": 2, final: 1 },
      teams,
      known: [],
    };
    const level = (idEvent: string, time: string, home: string, away: string) => ({
      idEvent,
      strTimestamp: `2026-01-10T${time}:00`,
      strHomeTeam: home,
      strAwayTeam: away,
      intHomeScore: "1",
      intAwayScore: "1",
      strStatus: "PEN",
      strPostponed: "no",
    });
    // The final has none of the four semi-final teams, so nobody is known to have gone through.
    const events = [
      level("1", "10:00", "Alfa", "Beta"),
      level("2", "12:00", "Gama", "Delta"),
      level("3", "20:00", "Epsilon", "Zeta"),
    ];
    const result = normalizeSeasonEvents({ events }, "2026", sizes);
    if (!result.ok) throw new Error(result.error);
    for (const match of result.data.competition.matches) {
      expect(match.tieWinnerId).toBeUndefined();
    }
  });

  it("leaves the winner out when both teams of a level match play in a later round", () => {
    const sizes: SeasonInput = {
      competitionId: "x",
      roundSizes: { "semi-final": 1, final: 1 },
      teams,
      known: [],
    };
    const event = (idEvent: string, time: string, status: string, score: string) => ({
      idEvent,
      strTimestamp: `2026-01-10T${time}:00`,
      strHomeTeam: "Alfa",
      strAwayTeam: "Beta",
      intHomeScore: score,
      intAwayScore: score,
      strStatus: status,
      strPostponed: "no",
    });
    const events = [event("1", "10:00", "PEN", "1"), event("2", "20:00", "NS", "0")];
    const result = normalizeSeasonEvents({ events }, "2026", sizes);
    if (!result.ok) throw new Error(result.error);
    expect(result.data.competition.matches[0]?.tieWinnerId).toBeUndefined();
  });
});

describe("normalizeSeasonEvents: status and score", () => {
  const input = inputFor("supertaca");
  const base = {
    idEvent: "1",
    strTimestamp: "2026-08-01T19:15:00",
    strHomeTeam: "Alfa",
    strAwayTeam: "Beta",
    intHomeScore: "1",
    intAwayScore: "0",
    strStatus: "2H",
    strPostponed: "no",
  };
  const run = (overrides: Record<string, unknown>) =>
    normalizeSeasonEvents({ events: [{ ...base, ...overrides }] }, "2026", input);

  it("a live match has its score; a postponed one has none", () => {
    const live = run({});
    expect(live.ok && live.data.competition.matches[0]).toMatchObject({
      status: "LIVE",
      score: { home: 1, away: 0 },
    });
    const postponed = run({
      strStatus: "NS",
      strPostponed: "yes",
      intHomeScore: null,
      intAwayScore: null,
    });
    expect(postponed.ok && postponed.data.competition.matches[0]?.status).toBe("POSTPONED");
    expect(postponed.ok && postponed.data.competition.matches[0]?.score).toBeUndefined();
  });

  it("marks extra time only for AET, not for PEN", () => {
    const aet = run({ strStatus: "AET" });
    expect(aet.ok && aet.data.competition.matches[0]?.score?.extraTime).toBe(true);
    const pen = run({ strStatus: "PEN" });
    expect(pen.ok && pen.data.competition.matches[0]?.score?.extraTime).toBeUndefined();
  });

  it("fails on a status it does not know, naming it", () => {
    const result = run({ strStatus: "WAT" });
    expect(result.ok).toBe(false);
    expect(!result.ok && result.error).toContain("WAT");
  });

  it("fails on a finished or live match with no score", () => {
    expect(run({ strStatus: "FT", intHomeScore: null, intAwayScore: null }).ok).toBe(false);
    expect(run({ intHomeScore: null }).ok).toBe(false);
  });

  it("fails on an event with no date", () => {
    expect(run({ strTimestamp: null, dateEvent: null }).ok).toBe(false);
  });
});

describe("normalizeSeasonEvents: failures keep the last good data", () => {
  const input = inputFor("taca-da-liga");
  const total = Object.values(input.roundSizes).reduce((sum, size) => sum + size, 0);

  it("fails on a season with no events, naming the season", () => {
    for (const json of [{ events: null }, { events: [] }]) {
      const result = normalizeSeasonEvents(json, "2027-2028", input);
      expect(result.ok).toBe(false);
      expect(!result.ok && result.error).toContain("2027-2028");
    }
  });

  it("fails on more events than round_sizes holds, saying what to update", () => {
    const events = eventsOf("eventsseason-4509-2025-2026");
    const tooMany = [...events, ...events.map((e, i) => ({ ...e, idEvent: `x${i}` }))];
    expect(tooMany.length).toBeGreaterThan(total);
    const result = normalizeSeasonEvents({ events: tooMany }, "2025-2026", input);
    expect(result.ok).toBe(false);
    expect(!result.ok && result.error).toBe(
      `${tooMany.length} matches but round_sizes holds ${total}: update round_sizes in config/competitions.yaml`,
    );
  });

  it("fails on a free-tier-sized season when round_sizes says there is more", () => {
    const events = eventsOf("eventsseason-4510-2026-2027");
    expect(events).toHaveLength(FREE_TIER_EVENT_CAP);
    const longCup: SeasonInput = {
      ...input,
      roundSizes: { "first-round": FREE_TIER_EVENT_CAP, "second-round": 16 },
    };
    const result = normalizeSeasonEvents({ events }, "2026-2027", longCup);
    expect(result.ok).toBe(false);
    expect(!result.ok && result.error).toContain("free tier");
  });

  it("accepts a free-tier-sized season when round_sizes holds exactly that", () => {
    const exact: SeasonInput = { ...input, roundSizes: { "first-round": FREE_TIER_EVENT_CAP } };
    const events = eventsOf("eventsseason-4510-2026-2027");
    const result = normalizeSeasonEvents({ events }, "2026-2027", exact);
    expect(result.ok).toBe(true);
    // The recorded Taça de Portugal matches have FT, AET and PEN results: all finished.
    const matches = result.ok ? result.data.competition.matches : [];
    expect(matches.length).toBe(events.length);
    expect(matches.every((m) => m.status === "FINISHED")).toBe(true);
    // A round id ESPN has no name for keeps its id as the name.
    expect(result.ok && result.data.competition.phases[0]?.name).toBe("first-round");
  });

  it("fails on a response that is not the expected shape", () => {
    expect(normalizeSeasonEvents("error code: 1015", "2026", input).ok).toBe(false);
    expect(normalizeSeasonEvents({ events: [{ idEvent: 1 }] }, "2026", input).ok).toBe(false);
  });
});
