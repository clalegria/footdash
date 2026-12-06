/**
 * Decides which finished matches need a summary request for goals with assists, and
 * applies what came back. Pure: the fetching itself is in providers/espn/index.ts.
 *
 * A match's `goalDetail` only goes up: the scoreboard gives "scorers", the summary
 * "full". Once "full" it is copied from the previous snapshot and never fetched again, unless
 * its goals were read before player ids existed (`lacksScorerIds`).
 */
import type { Goal, Match } from "../../src/model.js";

/**
 * True for goals read before ESPN's player ids were kept: at least one goal that counts for
 * its scorer (not an own goal) and none of those has a scorer id. Not "any id missing":
 * a match where ESPN omits one id would be read again every run.
 */
export function lacksScorerIds(
  goals: { ownGoal: boolean; scorerId?: string | undefined }[],
): boolean {
  const counted = goals.filter((goal) => !goal.ownGoal);
  return counted.length > 0 && counted.every((goal) => goal.scorerId === undefined);
}

export type GoalPlan = {
  /** Same matches, same order; reused and goalless ones already filled in. */
  matches: Match[];
  /** Finished matches that still need their summary. */
  toFetch: Match[];
  /** How many matches took "full" goals from the previous snapshot. */
  reused: number;
};

export function planGoalDetails(matches: Match[], previousMatches: Match[]): GoalPlan {
  const previousById = new Map<string, Match>();
  for (const match of previousMatches) previousById.set(match.id, match);

  const planned: Match[] = [];
  const toFetch: Match[] = [];
  let reused = 0;
  for (const match of matches) {
    if (match.status !== "FINISHED" || match.score === undefined) {
      planned.push(match);
      continue;
    }
    const before = previousById.get(match.id);
    if (
      before?.goalDetail === "full" &&
      before.goals !== undefined &&
      !lacksScorerIds(before.goals)
    ) {
      planned.push({ ...match, goals: before.goals, goalDetail: "full" });
      reused += 1;
    } else if (match.score.home + match.score.away === 0) {
      // A 0-0 has no goals to look up.
      planned.push({ ...match, goals: [], goalDetail: "full" });
    } else {
      planned.push(match);
      toFetch.push(match);
    }
  }
  return { matches: planned, toFetch, reused };
}

/** Puts the summaries' goals on their matches and marks them "full". */
export function applyFetchedGoals(matches: Match[], fetched: Map<string, Goal[]>): Match[] {
  return matches.map((match) => {
    const goals = fetched.get(match.id);
    return goals === undefined ? match : { ...match, goals, goalDetail: "full" };
  });
}
