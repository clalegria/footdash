import { describe, expect, it } from "vitest";
import type { Competition, Match, Phase, Snapshot, StandingRow, Team } from "../../src/model.js";
import { type CompetitionConfig, loadCompetitions, loadTeams } from "../lib/config.js";
import { buildCompetitionData } from "./build.js";
import {
  applyColourOverrides,
  applyConfig,
  applyNameFixes,
  applyNamesPt,
  type ConfigOptions,
  markNationalTeams,
  resolveCountries,
} from "./local.js";
import { mergeWithPrevious } from "./merge.js";
import { createTeamResolver } from "./teamIdentity.js";
import { providerCompetitionFromFixtures } from "./testFixtures.js";
import type { TvConfig } from "./tv.js";

const competitionsFile = loadCompetitions();
const teamsFile = loadTeams();
const windows = {
  week: teamsFile.week_window_days,
  active: competitionsFile.active_window_days,
  movementDays: competitionsFile.movement_days,
};
const now = new Date("2026-11-22T12:00:00Z");

function configOf(id: string): CompetitionConfig {
  const config = competitionsFile.competitions.find((c) => c.id === id);
  if (config === undefined) throw new Error(`no ${id} in config`);
  return config;
}

function snapshotOf(): Snapshot {
  const resolver = createTeamResolver(teamsFile.teams);
  const results = [
    { id: "liga-portugal", prefix: "por1" as const },
    { id: "champions-league", prefix: "ucl" as const },
  ].map(({ id, prefix }) => ({
    kind: "ok" as const,
    competitionId: id,
    provider: "espn",
    data: buildCompetitionData(
      configOf(id),
      providerCompetitionFromFixtures(id, prefix, resolver),
      now,
      windows,
    ),
  }));
  return mergeWithPrevious(null, results, {
    now,
    favourites: teamsFile.favourites,
    follow: teamsFile.follow,
  }).snapshot;
}

const noTv: TvConfig = {
  pt: { season: "test", competitions: {}, national_teams: {} },
  abroad: { season: "test", countries: { gb: {}, es: {}, us: {} } },
  overrides: { overrides: {} },
};

function options(extra: Partial<ConfigOptions> = {}): ConfigOptions {
  return {
    competitions: [configOf("liga-portugal"), configOf("champions-league")],
    favourites: teamsFile.favourites,
    follow: teamsFile.follow,
    nationalFavourites: [],
    nationalFollow: [],
    nationalFlags: {},
    tv: noTv,
    countries: {},
    colours: {},
    nameFixes: {},
    namesPt: {},
    highlights: null,
    reportMissing: true,
    ...extra,
  };
}

describe("applyConfig", () => {
  it("changes nothing when config matches the snapshot", () => {
    const before = snapshotOf();
    const { snapshot, dropped, notInSnapshot } = applyConfig(before, options());
    // Countries are the one thing config adds to teams; everything else is untouched.
    expect({ ...snapshot, teams: [] }).toEqual({ ...before, teams: [] });
    expect(snapshot.teams.map((t) => t.id)).toEqual(before.teams.map((t) => t.id));
    expect(dropped).toEqual([]);
    expect(notInSnapshot).toEqual([]);
  });

  it("sets hostId from the league's cups, in the host's view, and keeps the cup's rounds", () => {
    const host: CompetitionConfig = { ...configOf("liga-portugal"), cups: ["champions-league"] };
    const before = snapshotOf();
    const cupBefore = before.competitions.find((c) => c.id === "champions-league");
    if (cupBefore === undefined) throw new Error("no champions-league in the test snapshot");
    cupBefore.rounds = [{ id: "final", name: "Final" }];
    const { snapshot } = applyConfig(
      before,
      options({ competitions: [host, configOf("champions-league")] }),
    );
    const cup = snapshot.competitions.find((c) => c.id === "champions-league");
    expect(cup?.hostId).toBe("liga-portugal");
    expect(cup?.defaultView).toBe("main");
    expect(cup?.rounds).toEqual([{ id: "final", name: "Final" }]);
    const league = snapshot.competitions.find((c) => c.id === "liga-portugal");
    expect(league !== undefined && "hostId" in league).toBe(false);
  });

  it("refreshes espn from config, and drops it when the competition has no ESPN slug", () => {
    const before = snapshotOf();
    const league = before.competitions.find((c) => c.id === "liga-portugal");
    if (league !== undefined) league.espn = { slugs: ["old.slug"], assists: false };
    const { snapshot } = applyConfig(before, options());
    const refreshed = snapshot.competitions.find((c) => c.id === "liga-portugal");
    expect(refreshed?.espn).toEqual({
      slugs: [configOf("liga-portugal").providers.espn],
      assists: configOf("liga-portugal").espn_assists,
    });
    const noEspn: CompetitionConfig = {
      ...configOf("liga-portugal"),
      providers: { thesportsdb: 1 },
    };
    const again = applyConfig(
      before,
      options({ competitions: [noEspn, configOf("champions-league")] }),
    );
    const dropped = again.snapshot.competitions.find((c) => c.id === "liga-portugal");
    expect(dropped !== undefined && "espn" in dropped).toBe(false);
  });

  it("carries flag_mark from config as flagMark, and leaves it out when unset", () => {
    const marked: CompetitionConfig = { ...configOf("liga-portugal"), flag_mark: "2" };
    const { snapshot } = applyConfig(
      snapshotOf(),
      options({ competitions: [marked, configOf("champions-league")] }),
    );
    expect(snapshot.competitions[0]?.flagMark).toBe("2");
    const other = snapshot.competitions[1];
    expect(other !== undefined && "flagMark" in other).toBe(false);
  });

  it("carries qualifier from config, and leaves it out when unset", () => {
    const marked: CompetitionConfig = { ...configOf("liga-portugal"), qualifier: true };
    const { snapshot } = applyConfig(
      snapshotOf(),
      options({ competitions: [marked, configOf("champions-league")] }),
    );
    expect(snapshot.competitions[0]?.qualifier).toBe(true);
    const other = snapshot.competitions[1];
    expect(other !== undefined && "qualifier" in other).toBe(false);
  });

  it("carries occasional from config, and leaves it out when unset", () => {
    const marked: CompetitionConfig = { ...configOf("liga-portugal"), occasional: true };
    const { snapshot } = applyConfig(
      snapshotOf(),
      options({ competitions: [marked, configOf("champions-league")] }),
    );
    expect(snapshot.competitions[0]?.occasional).toBe(true);
    const other = snapshot.competitions[1];
    expect(other !== undefined && "occasional" in other).toBe(false);
  });

  it("carries name_pt from config as namePt, and inProgress from the snapshot", () => {
    const named: CompetitionConfig = { ...configOf("liga-portugal"), name_pt: "Liga Portugal PT" };
    const before = snapshotOf();
    const first = before.competitions.find((c) => c.id === "champions-league");
    if (first === undefined) throw new Error("no champions-league in the test snapshot");
    first.inProgress = true;
    const { snapshot } = applyConfig(
      before,
      options({ competitions: [named, { ...configOf("champions-league"), name_pt: undefined }] }),
    );
    expect(snapshot.competitions[0]?.namePt).toBe("Liga Portugal PT");
    const other = snapshot.competitions[1];
    expect(other !== undefined && "namePt" in other).toBe(false);
    expect(other?.inProgress).toBe(true);
  });

  it("keeps results only for competitions whose config tiebreak is head-to-head", () => {
    const results = [
      { competitionId: "liga-portugal", homeId: "a", awayId: "b", homeGoals: 1, awayGoals: 0 },
      { competitionId: "champions-league", homeId: "c", awayId: "d", homeGoals: 2, awayGoals: 2 },
    ];
    const before = { ...snapshotOf(), results };
    const h2h = { ...configOf("liga-portugal"), tiebreak: "head-to-head" as const };
    const plain = { ...configOf("champions-league"), tiebreak: "goal-difference" as const };
    const kept = applyConfig(before, options({ competitions: [h2h, plain] }));
    expect(kept.snapshot.results).toEqual([results[0]]);
    expect(kept.snapshot.competitions[0]?.tiebreak).toBe("head-to-head");
    const dropped = applyConfig(
      before,
      options({ competitions: [{ ...h2h, tiebreak: "wins" }, plain] }),
    );
    expect(dropped.snapshot.results).toEqual([]);
    expect(dropped.snapshot.competitions[0]?.tiebreak).toBe("wins");
  });

  it("takes favourites and follow from config", () => {
    const { snapshot } = applyConfig(
      snapshotOf(),
      options({ favourites: ["fc-porto"], follow: ["sl-benfica"] }),
    );
    expect(snapshot.favourites).toEqual(["fc-porto"]);
    expect(snapshot.follow).toEqual(["sl-benfica"]);
  });

  it("refreshes competition metadata but keeps season and active", () => {
    const before = snapshotOf();
    const changed: CompetitionConfig = {
      ...configOf("liga-portugal"),
      name: "Renamed",
      code: "XX",
      flag: undefined,
      cut_lines: [1, 2],
      view: "secondary",
    };
    const { snapshot } = applyConfig(
      before,
      options({ competitions: [changed, configOf("champions-league")] }),
    );
    const old = before.competitions[0];
    const now0 = snapshot.competitions[0];
    expect(now0).toMatchObject({ name: "Renamed", code: "XX", cutLines: [1, 2] });
    expect(now0).toMatchObject({ defaultView: "secondary", season: old?.season });
    expect(now0).toMatchObject({ active: old?.active });
    expect(now0 !== undefined && "flag" in now0).toBe(false);
    // Data is untouched.
    expect(snapshot.standings).toEqual(before.standings);
  });

  it("re-applies TV to every match", () => {
    const tv: TvConfig = {
      ...noTv,
      pt: {
        season: "test",
        competitions: { "liga-portugal": { channels: ["Sport TV"], exceptions: [] } },
        national_teams: {},
      },
    };
    const { snapshot } = applyConfig(snapshotOf(), options({ tv }));
    const liga = snapshot.matches.filter((m) => m.competitionId === "liga-portugal");
    expect(liga.length).toBeGreaterThan(0);
    for (const match of liga) expect(match.tvPt?.channels).toEqual(["Sport TV"]);
  });

  it("leaves highlights alone without a store, and clears them with an empty one", () => {
    const before = snapshotOf();
    const first = before.matches[0];
    if (first === undefined) throw new Error("fixture has no matches");
    const highlight = {
      url: "https://www.youtube.com/watch?v=aaaaaaaaaaa",
      title: "t",
      channel: "c",
    };
    const withHighlight: Snapshot = {
      ...before,
      matches: [{ ...first, highlight }, ...before.matches.slice(1)],
    };

    const kept = applyConfig(withHighlight, options());
    expect(kept.snapshot.matches[0]?.highlight).toEqual(highlight);
    expect(kept.highlightReport).toBeNull();

    const emptyStore = { videos: [], channels: [], aliases: {}, maxHours: 72, overrides: {} };
    const cleared = applyConfig(withHighlight, options({ highlights: emptyStore }));
    expect(cleared.snapshot.matches[0]?.highlight).toBeUndefined();
    expect(cleared.highlightReport?.matched).toBe(0);
  });

  it("drops a competition no longer in config, with its data and unreferenced teams", () => {
    const before = snapshotOf();
    const { snapshot, dropped } = applyConfig(
      before,
      options({ competitions: [configOf("liga-portugal")] }),
    );
    expect(dropped).toEqual(["champions-league"]);
    expect(snapshot.competitions.map((c) => c.id)).toEqual(["liga-portugal"]);
    for (const list of [snapshot.standings, snapshot.matches, snapshot.leaders, snapshot.sources]) {
      for (const row of list) expect(row.competitionId).toBe("liga-portugal");
    }
    expect(snapshot.teams.length).toBeLessThan(before.teams.length);
    const teamIds = new Set(snapshot.teams.map((t) => t.id));
    for (const row of snapshot.standings) expect(teamIds).toContain(row.teamId);
    for (const match of snapshot.matches) {
      expect(teamIds).toContain(match.home.id);
      expect(teamIds).toContain(match.away.id);
    }
  });

  it("keeps a competition whose tier is now N", () => {
    const moved: CompetitionConfig = { ...configOf("champions-league"), tier: "N" };
    const { dropped, snapshot } = applyConfig(
      snapshotOf(),
      options({ competitions: [configOf("liga-portugal"), moved] }),
    );
    expect(dropped).toEqual([]);
    expect(snapshot.competitions.find((c) => c.id === "champions-league")?.tier).toBe("N");
  });

  it("reports a configured competition the snapshot lacks, only when asked", () => {
    const before = snapshotOf();
    const only: Snapshot = {
      ...before,
      competitions: before.competitions.filter((c) => c.id === "liga-portugal"),
    };
    const reported = applyConfig(only, options()).notInSnapshot;
    expect(reported).toEqual(["champions-league"]);
    expect(applyConfig(only, options({ reportMissing: false })).notInSnapshot).toEqual([]);
  });

  it("keeps generatedUtc and sources as they were", () => {
    const before = snapshotOf();
    const { snapshot } = applyConfig(before, options());
    expect(snapshot.generatedUtc).toBe(before.generatedUtc);
    expect(snapshot.sources).toEqual(before.sources);
  });

  it("gives Champions League teams their domestic league's flag, and lists the rest", () => {
    const before = snapshotOf();
    const liga = configOf("liga-portugal");
    const inLiga = new Set(
      before.standings.filter((r) => r.competitionId === liga.id).map((r) => r.teamId),
    );
    const { snapshot, teamsWithoutCountry } = applyConfig(before, options());
    for (const team of snapshot.teams) {
      if (inLiga.has(team.id)) expect(team.country, team.id).toBe(liga.flag);
    }
    const inUcl = new Set(
      before.standings.filter((r) => r.competitionId === "champions-league").map((r) => r.teamId),
    );
    const noCountry = snapshot.teams
      .filter((t) => t.country === undefined && inUcl.has(t.id))
      .map((t) => t.id);
    expect([...teamsWithoutCountry].sort()).toEqual(noCountry.sort());
  });
});

// resolveCountries is pure, so these use small hand-built inputs.
function competitionOf(id: string, flag: string | undefined): Competition {
  const base = { ...configOf("liga-portugal"), id };
  return {
    id,
    name: id,
    tier: base.tier,
    type: base.type,
    season: "test",
    active: true,
    code: base.code,
    ...(flag !== undefined ? { flag } : {}),
    cutLines: [],
    defaultView: "main",
  };
}

function teamOf(id: string, country?: string): Team {
  return {
    id,
    name: id,
    shortName: id,
    abbreviation: id,
    links: {},
    ...(country !== undefined ? { country } : {}),
  };
}

function rowOf(competitionId: string, teamId: string): StandingRow {
  return {
    competitionId,
    teamId,
    position: 1,
    played: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    gf: 0,
    ga: 0,
    gd: 0,
    points: 0,
    form: [],
  };
}

describe("resolveCountries", () => {
  const competitions = [
    competitionOf("ucl", "eu"),
    competitionOf("lib", undefined),
    competitionOf("por", "pt"),
    competitionOf("esp", "es"),
  ];

  it("lets a teams.yaml override win over the domestic league", () => {
    const result = resolveCountries([teamOf("a")], competitions, [rowOf("por", "a")], { a: "br" });
    expect(result[0]?.country).toBe("br");
  });

  it("derives the country from the domestic league", () => {
    const result = resolveCountries([teamOf("a")], competitions, [rowOf("por", "a")], {});
    expect(result[0]?.country).toBe("pt");
  });

  it("ignores eu and flagless competitions", () => {
    const result = resolveCountries(
      [teamOf("a")],
      competitions,
      [rowOf("ucl", "a"), rowOf("lib", "a")],
      {},
    );
    expect(result[0]?.country).toBeUndefined();
  });

  it("takes the first competition in order when a team is in two", () => {
    const standings = [rowOf("esp", "a"), rowOf("por", "a")];
    const result = resolveCountries([teamOf("a")], competitions, standings, {});
    expect(result[0]?.country).toBe("pt");
  });

  function cupMatch(competitionId: string, homeId: string, awayId: string): Match {
    return {
      id: `${competitionId}-${homeId}`,
      competitionId,
      kickoffUtc: "2026-11-01T15:00:00Z",
      status: "FINISHED",
      home: { id: homeId, name: homeId },
      away: { id: awayId, name: awayId },
      importance: 0,
      source: "espn",
    };
  }

  it("falls back to a domestic cup the club plays in", () => {
    const cups = [...competitions, competitionOf("fa", "gb-eng")];
    const result = resolveCountries([teamOf("minnow")], cups, [], {}, [
      cupMatch("fa", "minnow", "b"),
    ]);
    expect(result[0]?.country).toBe("gb-eng");
  });

  it("prefers a league table over a cup", () => {
    const cups = [competitionOf("fa", "gb-eng"), ...competitions];
    const result = resolveCountries([teamOf("a")], cups, [rowOf("por", "a")], {}, [
      cupMatch("fa", "a", "b"),
    ]);
    expect(result[0]?.country).toBe("pt");
  });

  it("never gives a club the country of a world club cup", () => {
    const clubWorldCup = { ...competitionOf("cwc", "world"), tier: "C" as const };
    const result = resolveCountries([teamOf("a")], [clubWorldCup], [rowOf("cwc", "a")], {}, [
      cupMatch("cwc", "a", "b"),
    ]);
    expect(result[0]?.country).toBeUndefined();
  });

  it("never takes a country from a national competition's match", () => {
    const worldCup = { ...competitionOf("wc", "world"), tier: "N" as const };
    const result = resolveCountries([teamOf("a")], [worldCup], [], {}, [cupMatch("wc", "a", "b")]);
    expect(result[0]?.country).toBeUndefined();
  });

  it("drops a stale country when nothing resolves one", () => {
    const result = resolveCountries([teamOf("a", "xx")], competitions, [], {});
    expect(result[0] !== undefined && "country" in result[0]).toBe(false);
  });

  it("lists a UEFA-table team with no country in teamsWithoutCountry", () => {
    const snapshot: Snapshot = {
      ...snapshotOf(),
      competitions: [competitionOf("liga-portugal", "pt"), competitionOf("champions-league", "eu")],
      teams: [teamOf("known"), teamOf("mystery"), teamOf("overridden")],
      standings: [
        rowOf("liga-portugal", "known"),
        rowOf("champions-league", "known"),
        rowOf("champions-league", "mystery"),
        rowOf("champions-league", "overridden"),
      ],
      matches: [],
      leaders: [],
      sources: [],
    };
    const result = applyConfig(snapshot, options({ countries: { overridden: "ua" } }));
    expect(result.teamsWithoutCountry).toEqual(["mystery"]);
    const byId = new Map(result.snapshot.teams.map((t) => [t.id, t.country]));
    expect(byId.get("known")).toBe("pt");
    expect(byId.get("overridden")).toBe("ua");
  });

  it("lists a team only in a UEFA qualifying phase with no country in teamsWithoutCountry", () => {
    const qualifier: Match = {
      id: "espn-1",
      competitionId: "champions-league",
      round: "Qualifying First Round",
      kickoffUtc: "2026-07-07T16:00:00Z",
      status: "FINISHED",
      home: { id: "minnow", name: "Minnow" },
      away: { id: "known", name: "Known" },
      importance: 0,
      source: "espn",
    };
    const phase: Phase = {
      competitionId: "champions-league",
      order: 1,
      name: "Qualifying First Round",
      kind: "ties",
      round: "qualifying-first-round",
      matches: [qualifier],
    };
    const snapshot: Snapshot = {
      ...snapshotOf(),
      competitions: [competitionOf("liga-portugal", "pt"), competitionOf("champions-league", "eu")],
      teams: [teamOf("known"), teamOf("minnow")],
      standings: [rowOf("liga-portugal", "known")],
      phases: [phase],
      matches: [],
      leaders: [],
      sources: [],
    };
    const result = applyConfig(snapshot, options());
    expect(result.teamsWithoutCountry).toEqual(["minnow"]);
  });
});

describe("applyNameFixes", () => {
  it("fixes the short name, the full name or both, and leaves the others alone", () => {
    const teams = [teamOf("a"), teamOf("b"), teamOf("c"), teamOf("d")];
    const result = applyNameFixes(teams, {
      a: { short: "A short" },
      b: { name: "B full" },
      c: { short: "C short", name: "C full" },
      unknown: { short: "Nobody" },
    });
    expect(result.map((t) => [t.name, t.shortName])).toEqual([
      ["a", "A short"],
      ["B full", "b"],
      ["C full", "C short"],
      ["d", "d"],
    ]);
    expect(result).toHaveLength(teams.length);
  });
});

describe("applyNamesPt", () => {
  it("sets the Portuguese name, and drops a stale one no longer in config", () => {
    const teams = [teamOf("a"), { ...teamOf("b"), namePt: "Old" }, teamOf("c")];
    const result = applyNamesPt(teams, { a: "Á", unknown: "Ninguém" });
    expect(result[0]?.namePt).toBe("Á");
    expect(result[1]).not.toHaveProperty("namePt");
    expect(result[2]).not.toHaveProperty("namePt");
  });
});

describe("applyConfig names", () => {
  it("puts a fixed full name on the teams' refs in matches and phase matches", () => {
    const side = (id: string) => ({ id, name: id });
    const match: Match = {
      id: "m1",
      competitionId: "liga-portugal",
      kickoffUtc: "2026-11-01T15:00:00Z",
      status: "FINISHED",
      home: side("a"),
      away: side("b"),
      importance: 0,
      source: "espn",
    };
    const phase: Phase = {
      competitionId: "champions-league",
      order: 1,
      name: "Qualifying First Round",
      kind: "ties",
      round: "qualifying-first-round",
      matches: [{ ...match, id: "m2", competitionId: "champions-league" }],
    };
    const snapshot: Snapshot = {
      ...snapshotOf(),
      teams: [teamOf("a"), teamOf("b")],
      matches: [match],
      phases: [phase],
    };
    const result = applyConfig(
      snapshot,
      options({ nameFixes: { a: { short: "A short", name: "A full" } }, namesPt: { b: "Bê" } }),
    );
    expect(result.snapshot.matches[0]?.home.name).toBe("A full");
    expect(result.snapshot.matches[0]?.away.name).toBe("b");
    expect(result.snapshot.phases[0]?.matches[0]?.home.name).toBe("A full");
    expect(result.snapshot.teams.find((t) => t.id === "b")?.namePt).toBe("Bê");
  });
});

describe("applyColourOverrides", () => {
  it("sets or replaces the colour of a listed team and leaves the others alone", () => {
    const teams = [
      { ...teamOf("a"), colour: "#111111" },
      teamOf("b"),
      { ...teamOf("c"), colour: "#333333" },
    ];
    const result = applyColourOverrides(teams, { a: "#aaaaaa", b: "#bbbbbb" });
    expect(result.map((t) => t.colour)).toEqual(["#aaaaaa", "#bbbbbb", "#333333"]);
  });
});

function nationalTeam(id: string, abbreviation: string, extra: Partial<Team> = {}): Team {
  return { id, name: id, shortName: id, abbreviation, links: {}, ...extra };
}

describe("markNationalTeams", () => {
  it("marks the listed teams national with the flag of their abbreviation", () => {
    const teams = [nationalTeam("portugal", "POR"), nationalTeam("fc-porto", "FCP")];
    const result = markNationalTeams(teams, new Set(["portugal"]), { POR: "pt" });
    expect(result.teams[0]).toMatchObject({ national: true, country: "pt" });
    expect(result.teams[1]).not.toHaveProperty("national");
    expect(result.missing).toEqual([]);
  });

  it("reports an abbreviation missing from the map, and leaves country unset", () => {
    const teams = [nationalTeam("kosovo", "KOS", { country: "stale" })];
    const result = markNationalTeams(teams, new Set(["kosovo"]), { POR: "pt" });
    expect(result.teams[0]).toEqual(nationalTeam("kosovo", "KOS", { national: true }));
    expect(result.missing).toEqual(["kosovo (KOS)"]);
  });

  it("drops a stale national mark from a team no longer in a Tier N competition", () => {
    const teams = [nationalTeam("fc-porto", "FCP", { national: true })];
    expect(markNationalTeams(teams, new Set(), {}).teams[0]).not.toHaveProperty("national");
  });
});

describe("applyConfig, national teams", () => {
  const nations: CompetitionConfig = {
    ...configOf("liga-portugal"),
    id: "nations-league",
    tier: "N",
    type: "tournament",
    flag: "eu",
  };

  function nationalSnapshot(): Snapshot {
    const before = snapshotOf();
    const home = nationalTeam("portugal", "POR");
    const away = nationalTeam("kosovo", "KOS");
    const template = before.matches[0];
    const competition = before.competitions[0];
    if (template === undefined || competition === undefined) {
      throw new Error("no match or competition in the test snapshot");
    }
    const match: Match = {
      ...template,
      id: "espn-national-1",
      competitionId: "nations-league",
      home: { id: home.id, name: home.name },
      away: { id: away.id, name: away.name },
    };
    return {
      ...before,
      competitions: [
        ...before.competitions,
        { ...competition, id: "nations-league", tier: "N", active: false },
      ],
      teams: [...before.teams, home, away],
      matches: [...before.matches, match],
    };
  }

  function nationalOptions(extra: Partial<ConfigOptions> = {}): ConfigOptions {
    return options({
      competitions: [configOf("liga-portugal"), configOf("champions-league"), nations],
      nationalFlags: { POR: "pt" },
      ...extra,
    });
  }

  it("marks the teams of a Tier N match, with flags from the map, and lists the missing", () => {
    const result = applyConfig(nationalSnapshot(), nationalOptions());
    const portugal = result.snapshot.teams.find((t) => t.id === "portugal");
    expect(portugal).toMatchObject({ national: true, country: "pt" });
    const kosovo = result.snapshot.teams.find((t) => t.id === "kosovo");
    expect(kosovo?.national).toBe(true);
    expect(kosovo).not.toHaveProperty("country");
    expect(result.nationalWithoutFlag).toEqual(["kosovo (KOS)"]);
    expect(result.teamsWithoutCountry).not.toContain("kosovo");
    expect(result.snapshot.teams.find((t) => t.id === "fc-porto")).not.toHaveProperty("national");
  });

  it("adds national favourites and follow after the clubs, without duplicates", () => {
    const { snapshot } = applyConfig(
      nationalSnapshot(),
      nationalOptions({
        favourites: ["fc-porto"],
        follow: ["sl-benfica"],
        nationalFavourites: ["portugal", "fc-porto"],
        nationalFollow: ["spain"],
      }),
    );
    expect(snapshot.favourites).toEqual(["fc-porto", "portugal"]);
    expect(snapshot.follow).toEqual(["sl-benfica", "spain"]);
  });

  it("keeps a Tier N competition instead of dropping it", () => {
    const { dropped, snapshot } = applyConfig(nationalSnapshot(), nationalOptions());
    expect(dropped).toEqual([]);
    expect(snapshot.competitions.map((c) => c.id)).toContain("nations-league");
  });
});
