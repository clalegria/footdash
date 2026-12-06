import { describe, expect, it } from "vitest";
import type { Goal, Match } from "../../src/model.js";
import { applyFetchedGoals, lacksScorerIds, planGoalDetails } from "./goals.js";

function goal(scorer: string, assist?: string): Goal {
  const result: Goal = {
    minute: "10'",
    side: "home",
    scorer,
    scorerId: `espn-${scorer}`,
    ownGoal: false,
    penalty: false,
  };
  if (assist !== undefined) result.assist = assist;
  return result;
}

function match(id: string, overrides: Partial<Match> = {}): Match {
  return {
    id,
    competitionId: "premier-league",
    kickoffUtc: "2026-11-22T16:30:00Z",
    status: "FINISHED",
    home: { id: "liverpool", name: "Liverpool" },
    away: { id: "man-utd", name: "Manchester United" },
    score: { home: 1, away: 0 },
    importance: 0,
    source: "espn",
    ...overrides,
  };
}

describe("planGoalDetails", () => {
  it("fetches a finished match that has goals and no full detail yet", () => {
    const scorersOnly = match("a", { goals: [goal("A")], goalDetail: "scorers" });
    const plan = planGoalDetails([scorersOnly], []);
    expect(plan.toFetch).toEqual([scorersOnly]);
    expect(plan.matches).toEqual([scorersOnly]);
    expect(plan.reused).toBe(0);
  });

  it("copies full goals from the previous snapshot instead of fetching again", () => {
    const full = [goal("A", "B")];
    const previous = match("a", { goals: full, goalDetail: "full" });
    const fresh = match("a", { goals: [goal("A")], goalDetail: "scorers" });
    const plan = planGoalDetails([fresh], [previous]);
    expect(plan.toFetch).toEqual([]);
    expect(plan.reused).toBe(1);
    expect(plan.matches[0]).toMatchObject({ goals: full, goalDetail: "full" });
  });

  it("fetches again a previous full match whose goals were read before ids existed", () => {
    const { scorerId: _id, ...legacyGoal } = goal("A", "B");
    const previous = match("a", { goals: [legacyGoal], goalDetail: "full" });
    const fresh = match("a", { goals: [goal("A")], goalDetail: "scorers" });
    const plan = planGoalDetails([fresh], [previous]);
    expect(plan.toFetch).toEqual([fresh]);
    expect(plan.reused).toBe(0);
    expect(plan.matches[0]).toEqual(fresh);
  });

  it("reuses a previous full match where ESPN omitted only one id", () => {
    const { scorerId: _id, ...noId } = goal("B");
    const previous = match("a", { goals: [goal("A"), noId], goalDetail: "full" });
    const plan = planGoalDetails([match("a", { score: { home: 2, away: 0 } })], [previous]);
    expect(plan.toFetch).toEqual([]);
    expect(plan.reused).toBe(1);
  });

  it("does not reuse a previous match that was only scorers", () => {
    const previous = match("a", { goals: [goal("A")], goalDetail: "scorers" });
    const plan = planGoalDetails([match("a")], [previous]);
    expect(plan.toFetch).toHaveLength(1);
    expect(plan.reused).toBe(0);
  });

  it("marks a 0-0 full without a request", () => {
    const goalless = match("a", { score: { home: 0, away: 0 }, goals: [], goalDetail: "scorers" });
    const plan = planGoalDetails([goalless], []);
    expect(plan.toFetch).toEqual([]);
    expect(plan.matches[0]).toMatchObject({ goals: [], goalDetail: "full" });
  });

  it("fetches a match whose scoreboard goals were dropped but whose score has goals", () => {
    const plan = planGoalDetails([match("a")], []);
    expect(plan.toFetch).toHaveLength(1);
  });

  it("leaves unfinished matches alone", () => {
    const scheduled = match("a", { status: "SCHEDULED" });
    delete scheduled.score;
    const live = match("b", { status: "LIVE" });
    const plan = planGoalDetails([scheduled, live], []);
    expect(plan.toFetch).toEqual([]);
    expect(plan.matches).toEqual([scheduled, live]);
  });

  it("keeps the order of the matches", () => {
    const matches = [match("a"), match("b"), match("c")];
    expect(planGoalDetails(matches, []).matches.map((m) => m.id)).toEqual(["a", "b", "c"]);
  });
});

describe("lacksScorerIds", () => {
  const { scorerId: _id, ...noId } = goal("A");
  const own: Goal = { ...goal("Own"), ownGoal: true };
  const { scorerId: _ownId, ...ownNoId } = own;

  it("is true when goals that count have no scorer id at all", () => {
    expect(lacksScorerIds([noId, { ...noId, scorer: "B" }])).toBe(true);
    expect(lacksScorerIds([noId, ownNoId])).toBe(true);
  });

  it("is false when any counted goal has an id, or nothing counts", () => {
    expect(lacksScorerIds([goal("A"), noId])).toBe(false);
    expect(lacksScorerIds([goal("A")])).toBe(false);
    expect(lacksScorerIds([])).toBe(false);
    expect(lacksScorerIds([ownNoId])).toBe(false);
  });
});

describe("applyFetchedGoals", () => {
  it("replaces the goals of fetched matches and marks them full", () => {
    const matches = [match("a", { goals: [goal("A")], goalDetail: "scorers" }), match("b")];
    const fetched = new Map([["a", [goal("A", "B")]]]);
    const result = applyFetchedGoals(matches, fetched);
    expect(result[0]).toMatchObject({ goals: [goal("A", "B")], goalDetail: "full" });
    expect(result[1]).toEqual(matches[1]);
  });

  it("keeps the scoreboard goals of a match whose request failed", () => {
    const scorersOnly = match("a", { goals: [goal("A")], goalDetail: "scorers" });
    expect(applyFetchedGoals([scorersOnly], new Map())).toEqual([scorersOnly]);
  });
});
