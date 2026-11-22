import { describe, expect, it } from "vitest";
import { loadCompetitions, loadTeams } from "../lib/config.js";
import { buildCompetitionData } from "./build.js";
import { mergeWithPrevious } from "./merge.js";
import { parseSnapshot } from "./snapshotSchema.js";
import { createTeamResolver } from "./teamIdentity.js";
import { providerCompetitionFromFixtures } from "./testFixtures.js";

describe("parseSnapshot", () => {
  const competitionsFile = loadCompetitions();
  const teamsFile = loadTeams();
  const now = new Date("2026-11-22T12:00:00Z");
  const config = competitionsFile.competitions.find((c) => c.id === "liga-portugal");
  if (config === undefined) throw new Error("no liga-portugal in config");
  const data = buildCompetitionData(
    config,
    providerCompetitionFromFixtures("liga-portugal", "por1", createTeamResolver(teamsFile.teams)),
    now,
    { week: teamsFile.week_window_days, active: competitionsFile.active_window_days },
  );
  const { snapshot } = mergeWithPrevious(null, [{ ok: true, competitionId: config.id, data }], {
    now,
    provider: "espn",
    favourites: teamsFile.favourites,
    follow: teamsFile.follow,
  });

  it("reads back exactly what the run wrote", () => {
    const text = `${JSON.stringify(snapshot, null, 2)}\n`;
    expect(parseSnapshot(text)).toEqual(snapshot);
  });

  it("is null for text that is not JSON", () => {
    expect(parseSnapshot("{ half a file")).toBeNull();
  });

  it("is null for JSON that is not a snapshot", () => {
    expect(parseSnapshot("{}")).toBeNull();
    expect(parseSnapshot(JSON.stringify({ ...snapshot, matches: "none" }))).toBeNull();
  });
});
