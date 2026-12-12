import { describe, expect, it } from "vitest";
import type { Goal } from "../../src/model.js";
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
      now,
      favourites: teamsFile.favourites,
      follow: teamsFile.follow,
    },
  );

  it("reads back exactly what the run wrote", () => {
    const text = `${JSON.stringify(snapshot, null, 2)}\n`;
    expect(parseSnapshot(text)).toEqual(snapshot);
  });

  it("accepts a team colour, and rejects a malformed one", () => {
    const team = snapshot.teams[0];
    if (team === undefined) throw new Error("no team");
    const read = (colour: string) =>
      parseSnapshot(JSON.stringify({ ...snapshot, teams: [{ ...team, colour }] }));
    expect(read("#008127")?.teams[0]?.colour).toBe("#008127");
    expect(read("008127")).toBeNull();
  });

  it("reads a phase's legacy stage as its round, and a new round as it is", () => {
    const phase = { competitionId: "x", order: 1, name: "Final", kind: "ties", matches: [] };
    const read = (phases: unknown[]) => parseSnapshot(JSON.stringify({ ...snapshot, phases }));
    expect(read([{ ...phase, stage: "quarter-final" }])?.phases[0]?.round).toBe("quarter-final");
    expect(read([{ ...phase, round: "4th-round" }])?.phases[0]?.round).toBe("4th-round");
    expect(read([phase])?.phases[0]).toEqual(phase);
    const legacy = read([{ ...phase, stage: "final" }])?.phases[0];
    expect(legacy !== undefined && "stage" in legacy).toBe(false);
  });

  it("reads a competition's noCard back", () => {
    const [first, ...rest] = snapshot.competitions;
    if (first === undefined) throw new Error("no competition");
    const read = parseSnapshot(
      JSON.stringify({ ...snapshot, competitions: [{ ...first, noCard: true }, ...rest] }),
    );
    expect(read?.competitions[0]?.noCard).toBe(true);
  });

  it("reads a competition's rounds and hostId back", () => {
    const [first, ...rest] = snapshot.competitions;
    if (first === undefined) throw new Error("no competition");
    const rounds = [{ id: "final", name: "Final" }];
    const withRounds = { ...snapshot, competitions: [{ ...first, rounds, hostId: "h" }, ...rest] };
    const parsed = parseSnapshot(JSON.stringify(withRounds));
    expect(parsed?.competitions[0]).toMatchObject({ rounds, hostId: "h" });
  });

  it("reads a competition's espn slugs back, and rejects a malformed one", () => {
    const [first, ...rest] = snapshot.competitions;
    if (first === undefined) throw new Error("no competition");
    const espn = { slugs: ["uefa.champions", "uefa.champions_qual"], assists: true };
    const withEspn = { ...snapshot, competitions: [{ ...first, espn }, ...rest] };
    expect(parseSnapshot(JSON.stringify(withEspn))?.competitions[0]).toMatchObject({ espn });
    const bad = { ...snapshot, competitions: [{ ...first, espn: { slugs: "x" } }, ...rest] };
    expect(parseSnapshot(JSON.stringify(bad))).toBeNull();
  });

  it("reads a competition's flagMark back", () => {
    const [first, ...rest] = snapshot.competitions;
    if (first === undefined) throw new Error("no competition");
    const withMark = { ...snapshot, competitions: [{ ...first, flagMark: "2" }, ...rest] };
    const parsed = parseSnapshot(JSON.stringify(withMark));
    expect(parsed?.competitions[0]).toMatchObject({ flagMark: "2" });
  });

  it("reads a competition's qualifier flag back", () => {
    const [first, ...rest] = snapshot.competitions;
    if (first === undefined) throw new Error("no competition");
    const marked = { ...snapshot, competitions: [{ ...first, qualifier: true }, ...rest] };
    const parsed = parseSnapshot(JSON.stringify(marked));
    expect(parsed?.competitions[0]).toMatchObject({ qualifier: true });
  });

  it("reads goals and goal detail back, and a snapshot without them", () => {
    const first = snapshot.matches[0];
    if (first === undefined) throw new Error("no match in the fixture snapshot");
    const goals: Goal[] = [
      {
        minute: "45+1'",
        side: "home",
        scorer: "A",
        scorerId: "espn-1",
        assist: "B",
        assistId: "espn-2",
        ownGoal: false,
        penalty: true,
      },
      { minute: "67'", side: "away", scorer: "C", ownGoal: true, penalty: false },
    ];
    const withGoals = {
      ...snapshot,
      matches: [{ ...first, goals, goalDetail: "full" as const }, ...snapshot.matches.slice(1)],
    };
    const parsed = parseSnapshot(JSON.stringify(withGoals));
    expect(parsed?.matches[0]?.goals).toEqual(goals);
    expect(parsed?.matches[0]?.goalDetail).toBe("full");
    // Snapshots written before goals existed still parse.
    expect(parseSnapshot(JSON.stringify(snapshot))).not.toBeNull();
  });

  it("reads an older snapshot without phases as having none, and phases back", () => {
    const { phases: _none, ...older } = snapshot;
    expect(parseSnapshot(JSON.stringify(older))?.phases).toEqual([]);
    const first = snapshot.matches[0];
    if (first === undefined) throw new Error("no match in the fixture snapshot");
    const tie = { ...first, leg: 2, tieWinnerId: first.home.id };
    const phases = [
      {
        competitionId: first.competitionId,
        order: 1,
        name: "Final",
        kind: "ties" as const,
        matches: [tie],
      },
    ];
    expect(parseSnapshot(JSON.stringify({ ...snapshot, phases }))?.phases).toEqual(phases);
  });

  it("is null when a goal is malformed", () => {
    const first = snapshot.matches[0];
    if (first === undefined) throw new Error("no match in the fixture snapshot");
    const bad = { ...first, goals: [{ minute: "1'", side: "middle", scorer: "A" }] };
    expect(parseSnapshot(JSON.stringify({ ...snapshot, matches: [bad] }))).toBeNull();
  });

  it("is null for text that is not JSON", () => {
    expect(parseSnapshot("{ half a file")).toBeNull();
  });

  it("is null for JSON that is not a snapshot", () => {
    expect(parseSnapshot("{}")).toBeNull();
    expect(parseSnapshot(JSON.stringify({ ...snapshot, matches: "none" }))).toBeNull();
  });
});
