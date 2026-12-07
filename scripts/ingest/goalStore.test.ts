import { describe, expect, it } from "vitest";
import type { CompetitionLeaders, Goal, Match, Phase } from "../../src/model.js";
import { loadTeams } from "../lib/config.js";
import {
  applyBackfill,
  backfillCandidates,
  countLeaders,
  countPending,
  emptyGoalStore,
  type GoalStore,
  parseGoalStore,
  qualifyingMatchIds,
  type StoredGoal,
  serializeGoalStore,
  updateGoalStore,
} from "./goalStore.js";
import {
  LEADERS_TOP_N,
  normalizeScoreboard,
  normalizeSummaryGoals,
} from "./providers/espn/normalize.js";
import { createTeamResolver } from "./teamIdentity.js";
import { loadEspnFixture } from "./testFixtures.js";

const SEASON = "2026-27";

const board = normalizeScoreboard(
  loadEspnFixture("eng1-scoreboard-202611-goals"),
  "premier-league",
  createTeamResolver(loadTeams().teams),
);
if (!board.ok) throw new Error(board.error);
/** The whole fixture season, as the scoreboard gives it ("scorers" goals). */
const seasonMatches = board.data.matches;
const finished = seasonMatches.filter((m) => m.status === "FINISHED");

function matchOf(id: string): Match {
  const found = seasonMatches.find((m) => m.id === id);
  if (found === undefined) throw new Error(`no ${id} in the fixture`);
  return found;
}

/** Liverpool 4-0 Manchester United with the summary's assists, as a window match after addGoalDetails. */
function liverpoolFull(): Match {
  const match = matchOf("espn-401878755");
  const summary = normalizeSummaryGoals(loadEspnFixture("eng1-summary-401878755"), match);
  if (!summary.ok) throw new Error(summary.error);
  return { ...match, goals: summary.data, goalDetail: "full" };
}

/** Ipswich 1-2 Bournemouth with an own goal; the summary adds nothing but the ids. */
function ipswichFull(): Match {
  const match = matchOf("espn-401878759");
  const summary = normalizeSummaryGoals(loadEspnFixture("eng1-summary-401878759"), match);
  if (!summary.ok) throw new Error(summary.error);
  return { ...match, goals: summary.data, goalDetail: "full" };
}

describe("parseGoalStore and serializeGoalStore", () => {
  it("reads back what it wrote, matches in kickoff order", () => {
    const store = updateGoalStore(null, SEASON, seasonMatches, []);
    const text = serializeGoalStore(store);
    expect(parseGoalStore(text)).toEqual(store);
    const kickoffs = Object.values(parseGoalStore(text)?.matches ?? {}).map((m) => m.kickoffUtc);
    expect(kickoffs).toEqual([...kickoffs].sort());
    // Writing it again gives the same text: small diffs.
    expect(serializeGoalStore(parseGoalStore(text) ?? emptyGoalStore(SEASON))).toBe(text);
  });

  it("is null for text that is not JSON or not a store", () => {
    expect(parseGoalStore("{ nope")).toBeNull();
    expect(parseGoalStore(JSON.stringify({ season: SEASON }))).toBeNull();
    expect(
      parseGoalStore(JSON.stringify({ season: SEASON, matches: { a: { detail: "x" } } })),
    ).toBeNull();
  });
});

describe("updateGoalStore", () => {
  it("stores every finished match from the scoreboard as scorers, and nothing else", () => {
    const store = updateGoalStore(null, SEASON, seasonMatches, []);
    expect(Object.keys(store.matches).sort()).toEqual(finished.map((m) => m.id).sort());
    for (const match of finished) {
      const stored = store.matches[match.id];
      const total = (match.score?.home ?? 0) + (match.score?.away ?? 0);
      expect(stored?.goals).toHaveLength(total);
      // A 0-0 has nothing to look up, so it is complete.
      expect(stored?.detail).toBe(total === 0 ? "full" : "scorers");
    }
    for (const match of seasonMatches.filter((m) => m.status !== "FINISHED")) {
      expect(store.matches[match.id]).toBeUndefined();
    }
  });

  it("counts each goal for its side's canonical team, an own goal for the benefiting side", () => {
    const store = updateGoalStore(null, SEASON, seasonMatches, []);
    const match = matchOf("espn-401878759");
    // Ipswich (home) 1-2 Bournemouth: Leif Davis (Ipswich) scored an own goal for Bournemouth.
    const goals = store.matches[match.id]?.goals ?? [];
    const own = goals.find((g) => g.scorerName === "Leif Davis");
    expect(own?.ownGoal).toBe(true);
    expect(own?.teamId).toBe(match.away.id);
    expect(goals.find((g) => g.scorerName === "Jack Clarke")?.teamId).toBe(match.home.id);
    expect(own?.scorerId).toMatch(/^espn-\d+$/);
  });

  it("upgrades a scorers entry when the window has the match full", () => {
    const first = updateGoalStore(null, SEASON, seasonMatches, []);
    expect(first.matches["espn-401878755"]?.detail).toBe("scorers");
    const store = updateGoalStore(first, SEASON, seasonMatches, [liverpoolFull()]);
    const stored = store.matches["espn-401878755"];
    expect(stored?.detail).toBe("full");
    expect(stored?.goals.some((g) => g.assistName === "Rio Ngumoha")).toBe(true);
    expect(stored?.goals.every((g) => g.teamId === matchOf("espn-401878755").home.id)).toBe(true);
  });

  it("never downgrades or replaces a full entry", () => {
    const full = updateGoalStore(null, SEASON, seasonMatches, [liverpoolFull()]);
    const again = updateGoalStore(full, SEASON, seasonMatches, []);
    expect(again.matches["espn-401878755"]).toEqual(full.matches["espn-401878755"]);
  });

  it("replaces a scorers entry with this run's scoreboard goals, so corrections flow in", () => {
    const first = updateGoalStore(null, SEASON, seasonMatches, []);
    const corrected = seasonMatches.map((match) => {
      if (match.id !== "espn-401878755" || match.goals === undefined) return match;
      const [firstGoal, ...rest] = match.goals;
      if (firstGoal === undefined) return match;
      return { ...match, goals: [{ ...firstGoal, scorer: "Somebody Else" }, ...rest] };
    });
    const store = updateGoalStore(first, SEASON, corrected, []);
    expect(store.matches["espn-401878755"]?.goals[0]?.scorerName).toBe("Somebody Else");
  });

  it("starts over when the season label differs", () => {
    const old = updateGoalStore(null, "2025-26", seasonMatches, []);
    const store = updateGoalStore(old, SEASON, [matchOf("espn-401878759")], []);
    expect(store.season).toBe(SEASON);
    expect(Object.keys(store.matches)).toEqual(["espn-401878759"]);
  });

  it("keeps a match whose goals could not be read as scorers with none, for the backfill", () => {
    const unreadable: Match = { ...matchOf("espn-401878755") };
    delete unreadable.goals;
    delete unreadable.goalDetail;
    const store = updateGoalStore(null, SEASON, [unreadable], []);
    expect(store.matches[unreadable.id]).toMatchObject({ detail: "scorers", goals: [] });
    // A later run with no goals again does not wipe goals the store already had.
    const before = updateGoalStore(null, SEASON, [matchOf("espn-401878755")], []);
    const after = updateGoalStore(before, SEASON, [unreadable], []);
    expect(after.matches[unreadable.id]?.goals).toEqual(before.matches[unreadable.id]?.goals);
  });
});

describe("backfillCandidates and applyBackfill", () => {
  const store = updateGoalStore(null, SEASON, seasonMatches, []);
  const pending = finished
    .filter((m) => store.matches[m.id]?.detail === "scorers")
    .sort((a, b) => a.kickoffUtc.localeCompare(b.kickoffUtc));

  it("lists scorers-only matches, oldest first, up to the limit", () => {
    expect(pending.length).toBeGreaterThan(2);
    const all = backfillCandidates(store, seasonMatches, new Set(), 1000);
    expect(all.map((m) => m.id)).toEqual(pending.map((m) => m.id));
    expect(backfillCandidates(store, seasonMatches, new Set(), 2).map((m) => m.id)).toEqual(
      pending.slice(0, 2).map((m) => m.id),
    );
  });

  it("leaves out this run's window matches, full ones and unfinished ones", () => {
    const skipped = pending[0];
    if (skipped === undefined) throw new Error("no pending match in the fixture");
    const ids = backfillCandidates(store, seasonMatches, new Set([skipped.id]), 1000).map(
      (m) => m.id,
    );
    expect(ids).not.toContain(skipped.id);
    const withFull = updateGoalStore(store, SEASON, seasonMatches, [liverpoolFull()]);
    const fullIds = backfillCandidates(withFull, seasonMatches, new Set(), 1000).map((m) => m.id);
    expect(fullIds).not.toContain("espn-401878755");
    for (const match of seasonMatches.filter((m) => m.status !== "FINISHED")) {
      expect(fullIds).not.toContain(match.id);
    }
  });

  it("stores what was fetched as full, and leaves the rest and full entries alone", () => {
    const liverpool = liverpoolFull();
    const ipswich = ipswichFull();
    const fetched = new Map<string, Goal[]>([[liverpool.id, liverpool.goals ?? []]]);
    const after = applyBackfill(store, [liverpool, ipswich], fetched);
    expect(after.matches[liverpool.id]?.detail).toBe("full");
    expect(after.matches[ipswich.id]?.detail).toBe("scorers");
    expect(countPending(after)).toBe(countPending(store) - 1);
    // A full entry is not touched by a later backfill result.
    const other = new Map<string, Goal[]>([[liverpool.id, []]]);
    expect(applyBackfill(after, [liverpool], other)).toEqual(after);
  });
});

describe("applyBackfill with an unreadable summary", () => {
  it("marks the match full with the goals it had, and counts it as complete", () => {
    const store = updateGoalStore(null, SEASON, seasonMatches, []);
    const match = matchOf("espn-401878759");
    const before = store.matches[match.id];
    expect(before?.detail).toBe("scorers");
    const after = applyBackfill(store, [match], new Map(), [match.id]);
    expect(after.matches[match.id]).toEqual({ ...before, detail: "full" });
    expect(countPending(after)).toBe(countPending(store) - 1);
    // Not listed as unreadable and not fetched: still pending.
    expect(applyBackfill(store, [match], new Map(), []).matches[match.id]?.detail).toBe("scorers");
  });

  it("gives a match whose scoreboard goals were unreadable full with no goals", () => {
    const unreadable: Match = { ...matchOf("espn-401878755") };
    delete unreadable.goals;
    delete unreadable.goalDetail;
    const store = updateGoalStore(null, SEASON, [unreadable], []);
    const after = applyBackfill(store, [unreadable], new Map(), [unreadable.id]);
    expect(after.matches[unreadable.id]).toMatchObject({ detail: "full", goals: [] });
  });

  it("leaves a full entry alone", () => {
    const full = updateGoalStore(null, SEASON, seasonMatches, [liverpoolFull()]);
    const liverpool = matchOf("espn-401878755");
    expect(applyBackfill(full, [liverpool], new Map(), [liverpool.id])).toEqual(full);
  });

  it("lets a league's assists switch to ours once every match is full", () => {
    let store = updateGoalStore(null, SEASON, seasonMatches, [liverpoolFull()]);
    const espnLeaders: CompetitionLeaders = {
      competitionId: "x",
      goals: [],
      assists: [{ playerName: "From ESPN", teamId: "t", value: 1 }],
    };
    const pending = finished.filter((m) => store.matches[m.id]?.detail === "scorers");
    expect(pending.length).toBeGreaterThan(0);
    expect(countLeaders(store, "x", espnLeaders, true).assists).toEqual(espnLeaders.assists);
    store = applyBackfill(
      store,
      pending,
      new Map(),
      pending.map((m) => m.id),
    );
    expect(countPending(store)).toBe(0);
    const assisters = countLeaders(store, "x", espnLeaders, true).assists.map((l) => l.playerName);
    expect(assisters).toContain("Rio Ngumoha");
  });
});

describe("qualifyingMatchIds", () => {
  const libertadores = normalizeScoreboard(
    loadEspnFixture("lib-scoreboard-202611"),
    "libertadores",
    createTeamResolver(loadTeams().teams),
  );
  if (!libertadores.ok) throw new Error(libertadores.error);
  const withMatches = libertadores.data.phases.find(
    (p) => p.kind === "ties" && p.matches.length > 0,
  );
  if (withMatches === undefined) throw new Error("no phase with matches in the fixture");
  const idsOf = (phase: Phase): string[] => phase.matches.map((m) => m.id);

  it("finds none in a competition whose rounds are all main-draw ones", () => {
    expect(qualifyingMatchIds(libertadores.data.phases, []).size).toBe(0);
  });

  it("matches a phase by its round id or its name, in any case", () => {
    const byName: Phase = { ...withMatches, round: "second-round", name: "Qualifying Round" };
    expect([...qualifyingMatchIds([byName], [])]).toEqual(idsOf(withMatches));
    const byPrelim: Phase = { ...withMatches, round: "second-round", name: "Preliminary Round" };
    expect([...qualifyingMatchIds([byPrelim], [])]).toEqual(idsOf(withMatches));
    const byId: Phase = { ...withMatches, round: "first-qualifying-round", name: "First Round" };
    expect([...qualifyingMatchIds([byId], [])]).toEqual(idsOf(withMatches));
  });

  it("matches a merged UEFA qualifying phase by its id and its name", () => {
    const qualifying: Phase = {
      ...withMatches,
      round: "qualifying-second-round",
      name: "Qualifying Second Round",
    };
    expect([...qualifyingMatchIds([qualifying], [])]).toEqual(idsOf(withMatches));
    const playoff: Phase = { ...qualifying, round: "qualifying-playoff-round" };
    expect([...qualifyingMatchIds([playoff], [])]).toEqual(idsOf(withMatches));
  });

  it("matches a round id listed in config, and only then", () => {
    const stage: Phase = { ...withMatches, round: "first-stage", name: "First Stage" };
    expect(qualifyingMatchIds([stage], []).size).toBe(0);
    expect(qualifyingMatchIds([stage], ["second-stage"]).size).toBe(0);
    expect([...qualifyingMatchIds([stage], ["first-stage"])]).toEqual(idsOf(withMatches));
  });

  it("does not count the Knockout Round Playoffs as qualifying", () => {
    const playoff: Phase = { ...withMatches, round: "playoff", name: "Knockout Round Playoffs" };
    expect(qualifyingMatchIds([playoff], []).size).toBe(0);
  });

  it("keeps the other phases' matches out of the set", () => {
    const stage: Phase = { ...withMatches, round: "first-stage", name: "First Stage" };
    const other: Phase = { ...withMatches, order: 99, round: "final", name: "Final", matches: [] };
    const ids = qualifyingMatchIds([stage, other], ["first-stage"]);
    expect(ids.size).toBe(withMatches.matches.length);
  });
});

describe("updateGoalStore with a full entry saved before ids existed", () => {
  const noIds = (goals: StoredGoal[]): StoredGoal[] =>
    goals.map(({ scorerId: _scorer, assistId: _assist, ...rest }) => rest);

  it("replaces it with the window's full goals", () => {
    const full = updateGoalStore(null, SEASON, seasonMatches, [liverpoolFull()]);
    const legacy: GoalStore = structuredClone(full);
    const entry = legacy.matches["espn-401878755"];
    if (entry === undefined) throw new Error("no entry");
    entry.goals = noIds(entry.goals);
    const store = updateGoalStore(legacy, SEASON, seasonMatches, [liverpoolFull()]);
    expect(store.matches["espn-401878755"]).toEqual(full.matches["espn-401878755"]);
  });

  it("falls back to the scoreboard's goals as scorers, for the backfill to read again", () => {
    const full = updateGoalStore(null, SEASON, seasonMatches, [liverpoolFull()]);
    const legacy: GoalStore = structuredClone(full);
    const entry = legacy.matches["espn-401878755"];
    if (entry === undefined) throw new Error("no entry");
    entry.goals = noIds(entry.goals);
    const store = updateGoalStore(legacy, SEASON, seasonMatches, []);
    const after = store.matches["espn-401878755"];
    expect(after?.detail).toBe("scorers");
    for (const goal of after?.goals ?? []) expect(goal.scorerId).toMatch(/^espn-\d+$/);
  });

  it("leaves a full entry with ids alone, and one where only some goals lack an id", () => {
    const full = updateGoalStore(null, SEASON, seasonMatches, [liverpoolFull()]);
    expect(updateGoalStore(full, SEASON, seasonMatches, []).matches["espn-401878755"]).toEqual(
      full.matches["espn-401878755"],
    );
    const partial: GoalStore = structuredClone(full);
    const entry = partial.matches["espn-401878755"];
    const first = entry?.goals[0];
    if (entry === undefined || first === undefined) throw new Error("no goals");
    delete first.scorerId;
    expect(updateGoalStore(partial, SEASON, seasonMatches, []).matches["espn-401878755"]).toEqual(
      entry,
    );
  });
});

describe("updateGoalStore with excluded (qualifying) matches", () => {
  it("never stores an excluded match, and purges one already stored", () => {
    const excluded = new Set(["espn-401878755"]);
    const fresh = updateGoalStore(null, SEASON, seasonMatches, [liverpoolFull()], excluded);
    expect(fresh.matches["espn-401878755"]).toBeUndefined();
    expect(fresh.matches["espn-401878759"]).toBeDefined();

    // A store written before the round was configured as qualifying.
    const before = updateGoalStore(null, SEASON, seasonMatches, [liverpoolFull()]);
    expect(before.matches["espn-401878755"]?.detail).toBe("full");
    const purged = updateGoalStore(before, SEASON, seasonMatches, [liverpoolFull()], excluded);
    expect(purged.matches["espn-401878755"]).toBeUndefined();
    expect(Object.keys(purged.matches).length).toBe(Object.keys(before.matches).length - 1);
    // Its goals no longer count.
    const leaders = countLeaders(purged, "x", espn, true);
    expect(leaders.goals.map((l) => l.playerName)).not.toContain("Dominik Szoboszlai");
  });
});

/** A stored goal; the scorer's name doubles as its id unless given. */
function stored(scorerName: string, teamId: string, extra: Partial<StoredGoal> = {}): StoredGoal {
  return { scorerName, scorerId: `espn-${scorerName}`, teamId, ownGoal: false, ...extra };
}

function storeOf(
  matches: { id: string; kickoffUtc: string; detail?: "scorers" | "full"; goals: StoredGoal[] }[],
): GoalStore {
  const result = emptyGoalStore(SEASON);
  for (const m of matches) {
    result.matches[m.id] = {
      kickoffUtc: m.kickoffUtc,
      detail: m.detail ?? "full",
      goals: m.goals,
    };
  }
  return result;
}

const espn: CompetitionLeaders = {
  competitionId: "x",
  goals: [{ playerName: "From ESPN", teamId: "t", value: 9 }],
  assists: [{ playerName: "Assister From ESPN", teamId: "t", value: 7 }],
};

describe("countLeaders", () => {
  it("keeps ESPN's assists when every summary is in but none has an assist", () => {
    const leaders = countLeaders(
      storeOf([{ id: "m1", kickoffUtc: "2026-11-01T15:00:00Z", goals: [stored("Zed", "a")] }]),
      "x",
      espn,
      true,
    );
    expect(leaders.assists).toEqual(espn.assists);
    expect(leaders.goals.map((l) => l.playerName)).toEqual(["Zed"]);
  });

  it("counts goals and assists, most first, then by name", () => {
    const leaders = countLeaders(
      storeOf([
        {
          id: "m1",
          kickoffUtc: "2026-11-01T15:00:00Z",
          goals: [
            stored("Zed", "a", { assistName: "Bo", assistId: "espn-Bo" }),
            stored("Al", "a", { assistName: "Cy", assistId: "espn-Cy" }),
            stored("Zed", "b", { assistName: "Cy", assistId: "espn-Cy" }),
          ],
        },
      ]),
      "x",
      espn,
      true,
    );
    expect(leaders.competitionId).toBe("x");
    expect(leaders.goals.map((l) => [l.playerName, l.value])).toEqual([
      ["Zed", 2],
      ["Al", 1],
    ]);
    expect(leaders.assists.map((l) => [l.playerName, l.value])).toEqual([
      ["Cy", 2],
      ["Bo", 1],
    ]);
  });

  it("does not merge a goal with no id into a player of the same name that has one", () => {
    const leaders = countLeaders(
      storeOf([
        { id: "m1", kickoffUtc: "2026-11-01T15:00:00Z", goals: [stored("Silva", "a")] },
        {
          id: "m2",
          kickoffUtc: "2026-11-08T15:00:00Z",
          goals: [stored("Silva", "b", { scorerId: undefined })],
        },
      ]),
      "x",
      espn,
      true,
    );
    expect(leaders.goals.map((l) => [l.playerName, l.teamId, l.value]).sort()).toEqual([
      ["Silva", "a", 1],
      ["Silva", "b", 1],
    ]);
  });

  it("never counts an own goal, and gives its non-existent assist to nobody", () => {
    const leaders = countLeaders(
      storeOf([
        {
          id: "m1",
          kickoffUtc: "2026-11-01T15:00:00Z",
          goals: [
            stored("Defender", "a", { ownGoal: true, assistName: "Nobody" }),
            stored("Striker", "a", { assistName: "Winger", assistId: "espn-Winger" }),
          ],
        },
      ]),
      "x",
      espn,
      true,
    );
    expect(leaders.goals.map((l) => l.playerName)).toEqual(["Striker"]);
    expect(leaders.assists.map((l) => l.playerName)).toEqual(["Winger"]);
  });

  it("groups by id, and takes the latest name and team in kickoff order", () => {
    const leaders = countLeaders(
      storeOf([
        // Listed out of order on purpose: the store is read by kickoff.
        {
          id: "late",
          kickoffUtc: "2026-11-20T15:00:00Z",
          goals: [
            { scorerId: "espn-9", scorerName: "J. Silva", teamId: "new-club", ownGoal: false },
          ],
        },
        {
          id: "early",
          kickoffUtc: "2026-10-01T15:00:00Z",
          goals: [
            { scorerId: "espn-9", scorerName: "Jo Silva", teamId: "old-club", ownGoal: false },
          ],
        },
      ]),
      "x",
      espn,
      false,
    );
    expect(leaders.goals).toEqual([{ playerName: "J. Silva", teamId: "new-club", value: 2 }]);
  });

  it("falls back to the name when a goal has no id", () => {
    const leaders = countLeaders(
      storeOf([
        {
          id: "m1",
          kickoffUtc: "2026-11-01T15:00:00Z",
          goals: [
            { scorerName: "No Id", teamId: "a", ownGoal: false },
            { scorerName: "No Id", teamId: "a", ownGoal: false },
          ],
        },
      ]),
      "x",
      espn,
      false,
    );
    expect(leaders.goals).toEqual([{ playerName: "No Id", teamId: "a", value: 2 }]);
  });

  it("keeps only the top few", () => {
    const goals = Array.from({ length: LEADERS_TOP_N + 5 }, (_, i) =>
      stored(`Player ${String(i).padStart(2, "0")}`, "a"),
    );
    const leaders = countLeaders(
      storeOf([{ id: "m1", kickoffUtc: "2026-11-01T15:00:00Z", goals }]),
      "x",
      espn,
      false,
    );
    expect(leaders.goals).toHaveLength(LEADERS_TOP_N);
  });

  it("keeps ESPN's assists while any match is scorers-only, and when the league has none", () => {
    const store = storeOf([
      {
        id: "m1",
        kickoffUtc: "2026-11-01T15:00:00Z",
        goals: [stored("A", "a", { assistName: "B", assistId: "espn-B" })],
      },
      {
        id: "m2",
        kickoffUtc: "2026-11-02T15:00:00Z",
        detail: "scorers",
        goals: [stored("C", "a")],
      },
    ]);
    const pending = countLeaders(store, "x", espn, true);
    expect(pending.assists).toEqual(espn.assists);
    // Goals are ours either way.
    expect(pending.goals.map((l) => l.playerName)).toEqual(["A", "C"]);

    const complete = storeOf([
      {
        id: "m1",
        kickoffUtc: "2026-11-01T15:00:00Z",
        goals: [stored("A", "a", { assistName: "B", assistId: "espn-B" })],
      },
    ]);
    expect(countLeaders(complete, "x", espn, true).assists.map((l) => l.playerName)).toEqual(["B"]);
    expect(countLeaders(complete, "x", espn, false).assists).toEqual(espn.assists);
  });

  it("gives empty lists for an empty store, whatever ESPN still lists", () => {
    const empty = { competitionId: "x", goals: [], assists: [] };
    expect(countLeaders(emptyGoalStore(SEASON), "x", espn, true)).toEqual(empty);
    expect(countLeaders(emptyGoalStore(SEASON), "x", espn, false)).toEqual(empty);
  });

  it("starts a new season at zero: last season's store, no finished match yet", () => {
    const lastSeason = updateGoalStore(null, "2025-26", seasonMatches, [liverpoolFull()]);
    expect(countLeaders(lastSeason, "x", espn, true).goals.length).toBeGreaterThan(0);
    const scheduled = seasonMatches.filter((m) => m.status === "SCHEDULED");
    expect(scheduled.length).toBeGreaterThan(0);
    const store = updateGoalStore(lastSeason, SEASON, scheduled, []);
    expect(store.season).toBe(SEASON);
    expect(countLeaders(store, "x", espn, true)).toEqual({
      competitionId: "x",
      goals: [],
      assists: [],
    });
  });

  it("counts the fixture season: sorted, and every counted goal is a real scorer's", () => {
    let store = updateGoalStore(null, SEASON, seasonMatches, [liverpoolFull(), ipswichFull()]);
    const leaders = countLeaders(store, "premier-league", espn, true);
    const values = leaders.goals.map((l) => l.value);
    expect(values).toEqual([...values].sort((a, b) => b - a));
    // The best scorer's total, counted independently from the scoreboard's goals.
    const byName = new Map<string, number>();
    for (const match of finished) {
      for (const goal of match.goals ?? []) {
        if (goal.ownGoal) continue;
        byName.set(goal.scorer, (byName.get(goal.scorer) ?? 0) + 1);
      }
    }
    expect(leaders.goals[0]?.value).toBe(Math.max(...byName.values()));
    // Matches are still scorers-only, so the assists are ESPN's.
    expect(leaders.assists).toEqual(espn.assists);

    // Once every match is full, assists are ours: Ngumoha and Wirtz each assisted once.
    const everything = new Map<string, Goal[]>();
    for (const match of finished) everything.set(match.id, match.goals ?? []);
    store = applyBackfill(store, finished, everything);
    expect(countPending(store)).toBe(0);
    const done = countLeaders(store, "premier-league", espn, true);
    expect(done.assists.map((l) => l.playerName)).toEqual(
      expect.arrayContaining(["Rio Ngumoha", "Florian Wirtz"]),
    );
  });
});
