import { describe, expect, it } from "vitest";
import type { Snapshot } from "../../src/model.js";
import { type CompetitionConfig, loadCompetitions, loadTeams } from "../lib/config.js";
import { buildCompetitionData } from "./build.js";
import { applyConfig, type ConfigOptions } from "./local.js";
import { mergeWithPrevious } from "./merge.js";
import { createTeamResolver } from "./teamIdentity.js";
import { providerCompetitionFromFixtures } from "./testFixtures.js";
import type { TvConfig } from "./tv.js";

const competitionsFile = loadCompetitions();
const teamsFile = loadTeams();
const windows = { week: teamsFile.week_window_days, active: competitionsFile.active_window_days };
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
    data: buildCompetitionData(
      configOf(id),
      providerCompetitionFromFixtures(id, prefix, resolver),
      now,
      windows,
    ),
  }));
  return mergeWithPrevious(null, results, {
    now,
    provider: "espn",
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
    tv: noTv,
    highlights: null,
    reportMissing: true,
    ...extra,
  };
}

describe("applyConfig", () => {
  it("changes nothing when config matches the snapshot", () => {
    const before = snapshotOf();
    const { snapshot, dropped, notInSnapshot } = applyConfig(before, options());
    expect(snapshot).toEqual(before);
    expect(dropped).toEqual([]);
    expect(notInSnapshot).toEqual([]);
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

    const emptyStore = { videos: [], channels: [], aliases: {}, maxHours: 72 };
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

  it("drops a competition whose tier is no longer A or B", () => {
    const demoted: CompetitionConfig = { ...configOf("champions-league"), tier: "C" };
    const { dropped } = applyConfig(
      snapshotOf(),
      options({ competitions: [configOf("liga-portugal"), demoted] }),
    );
    expect(dropped).toEqual(["champions-league"]);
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
});
