import { describe, expect, it } from "vitest";
import type { Match, Phase } from "../../src/model.js";
import { loadCompetitions, loadTeams } from "../lib/config.js";
import {
  buildCompetitionData,
  calendarField,
  cardField,
  carryOverPhases,
  defaultViewOf,
  espnLiveField,
  hostOf,
  inProgressField,
  namePtField,
  needsFullHistory,
  tiebreakField,
  type Windows,
  withFirstKickoffs,
} from "./build.js";
import { createTeamResolver } from "./teamIdentity.js";
import { libertadoresFromFixtures, providerCompetitionFromFixtures } from "./testFixtures.js";
import type { ProviderCompetition } from "./types.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = new Date("2026-11-22T12:00:00Z");

const competitionsFile = loadCompetitions();
const teamsFile = loadTeams();
const windows: Windows = {
  week: teamsFile.week_window_days,
  active: competitionsFile.active_window_days,
  movementDays: competitionsFile.movement_days,
};

function configOf(id: string) {
  const config = competitionsFile.competitions.find((c) => c.id === id);
  if (config === undefined) throw new Error(`no ${id} in config/competitions.yaml`);
  return config;
}

function ligaPortugalProvider() {
  return providerCompetitionFromFixtures(
    "liga-portugal",
    "por1",
    createTeamResolver(teamsFile.teams),
  );
}

describe("buildCompetitionData", () => {
  it("takes name, code, tier and cut lines from config and the season from the provider", () => {
    const config = configOf("liga-portugal");
    const data = buildCompetitionData(config, ligaPortugalProvider(), NOW, windows);
    expect(data.competition).toEqual({
      id: "liga-portugal",
      name: config.name,
      tier: config.tier,
      type: config.type,
      season: "2026-27",
      active: true,
      code: config.code,
      ...(config.flag !== undefined ? { flag: config.flag } : {}),
      cutLines: config.cut_lines,
      ...tiebreakField(config),
      defaultView: "main",
      espn: { slugs: [config.providers.espn], assists: config.espn_assists },
    });
  });

  it("keeps only matches inside the week window", () => {
    const provider = ligaPortugalProvider();
    const data = buildCompetitionData(configOf("liga-portugal"), provider, NOW, windows);
    const from = NOW.getTime() - windows.week.past * DAY_MS;
    const to = NOW.getTime() + windows.week.future * DAY_MS;
    expect(data.matches.length).toBeGreaterThan(0);
    expect(data.matches.length).toBeLessThan(provider.matches.length);
    for (const match of data.matches) {
      const kickoff = Date.parse(match.kickoffUtc);
      expect(kickoff).toBeGreaterThanOrEqual(from);
      expect(kickoff).toBeLessThanOrEqual(to);
    }
  });

  it("fills form from matches, and only for teams that have played", () => {
    const data = buildCompetitionData(
      configOf("liga-portugal"),
      ligaPortugalProvider(),
      NOW,
      windows,
    );
    expect(data.standings.some((row) => row.form.length > 0)).toBe(true);
    for (const row of data.standings) expect(row.form.length).toBeLessThanOrEqual(5);
  });

  it("lists only the teams the snapshot mentions", () => {
    const data = buildCompetitionData(
      configOf("liga-portugal"),
      ligaPortugalProvider(),
      NOW,
      windows,
    );
    const mentioned = new Set<string>();
    for (const row of data.standings) mentioned.add(row.teamId);
    for (const match of data.matches) {
      mentioned.add(match.home.id);
      mentioned.add(match.away.id);
    }
    for (const leader of [...data.leaders.goals, ...data.leaders.assists]) {
      mentioned.add(leader.teamId);
    }
    const ids = data.teams.map((team) => team.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(mentioned, id).toContain(id);
    for (const id of mentioned) expect(ids, id).toContain(id);
  });

  it("is not active, and has no matches, when nothing is near now", () => {
    const summer = new Date(
      NOW.getTime() - (windows.active.past + windows.week.past + 100) * DAY_MS,
    );
    const data = buildCompetitionData(
      configOf("liga-portugal"),
      ligaPortugalProvider(),
      summer,
      windows,
    );
    expect(data.competition.active).toBe(false);
    expect(data.matches).toEqual([]);
  });

  it("carries the configured rounds into roundThresholds, and omits the key without them", () => {
    const provider = providerCompetitionFromFixtures(
      "champions-league",
      "ucl",
      createTeamResolver(teamsFile.teams),
    );
    const withRounds = buildCompetitionData(configOf("champions-league"), provider, NOW, windows);
    expect(withRounds.competition.roundThresholds).toEqual({
      mainFrom: configOf("champions-league").rounds?.main_from,
    });
    const config = { ...configOf("champions-league"), rounds: undefined };
    const without = buildCompetitionData(config, provider, NOW, windows);
    expect("roundThresholds" in without.competition).toBe(false);
  });

  it("builds the Champions League from its own fixtures", () => {
    const provider = providerCompetitionFromFixtures(
      "champions-league",
      "ucl",
      createTeamResolver(teamsFile.teams),
    );
    const data = buildCompetitionData(configOf("champions-league"), provider, NOW, windows);
    expect(data.competition.season).toBe("2026-27");
    expect(data.competition.cutLines).toEqual(configOf("champions-league").cut_lines);
    expect(data.standings.length).toBe(provider.standings.length);
  });
});

describe("results and tiebreak", () => {
  const provider = providerCompetitionFromFixtures(
    "liga-portugal",
    "por1",
    createTeamResolver(teamsFile.teams),
  );
  const headToHead = { ...configOf("liga-portugal"), tiebreak: "head-to-head" as const };

  it("a head-to-head league sets tiebreak and keeps every finished scored match", () => {
    const data = buildCompetitionData(headToHead, provider, NOW, windows);
    expect(data.competition.tiebreak).toBe("head-to-head");
    const finished = provider.matches.filter((m) => m.status === "FINISHED" && m.score);
    expect(finished.length).toBeGreaterThan(0);
    expect(data.results.length).toBe(finished.length);
    const first = finished[0];
    expect(data.results[0]).toEqual({
      competitionId: "liga-portugal",
      homeId: first?.home.id,
      awayId: first?.away.id,
      homeGoals: first?.score?.home,
      awayGoals: first?.score?.away,
    });
  });

  it("a wins league sets tiebreak but keeps no results", () => {
    const data = buildCompetitionData({ ...headToHead, tiebreak: "wins" }, provider, NOW, windows);
    expect(data.competition.tiebreak).toBe("wins");
    expect(data.results).toEqual([]);
  });

  it("goal difference leaves tiebreak absent and keeps no results", () => {
    const config = { ...headToHead, tiebreak: "goal-difference" as const };
    const data = buildCompetitionData(config, provider, NOW, windows);
    expect("tiebreak" in data.competition).toBe(false);
    expect(data.results).toEqual([]);
  });

  it("leaves out matches that sit in a knockout phase", () => {
    const finished = provider.matches.filter((m) => m.status === "FINISHED" && m.score);
    const knockout = finished[0];
    if (knockout === undefined) throw new Error("fixture has no finished match");
    const phase: Phase = {
      competitionId: "liga-portugal",
      name: "Play-off",
      kind: "ties",
      order: 1,
      matches: [knockout],
    };
    const data = buildCompetitionData(headToHead, { ...provider, phases: [phase] }, NOW, windows);
    expect(data.results.length).toBe(finished.length - 1);
  });
});

describe("defaultViewOf", () => {
  const base = configOf("liga-portugal");

  it("an explicit view wins over the tier", () => {
    expect(defaultViewOf({ ...base, tier: "A", view: "secondary" })).toBe("secondary");
    expect(defaultViewOf({ ...base, tier: "B", view: "main" })).toBe("main");
  });

  it("defaults to main for Tier A, secondary for B and C, national for N", () => {
    expect(defaultViewOf({ ...base, tier: "A", view: undefined })).toBe("main");
    expect(defaultViewOf({ ...base, tier: "B", view: undefined })).toBe("secondary");
    expect(defaultViewOf({ ...base, tier: "C", view: undefined })).toBe("secondary");
    expect(defaultViewOf({ ...base, tier: "N", view: undefined })).toBe("national");
  });
});

describe("buildCompetitionData phases", () => {
  const resolver = () => createTeamResolver(teamsFile.teams);
  // Two days before the final: the October semifinals are outside the week window.
  const beforeFinal = new Date("2026-11-26T12:00:00Z");

  function oldPhases() {
    return buildCompetitionData(
      configOf("libertadores"),
      libertadoresFromFixtures(resolver(), "played"),
      beforeFinal,
      windows,
    ).phases;
  }

  it("builds knockout phases from every match fetched, not the week window", () => {
    const provider = libertadoresFromFixtures(resolver(), "none");
    const data = buildCompetitionData(configOf("libertadores"), provider, beforeFinal, windows);
    expect(data.phases.map((p) => p.name)).toEqual(["Semifinals", "Final"]);
    const semifinals = data.phases.find((p) => p.name === "Semifinals");
    expect(semifinals?.matches.length).toBeGreaterThan(0);
    const weekIds = data.matches.map((m) => m.id);
    for (const match of semifinals?.matches ?? []) expect(weekIds).not.toContain(match.id);
  });

  it("drops a knockout phase without matches, and the group when there is no table", () => {
    const provider = libertadoresFromFixtures(resolver(), "none");
    const data = buildCompetitionData(configOf("libertadores"), provider, beforeFinal, windows);
    expect(data.phases.some((p) => p.name === "Group")).toBe(false);
    for (const phase of data.phases) expect(phase.matches.length).toBeGreaterThan(0);
  });

  it("keeps the group as a table phase, with no matches, when the competition has a table", () => {
    expect(oldPhases().find((p) => p.name === "Group")).toMatchObject({
      kind: "table",
      matches: [],
    });
  });

  it("lists the teams of phase matches, though no week match has them", () => {
    const provider = libertadoresFromFixtures(resolver(), "none");
    const data = buildCompetitionData(configOf("libertadores"), provider, beforeFinal, windows);
    const ids = new Set(data.teams.map((t) => t.id));
    for (const phase of data.phases) {
      for (const match of phase.matches) {
        expect(ids).toContain(match.home.id);
        expect(ids).toContain(match.away.id);
      }
    }
  });

  it("keeps the previous phases in a new season with nothing played", () => {
    const old = oldPhases();
    const fresh = libertadoresFromFixtures(resolver(), "unplayed");
    for (const phase of fresh.phases) phase.matches = [];
    const data = buildCompetitionData(configOf("libertadores"), fresh, beforeFinal, windows, {
      phases: old,
    });
    expect(data.phases).toEqual(old);
  });

  it("uses the fetched phases of the same edition with nothing played (its placeholder ties dropped)", () => {
    const old = oldPhases();
    const fresh = libertadoresFromFixtures(resolver(), "unplayed");
    for (const phase of fresh.phases) phase.matches = [];
    const data = buildCompetitionData(configOf("libertadores"), fresh, beforeFinal, windows, {
      phases: old,
      season: fresh.season,
    });
    expect(data.phases).not.toEqual(old);
    expect(data.phases.every((phase) => phase.kind === "table")).toBe(true);
  });

  it("uses the fetched phases once a knockout match exists, even with nothing in the table", () => {
    const old: Phase[] = [
      { competitionId: "libertadores", order: 99, name: "Old", kind: "ties", matches: [] },
    ];
    const fetched = libertadoresFromFixtures(resolver(), "unplayed");
    const data = buildCompetitionData(configOf("libertadores"), fetched, beforeFinal, windows, {
      phases: old,
    });
    expect(data.phases.map((p) => p.name)).not.toContain("Old");
    expect(data.phases.length).toBeGreaterThan(0);
  });

  it("has no phases for a league", () => {
    const data = buildCompetitionData(
      configOf("liga-portugal"),
      ligaPortugalProvider(),
      NOW,
      windows,
    );
    expect(data.phases).toEqual([]);
  });
});

describe("rounds and host of a cup", () => {
  const resolver = () => createTeamResolver(teamsFile.teams);
  const beforeFinal = new Date("2026-11-26T12:00:00Z");

  it("lists every round of the calendar, played or not, while phases keep only played ones", () => {
    const provider = libertadoresFromFixtures(resolver(), "none");
    const data = buildCompetitionData(configOf("libertadores"), provider, beforeFinal, windows);
    expect(data.competition.rounds?.map((r) => r.id)).toEqual([
      "first-stage",
      "second-stage",
      "third-stage",
      "round-of-16",
      "quarter-final",
      "semi-final",
      "final",
    ]);
    expect(data.competition.rounds?.find((r) => r.id === "round-of-16")?.name).toBe("Rd of 16");
    expect(data.phases.length).toBeLessThan(data.competition.rounds?.length ?? 0);
  });

  it("has no rounds for a league", () => {
    const data = buildCompetitionData(
      configOf("liga-portugal"),
      ligaPortugalProvider(),
      NOW,
      windows,
    );
    expect("rounds" in data.competition).toBe(false);
  });

  it("keeps the previous rounds along with the previous phases", () => {
    const fresh = libertadoresFromFixtures(resolver(), "unplayed");
    for (const phase of fresh.phases) phase.matches = [];
    const rounds = [{ id: "final", name: "Final" }];
    const phases: Phase[] = [
      { competitionId: "libertadores", order: 1, name: "Final", kind: "ties", matches: [] },
    ];
    const data = buildCompetitionData(configOf("libertadores"), fresh, beforeFinal, windows, {
      phases,
      rounds,
    });
    expect(data.phases).toEqual(phases);
    expect(data.competition.rounds).toEqual(rounds);
  });

  it("finds a cup's host and takes the host's default view", () => {
    const host = configOf("premier-league");
    const cup = configOf("fa-cup");
    expect(host.cups).toContain("fa-cup");
    expect(hostOf(cup, competitionsFile.competitions)?.id).toBe("premier-league");
    expect(hostOf(host, competitionsFile.competitions)).toBeUndefined();
    expect(defaultViewOf(cup)).toBe("secondary");
    expect(defaultViewOf(cup, host)).toBe(defaultViewOf(host));
  });
});

describe("espnLiveField and Competition.espn", () => {
  it("lists the league slug and then the qualifying one, with the assists flag from config", () => {
    const config = configOf("champions-league");
    const { providers } = config;
    expect(providers.espn).toBeDefined();
    expect(providers.espn_qualifying).toBeDefined();
    const field = espnLiveField(config);
    expect(field.espn?.slugs).toEqual([providers.espn, providers.espn_qualifying]);
    expect(field.espn?.assists).toBe(config.espn_assists);
  });

  it("has only the league slug when there is no qualifying one", () => {
    const config = configOf("liga-portugal");
    expect(espnLiveField(config).espn?.slugs).toEqual([config.providers.espn]);
  });

  it("carries the assists flag off for a league without assists", () => {
    const config = { ...configOf("liga-portugal"), espn_assists: false };
    expect(espnLiveField(config).espn?.assists).toBe(false);
  });

  it("leaves espn out without an ESPN slug", () => {
    const config = { ...configOf("liga-portugal"), providers: { thesportsdb: 1 } };
    expect(espnLiveField(config)).toEqual({});
  });

  it("is on the built competition, and absent without a slug", () => {
    const withEspn = buildCompetitionData(
      configOf("liga-portugal"),
      ligaPortugalProvider(),
      NOW,
      windows,
    );
    expect(withEspn.competition.espn?.slugs).toEqual([configOf("liga-portugal").providers.espn]);
    const config = { ...configOf("liga-portugal"), providers: { thesportsdb: 1 } };
    const without = buildCompetitionData(config, ligaPortugalProvider(), NOW, windows);
    expect("espn" in without.competition).toBe(false);
  });
});

describe("a UEFA card with qualifying rounds", () => {
  it("keeps the qualifying ties and the league phase, in order, and drops empty knockout phases", () => {
    const base = ligaPortugalProvider();
    const matchOf = (id: string, round: string): Match => ({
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
    const qualifying = (order: number, id: string, name: string, matches: Match[]): Phase => ({
      competitionId: "champions-league",
      order,
      name,
      kind: "ties",
      round: id,
      matches,
    });
    const first = matchOf("q1", "Qualifying First Round");
    const phases: Phase[] = [
      qualifying(1, "qualifying-first-round", "Qualifying First Round", [first]),
      qualifying(2, "qualifying-second-round", "Qualifying Second Round", []),
      {
        competitionId: "champions-league",
        order: 3,
        name: "League Phase",
        kind: "table",
        matches: [],
      },
      qualifying(4, "playoff", "Knockout Round Playoffs", []),
      qualifying(5, "round-of-16", "Round of 16", []),
    ];
    const provider = { ...base, matches: [first], phases };
    const data = buildCompetitionData(configOf("champions-league"), provider, NOW, windows);
    expect(data.phases.map((p) => p.name)).toEqual(["Qualifying First Round", "League Phase"]);
    expect(data.competition.rounds?.map((r) => r.id)).toEqual([
      "qualifying-first-round",
      "qualifying-second-round",
      "playoff",
      "round-of-16",
    ]);
  });
});

describe("carryOverPhases", () => {
  const matchOf = (id: string, kickoffUtc: string, extra: Partial<Match> = {}): Match => ({
    id,
    competitionId: "fa-cup",
    kickoffUtc,
    status: "FINISHED",
    home: { id: "a", name: "A" },
    away: { id: "b", name: "B" },
    importance: 0,
    source: "espn",
    ...extra,
  });
  const phaseOf = (order: number, round: string, matches: Match[]): Phase => ({
    competitionId: "fa-cup",
    order,
    name: round,
    kind: "ties",
    round,
    matches,
  });

  it("keeps earlier rounds' matches and adds them to the fetched phases by round id", () => {
    const fetched = [
      phaseOf(1, "first-round", []),
      phaseOf(2, "second-round", [matchOf("n", "2026-11-30T15:00:00Z")]),
    ];
    const previous = [phaseOf(1, "first-round", [matchOf("o", "2026-11-01T15:00:00Z")])];
    const merged = carryOverPhases(fetched, previous, true);
    expect(merged.map((p) => [p.round, p.matches.map((m) => m.id)])).toEqual([
      ["first-round", ["o"]],
      ["second-round", ["n"]],
    ]);
  });

  it("lets a fetched match replace the previous one with the same id", () => {
    const old = matchOf("m", "2026-11-30T15:00:00Z", { status: "SCHEDULED" });
    const fresh = matchOf("m", "2026-11-30T15:00:00Z", { score: { home: 1, away: 0 } });
    const merged = carryOverPhases(
      [phaseOf(2, "second-round", [fresh])],
      [phaseOf(2, "second-round", [old])],
      true,
    );
    expect(merged[0]?.matches).toEqual([fresh]);
  });

  it("keeps a previous phase whose round the fetch does not know", () => {
    const previous = [phaseOf(1, "preliminary-round", [matchOf("o", "2026-08-01T15:00:00Z")])];
    const merged = carryOverPhases([phaseOf(2, "final", [])], previous, true);
    expect(merged.map((p) => p.round)).toEqual(["preliminary-round", "final"]);
  });

  it("carries nothing over into a new edition", () => {
    const fetched = [phaseOf(1, "first-round", [])];
    const previous = [phaseOf(1, "first-round", [matchOf("o", "2025-11-01T15:00:00Z")])];
    expect(carryOverPhases(fetched, previous, false)).toBe(fetched);
  });

  it("applies to a Tier C cup in buildCompetitionData, only for the same season label", () => {
    const config = configOf("fa-cup");
    const provider: ProviderCompetition = {
      season: "2026-27",
      matches: [],
      phases: [
        phaseOf(1, "first-round", []),
        phaseOf(2, "final", [matchOf("n", "2026-11-22T15:00:00Z")]),
      ],
      standings: [],
      leaders: { competitionId: "fa-cup", goals: [], assists: [] },
      teams: [],
    };
    const old = [phaseOf(1, "first-round", [matchOf("o", "2026-11-01T15:00:00Z")])];
    const same = buildCompetitionData(config, provider, NOW, windows, {
      phases: old,
      season: "2026-27",
      teams: [{ id: "a", name: "A", shortName: "A", abbreviation: "AAA", links: {} }],
    });
    expect(same.phases.map((p) => p.matches.map((m) => m.id))).toEqual([["o"], ["n"]]);
    expect(same.teams.map((t) => t.id)).toEqual(["a"]);
    const next = buildCompetitionData(config, provider, NOW, windows, {
      phases: old,
      season: "2025-26",
    });
    expect(next.phases.flatMap((p) => p.matches.map((m) => m.id))).toEqual(["n"]);
  });
});

describe("withFirstKickoffs", () => {
  const matchOf = (id: string, round: string | undefined, kickoffUtc: string): Match => ({
    id,
    competitionId: "asian-cup",
    ...(round === undefined ? {} : { round }),
    kickoffUtc,
    status: "SCHEDULED",
    home: { id: "a", name: "A" },
    away: { id: "b", name: "B" },
    importance: 0,
    source: "espn",
  });
  const phaseOf = (order: number, name: string, kind: Phase["kind"]): Phase => ({
    competitionId: "asian-cup",
    order,
    name,
    kind,
    matches: [],
  });

  it("gives a table phase its earliest match, whatever the order of the matches", () => {
    const matches = [
      matchOf("m2", "Group Stage", "2027-01-12T15:00:00Z"),
      matchOf("m1", "Group Stage", "2027-01-10T15:00:00Z"),
      matchOf("m3", "Group Stage", "2027-01-14T15:00:00Z"),
    ];
    const [phase] = withFirstKickoffs([phaseOf(1, "Group Stage", "table")], matches);
    expect(phase?.firstKickoffUtc).toBe("2027-01-10T15:00:00Z");
  });

  it("ignores matches of other rounds and leaves a knockout phase unchanged", () => {
    const table = phaseOf(1, "Group Stage", "table");
    const ties = phaseOf(2, "Final", "ties");
    const matches = [
      matchOf("m1", "Group Stage", "2027-01-10T15:00:00Z"),
      matchOf("m2", "Final", "2027-02-01T15:00:00Z"),
    ];
    const result = withFirstKickoffs([table, ties], matches);
    expect(result[0]?.firstKickoffUtc).toBe("2027-01-10T15:00:00Z");
    expect(result[1]).toBe(ties);
    expect(result[1]?.firstKickoffUtc).toBeUndefined();
  });

  it("leaves a table phase with no matching match unchanged", () => {
    const table = phaseOf(1, "Group Stage", "table");
    const result = withFirstKickoffs([table], [matchOf("m1", undefined, "2027-01-10T15:00:00Z")]);
    expect(result[0]).toBe(table);
    expect(result[0]?.firstKickoffUtc).toBeUndefined();
  });
});

describe("needsFullHistory", () => {
  const matchOf = (id: string, extra: Partial<Match> = {}): Match => ({
    id,
    competitionId: "premier-league",
    kickoffUtc: "2026-11-01T15:00:00Z",
    status: "FINISHED",
    home: { id: "a", name: "A" },
    away: { id: "b", name: "B" },
    importance: 0,
    source: "espn",
    ...extra,
  });
  const phaseOf = (matches: Match[]): Phase => ({
    competitionId: "premier-league",
    order: 1,
    name: "League",
    kind: "ties",
    round: "league",
    matches,
  });

  it("is true with no previous phases", () => {
    expect(needsFullHistory([], [])).toBe(true);
  });

  it("is true when a finished ESPN match never had its red cards read", () => {
    const read = matchOf("read", { redCards: [] });
    const unread = matchOf("unread");
    expect(needsFullHistory([phaseOf([read])], [read, unread])).toBe(true);
  });

  it("is false when every finished ESPN match has redCards, even empty", () => {
    const read = matchOf("read", { redCards: [] });
    const carded = matchOf("carded", { redCards: [{ minute: "12'", side: "home" }] });
    expect(needsFullHistory([phaseOf([read])], [read, carded])).toBe(false);
  });

  it("ignores unfinished matches and other sources", () => {
    const read = matchOf("read", { redCards: [] });
    const scheduled = matchOf("scheduled", { status: "SCHEDULED" });
    const fallback = matchOf("fallback", { source: "football-data" });
    expect(needsFullHistory([phaseOf([read])], [read, scheduled, fallback])).toBe(false);
  });
});

describe("inProgressField", () => {
  const now = new Date("2026-12-07T12:00:00Z");
  const matchOf = (id: string, kickoffUtc: string, status: Match["status"]): Match => ({
    id,
    competitionId: "nations-league",
    kickoffUtc,
    status,
    home: { id: "a", name: "A" },
    away: { id: "b", name: "B" },
    importance: 0,
    source: "espn",
  });
  const phaseOf = (matches: Match[]): Phase => ({
    competitionId: "nations-league",
    order: 2,
    name: "Quarterfinals",
    kind: "ties",
    round: "quarter-final",
    matches,
  });
  const national = { ...configOf("nations-league"), tier: "N" as const };
  const future = matchOf("f", "2027-03-25T19:45:00Z", "SCHEDULED");
  const past = matchOf("p", "2026-11-19T19:45:00Z", "FINISHED");

  it("is true for a Tier N competition with a scheduled match after now, in a phase or loose", () => {
    expect(inProgressField(national, [], [phaseOf([future])], now)).toEqual({ inProgress: true });
    expect(inProgressField(national, [future], [], now)).toEqual({ inProgress: true });
  });

  it("is absent when nothing is left to play, or the match is already over", () => {
    expect(inProgressField(national, [past], [phaseOf([past])], now)).toEqual({});
    expect(
      inProgressField(national, [matchOf("o", "2026-12-01T19:45:00Z", "SCHEDULED")], [], now),
    ).toEqual({});
  });

  it("is absent for a competition that is not Tier N", () => {
    expect(inProgressField({ ...national, tier: "A" }, [future], [], now)).toEqual({});
  });
});

describe("namePtField", () => {
  it("gives the Portuguese name when config has one, and nothing otherwise", () => {
    const base = configOf("liga-portugal");
    expect(namePtField({ ...base, name_pt: "Liga" })).toEqual({ namePt: "Liga" });
    expect(namePtField({ ...base, name_pt: undefined })).toEqual({});
  });
});

describe("calendarField", () => {
  it("gives calendarSecondary for `calendar: secondary`, and nothing otherwise", () => {
    const base = configOf("olympics");
    expect(calendarField({ ...base, calendar: "secondary" })).toEqual({ calendarSecondary: true });
    expect(calendarField({ ...base, calendar: undefined })).toEqual({});
  });
});

describe("cardField", () => {
  it("gives noCard for `card: false`, and nothing otherwise", () => {
    const base = configOf("friendlies");
    expect(cardField({ ...base, card: false })).toEqual({ noCard: true });
    expect(cardField({ ...base, card: true })).toEqual({});
    expect(cardField({ ...base, card: undefined })).toEqual({});
  });
});
