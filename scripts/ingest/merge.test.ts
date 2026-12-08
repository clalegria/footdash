import { describe, expect, it } from "vitest";
import { loadCompetitions, loadTeams } from "../lib/config.js";
import { buildCompetitionData } from "./build.js";
import { type MergeOptions, mergeWithPrevious } from "./merge.js";
import { createTeamResolver } from "./teamIdentity.js";
import { libertadoresFromFixtures, providerCompetitionFromFixtures } from "./testFixtures.js";
import type { CompetitionData, CompetitionResult } from "./types.js";

const competitionsFile = loadCompetitions();
const teamsFile = loadTeams();
const windows = {
  week: teamsFile.week_window_days,
  active: competitionsFile.active_window_days,
  movementDays: competitionsFile.movement_days,
};

const T1 = new Date("2026-11-21T12:00:00Z"); // an earlier run
const T2 = new Date("2026-11-22T12:00:00Z"); // this run
const T3 = new Date("2026-11-23T12:00:00Z"); // a later run

/** How the snapshot writes a time: seconds, no milliseconds. */
function utc(date: Date): string {
  return date.toISOString().replace(".000Z", "Z");
}

function options(now: Date): MergeOptions {
  return { now, favourites: teamsFile.favourites, follow: teamsFile.follow };
}

function dataFor(id: "liga-portugal" | "champions-league", now: Date): CompetitionData {
  const config = competitionsFile.competitions.find((c) => c.id === id);
  if (config === undefined) throw new Error(`no ${id} in config`);
  const provider = providerCompetitionFromFixtures(
    id,
    id === "liga-portugal" ? "por1" : "ucl",
    createTeamResolver(teamsFile.teams),
  );
  return buildCompetitionData(config, provider, now, windows);
}

function ok(data: CompetitionData, provider = "espn"): CompetitionResult {
  return { kind: "ok", competitionId: data.competition.id, provider, data };
}

function kept(competitionId: string): CompetitionResult {
  return { kind: "kept", competitionId };
}

function failed(competitionId: string, provider = "espn"): CompetitionResult {
  return { kind: "failed", competitionId, provider, error: "HTTP 500: boom" };
}

describe("mergeWithPrevious", () => {
  it("writes fresh data with fresh source entries, in the order given", () => {
    const { snapshot, outcomes } = mergeWithPrevious(
      null,
      [ok(dataFor("liga-portugal", T2)), ok(dataFor("champions-league", T2))],
      options(T2),
    );
    expect(snapshot.generatedUtc).toBe(utc(T2));
    expect(snapshot.competitions.map((c) => c.id)).toEqual(["liga-portugal", "champions-league"]);
    expect(snapshot.sources).toEqual([
      {
        competitionId: "liga-portugal",
        provider: "espn",
        lastSuccessUtc: utc(T2),
        stale: false,
      },
      {
        competitionId: "champions-league",
        provider: "espn",
        lastSuccessUtc: utc(T2),
        stale: false,
      },
    ]);
    expect(outcomes.map((o) => o.kind)).toEqual(["ok", "ok"]);
    expect(snapshot.favourites).toEqual(teamsFile.favourites);
    expect(snapshot.follow).toEqual(teamsFile.follow);
    // Every team is listed once.
    const ids = snapshot.teams.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("writes the run time without milliseconds", () => {
    const withMillis = new Date("2026-11-22T12:00:00.547Z");
    const { snapshot } = mergeWithPrevious(
      null,
      [ok(dataFor("liga-portugal", T2))],
      options(withMillis),
    );
    expect(snapshot.generatedUtc).toBe("2026-11-22T12:00:00Z");
    expect(snapshot.sources[0]?.lastSuccessUtc).toBe("2026-11-22T12:00:00Z");
  });

  it("keeps a failed competition's previous data, stale, with its old success time", () => {
    const first = mergeWithPrevious(
      null,
      [ok(dataFor("liga-portugal", T1)), ok(dataFor("champions-league", T1))],
      options(T1),
    ).snapshot;

    const { snapshot, outcomes } = mergeWithPrevious(
      first,
      [failed("liga-portugal"), ok(dataFor("champions-league", T2))],
      options(T2),
    );

    // Same data as before for the failed one...
    expect(snapshot.competitions.find((c) => c.id === "liga-portugal")).toEqual(
      first.competitions.find((c) => c.id === "liga-portugal"),
    );
    const standingsOf = (s: typeof snapshot, id: string) =>
      s.standings.filter((row) => row.competitionId === id);
    const matchesOf = (s: typeof snapshot, id: string) =>
      s.matches.filter((m) => m.competitionId === id);
    expect(standingsOf(snapshot, "liga-portugal")).toEqual(standingsOf(first, "liga-portugal"));
    expect(matchesOf(snapshot, "liga-portugal")).toEqual(matchesOf(first, "liga-portugal"));
    expect(snapshot.leaders.find((l) => l.competitionId === "liga-portugal")).toEqual(
      first.leaders.find((l) => l.competitionId === "liga-portugal"),
    );
    // ...flagged stale with the old time; the other one is fresh.
    expect(snapshot.sources).toEqual([
      {
        competitionId: "liga-portugal",
        provider: "espn",
        lastSuccessUtc: utc(T1),
        stale: true,
      },
      {
        competitionId: "champions-league",
        provider: "espn",
        lastSuccessUtc: utc(T2),
        stale: false,
      },
    ]);
    expect(outcomes[0]).toMatchObject({ kind: "stale", lastSuccessUtc: utc(T1) });
    // Every table row of the stale competition still has its team.
    const teamIds = new Set(snapshot.teams.map((t) => t.id));
    for (const row of standingsOf(snapshot, "liga-portugal")) expect(teamIds).toContain(row.teamId);
  });

  it("keeps the original success time through a second failure", () => {
    const first = mergeWithPrevious(null, [ok(dataFor("liga-portugal", T1))], options(T1)).snapshot;
    const second = mergeWithPrevious(first, [failed("liga-portugal")], options(T2)).snapshot;
    const third = mergeWithPrevious(second, [failed("liga-portugal")], options(T3)).snapshot;
    expect(third.sources[0]).toMatchObject({ lastSuccessUtc: utc(T1), stale: true });
    expect(third.generatedUtc).toBe(utc(T3));
    expect(third.matches).toEqual(first.matches);
  });

  it("replaces a stale competition with fresh data once it succeeds again", () => {
    const first = mergeWithPrevious(null, [ok(dataFor("liga-portugal", T1))], options(T1)).snapshot;
    const stale = mergeWithPrevious(first, [failed("liga-portugal")], options(T2)).snapshot;
    const fresh = mergeWithPrevious(
      stale,
      [ok(dataFor("liga-portugal", T3))],
      options(T3),
    ).snapshot;
    expect(fresh.sources[0]).toMatchObject({ lastSuccessUtc: utc(T3), stale: false });
  });

  it("writes each competition's own provider in its source entry", () => {
    const { snapshot } = mergeWithPrevious(
      null,
      [ok(dataFor("liga-portugal", T2), "thesportsdb"), ok(dataFor("champions-league", T2))],
      options(T2),
    );
    expect(snapshot.sources.map((s) => s.provider)).toEqual(["thesportsdb", "espn"]);
  });

  it("a stale competition keeps the old source's provider, else the failed provider", () => {
    const first = mergeWithPrevious(
      null,
      [ok(dataFor("liga-portugal", T1), "thesportsdb")],
      options(T1),
    ).snapshot;
    const stale = mergeWithPrevious(first, [failed("liga-portugal", "espn")], options(T2));
    expect(stale.snapshot.sources[0]).toMatchObject({ provider: "thesportsdb", stale: true });

    // No previous source entry: the provider that failed is named.
    const noSource = { ...first, sources: [] };
    const again = mergeWithPrevious(noSource, [failed("liga-portugal", "espn")], options(T2));
    expect(again.snapshot.sources[0]).toMatchObject({ provider: "espn", stale: true });
  });

  it("leaves a failed competition out when there is no previous data", () => {
    const { snapshot, outcomes } = mergeWithPrevious(
      null,
      [failed("liga-portugal"), ok(dataFor("champions-league", T2))],
      options(T2),
    );
    expect(snapshot.competitions.map((c) => c.id)).toEqual(["champions-league"]);
    expect(snapshot.sources.map((s) => s.competitionId)).toEqual(["champions-league"]);
    expect(outcomes[0]).toMatchObject({ kind: "missing" });
  });

  it("ends up empty when every competition fails with no previous data", () => {
    const { snapshot } = mergeWithPrevious(null, [failed("liga-portugal")], options(T2));
    expect(snapshot.competitions).toEqual([]);
  });

  it("keeps a stale or kept competition's previous results", () => {
    const withResults = {
      ...dataFor("liga-portugal", T1),
      results: [
        { competitionId: "liga-portugal", homeId: "a", awayId: "b", homeGoals: 2, awayGoals: 1 },
      ],
    };
    const first = mergeWithPrevious(null, [ok(withResults)], options(T1)).snapshot;
    expect(first.results).toEqual(withResults.results);
    for (const result of [failed("liga-portugal"), kept("liga-portugal")]) {
      const { snapshot } = mergeWithPrevious(first, [result], options(T2));
      expect(snapshot.results).toEqual(withResults.results);
    }
  });

  it("does not carry over a competition the previous snapshot never had", () => {
    const first = mergeWithPrevious(null, [ok(dataFor("liga-portugal", T1))], options(T1)).snapshot;
    const { snapshot } = mergeWithPrevious(first, [failed("champions-league")], options(T2));
    expect(snapshot.competitions).toEqual([]);
  });

  it("carries a kept competition over exactly as it was, not stale", () => {
    const first = mergeWithPrevious(
      null,
      [ok(dataFor("liga-portugal", T1)), ok(dataFor("champions-league", T1))],
      options(T1),
    ).snapshot;

    const { snapshot, outcomes } = mergeWithPrevious(
      first,
      [kept("liga-portugal"), ok(dataFor("champions-league", T2))],
      options(T2),
    );

    const of = <T extends { competitionId: string }>(rows: T[], id: string) =>
      rows.filter((row) => row.competitionId === id);
    expect(snapshot.competitions[0]).toEqual(first.competitions[0]);
    expect(of(snapshot.standings, "liga-portugal")).toEqual(of(first.standings, "liga-portugal"));
    expect(of(snapshot.matches, "liga-portugal")).toEqual(of(first.matches, "liga-portugal"));
    expect(of(snapshot.leaders, "liga-portugal")).toEqual(of(first.leaders, "liga-portugal"));
    // Source entry unchanged (old time, not stale); the fetched one is fresh.
    expect(snapshot.sources[0]).toEqual(first.sources[0]);
    expect(snapshot.sources[0]).toMatchObject({ lastSuccessUtc: utc(T1), stale: false });
    expect(snapshot.sources[1]).toMatchObject({ lastSuccessUtc: utc(T2), stale: false });
    expect(outcomes.map((o) => o.kind)).toEqual(["kept", "ok"]);
    const teamIds = new Set(snapshot.teams.map((t) => t.id));
    for (const row of of(snapshot.standings, "liga-portugal"))
      expect(teamIds).toContain(row.teamId);
  });

  it("keeps a stale competition's stale source when it is kept", () => {
    const first = mergeWithPrevious(null, [ok(dataFor("liga-portugal", T1))], options(T1)).snapshot;
    const stale = mergeWithPrevious(first, [failed("liga-portugal")], options(T2)).snapshot;
    const { snapshot } = mergeWithPrevious(stale, [kept("liga-portugal")], options(T3));
    expect(snapshot.sources).toEqual(stale.sources);
  });

  it("reports a kept competition the previous snapshot never had as missing", () => {
    const { snapshot, outcomes } = mergeWithPrevious(null, [kept("liga-portugal")], options(T2));
    expect(snapshot.competitions).toEqual([]);
    expect(outcomes[0]).toMatchObject({ kind: "missing" });
  });
});

describe("mergeWithPrevious phases", () => {
  const T = new Date("2026-11-26T12:00:00Z");

  function libertadoresData(): CompetitionData {
    const config = competitionsFile.competitions.find((c) => c.id === "libertadores");
    if (config === undefined) throw new Error("no libertadores in config");
    const provider = libertadoresFromFixtures(createTeamResolver(teamsFile.teams), "none");
    return buildCompetitionData(config, provider, T, windows);
  }

  it("puts a fresh competition's phases in the snapshot", () => {
    const data = libertadoresData();
    const { snapshot } = mergeWithPrevious(null, [ok(data)], options(T));
    expect(data.phases.length).toBeGreaterThan(0);
    expect(snapshot.phases).toEqual(data.phases);
  });

  it("carries the phases over, and their teams, when the competition failed or was kept", () => {
    const first = mergeWithPrevious(null, [ok(libertadoresData())], options(T)).snapshot;
    const failedRun = mergeWithPrevious(first, [failed("libertadores")], options(T3)).snapshot;
    expect(failedRun.phases).toEqual(first.phases);
    const keptRun = mergeWithPrevious(
      first,
      [{ kind: "kept", competitionId: "libertadores" }],
      options(T3),
    ).snapshot;
    expect(keptRun.phases).toEqual(first.phases);
    const teamIds = new Set(failedRun.teams.map((t) => t.id));
    for (const phase of failedRun.phases) {
      for (const match of phase.matches) expect(teamIds).toContain(match.home.id);
    }
  });
});
