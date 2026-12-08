import { describe, expect, it } from "vitest";
import type { Snapshot } from "../../src/model.js";
import { loadCompetitions, loadTeams } from "../lib/config.js";
import { buildCompetitionData } from "./build.js";
import { mergeWithPrevious } from "./merge.js";
import { stampSnapshot } from "./stamp.js";
import { createTeamResolver } from "./teamIdentity.js";
import { providerCompetitionFromFixtures } from "./testFixtures.js";

describe("stampSnapshot", () => {
  const competitionsFile = loadCompetitions();
  const teamsFile = loadTeams();
  const fetchedAt = new Date("2026-11-22T12:00:00Z");
  const config = competitionsFile.competitions.find((c) => c.id === "liga-portugal");
  if (config === undefined) throw new Error("no liga-portugal in config");
  const data = buildCompetitionData(
    config,
    providerCompetitionFromFixtures("liga-portugal", "por1", createTeamResolver(teamsFile.teams)),
    fetchedAt,
    {
      week: teamsFile.week_window_days,
      active: competitionsFile.active_window_days,
      movementDays: competitionsFile.movement_days,
    },
  );
  const { snapshot } = mergeWithPrevious(
    null,
    [{ kind: "ok", competitionId: config.id, provider: "espn", data }],
    {
      now: fetchedAt,
      favourites: teamsFile.favourites,
      follow: teamsFile.follow,
    },
  );
  const now = new Date("2026-11-22T13:17:45.123Z");

  /** The same data as `snapshot`, as a later run would produce it: new times only. */
  function laterRun(): Snapshot {
    return {
      ...snapshot,
      generatedUtc: "2026-11-22T13:17:00Z",
      sources: snapshot.sources.map((s) => ({ ...s, lastSuccessUtc: "2026-11-22T13:17:00Z" })),
    };
  }

  it("always sets checkedUtc to now, in seconds", () => {
    expect(stampSnapshot(snapshot, null, now).checkedUtc).toBe("2026-11-22T13:17:45Z");
  });

  it("keeps the new generatedUtc when there is no previous snapshot", () => {
    expect(stampSnapshot(snapshot, null, now).generatedUtc).toBe(snapshot.generatedUtc);
  });

  it("keeps the previous generatedUtc when nothing changed", () => {
    const stamped = stampSnapshot(laterRun(), snapshot, now);
    expect(stamped.generatedUtc).toBe(snapshot.generatedUtc);
  });

  it("keeps it when only lastSuccessUtc and checkedUtc differ", () => {
    const previous: Snapshot = { ...snapshot, checkedUtc: "2026-11-22T12:30:00Z" };
    const stamped = stampSnapshot(laterRun(), previous, now);
    expect(stamped.generatedUtc).toBe(snapshot.generatedUtc);
  });

  it("takes the new generatedUtc when a match changed", () => {
    const next = laterRun();
    const first = next.matches[0];
    if (first === undefined) throw new Error("no match in the fixture snapshot");
    next.matches = [{ ...first, kickoffUtc: "2030-01-01T00:00:00Z" }, ...next.matches.slice(1)];
    const stamped = stampSnapshot(next, snapshot, now);
    expect(stamped.generatedUtc).toBe(next.generatedUtc);
  });
});
