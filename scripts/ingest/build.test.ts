import { describe, expect, it } from "vitest";
import { loadCompetitions, loadTeams } from "../lib/config.js";
import { buildCompetitionData, defaultViewOf, type Windows } from "./build.js";
import { createTeamResolver } from "./teamIdentity.js";
import { providerCompetitionFromFixtures } from "./testFixtures.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = new Date("2026-11-22T12:00:00Z");

const competitionsFile = loadCompetitions();
const teamsFile = loadTeams();
const windows: Windows = {
  week: teamsFile.week_window_days,
  active: competitionsFile.active_window_days,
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
      defaultView: "main",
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
