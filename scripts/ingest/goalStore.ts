/**
 * The goal store, data/goals/<competitionId>.json (committed; the UI never reads it): every
 * goal of a finished match this season, so the goals and assists leaderboards are counted by
 * us instead of read from ESPN's /statistics, which lags a match by a day or more. Pure: the
 * schema for reading the file, how a run's matches update it, which matches the backfill
 * should fetch next, and the counting. The file IO is in index.ts, the fetching in
 * providers/espn/index.ts.
 *
 * Each match is stored once, at one of two levels: "scorers" (from the scoreboard: scorers
 * only, no assists) or "full" (from the match summary: assists too). It only goes up.
 */
import { z } from "zod";
import type { CompetitionLeaders, Goal, Leader, Match, Phase } from "../../src/model.js";
import { LEADERS_TOP_N } from "./providers/espn/normalize.js";

const storedGoalSchema = z.object({
  scorerId: z.string().optional(),
  scorerName: z.string(),
  assistId: z.string().optional(),
  assistName: z.string().optional(),
  /** The canonical team the goal counts for (the benefiting side, also for an own goal). */
  teamId: z.string(),
  ownGoal: z.boolean(),
});

const storedMatchSchema = z.object({
  kickoffUtc: z.string(),
  detail: z.enum(["scorers", "full"]),
  goals: z.array(storedGoalSchema),
});

const goalStoreSchema = z.object({
  /** The season label the matches belong to; a different label starts the store over. */
  season: z.string(),
  /** Finished matches with a score, by canonical match id. */
  matches: z.record(z.string(), storedMatchSchema),
});

export type StoredGoal = z.infer<typeof storedGoalSchema>;
export type StoredMatch = z.infer<typeof storedMatchSchema>;
export type GoalStore = z.infer<typeof goalStoreSchema>;

export function emptyGoalStore(season: string): GoalStore {
  return { season, matches: {} };
}

/** The store from a file's text; null when it is not valid JSON or not the right shape. */
export function parseGoalStore(text: string): GoalStore | null {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return null;
  }
  const result = goalStoreSchema.safeParse(json);
  return result.success ? result.data : null;
}

/** The store's match ids, oldest kickoff first (ties by id). */
function idsByKickoff(store: GoalStore): string[] {
  return Object.keys(store.matches).sort((a, b) => {
    const kickoffA = store.matches[a]?.kickoffUtc ?? "";
    const kickoffB = store.matches[b]?.kickoffUtc ?? "";
    return kickoffA.localeCompare(kickoffB) || a.localeCompare(b);
  });
}

/** The file's text: matches in kickoff order, fixed key order, so a rerun gives a small diff. */
export function serializeGoalStore(store: GoalStore): string {
  const ids = idsByKickoff(store);
  const matches: Record<string, StoredMatch> = {};
  for (const id of ids) {
    const stored = store.matches[id];
    if (stored === undefined) continue;
    matches[id] = {
      kickoffUtc: stored.kickoffUtc,
      detail: stored.detail,
      goals: stored.goals.map((goal) => ({
        ...(goal.scorerId !== undefined ? { scorerId: goal.scorerId } : {}),
        scorerName: goal.scorerName,
        ...(goal.assistId !== undefined ? { assistId: goal.assistId } : {}),
        ...(goal.assistName !== undefined ? { assistName: goal.assistName } : {}),
        teamId: goal.teamId,
        ownGoal: goal.ownGoal,
      })),
    };
  }
  return `${JSON.stringify({ season: store.season, matches }, null, 2)}\n`;
}

/** A phase whose round id or name says it is a qualifying or preliminary round. */
const QUALIFYING = /qualif|preliminary/i;

/**
 * The ids of the matches that never count toward leaders: those of a phase whose round id or
 * name looks like a qualifying or preliminary round ("Qualifying Round", "Preliminary
 * Round"), or whose round id is in the competition's config `qualifying_rounds`. The
 * "Knockout Round Playoffs" are not qualifying.
 */
export function qualifyingMatchIds(phases: Phase[], qualifyingRounds: string[]): Set<string> {
  const ids = new Set<string>();
  for (const phase of phases) {
    const byPattern = QUALIFYING.test(phase.round ?? "") || QUALIFYING.test(phase.name);
    const byConfig = phase.round !== undefined && qualifyingRounds.includes(phase.round);
    if (!byPattern && !byConfig) continue;
    for (const match of phase.matches) ids.add(match.id);
  }
  return ids;
}

/** A match's goals as stored: the side becomes the canonical team the goal counts for. */
function toStoredGoals(match: Match, goals: Goal[]): StoredGoal[] {
  return goals.map((goal) => {
    const stored: StoredGoal = {
      scorerName: goal.scorer,
      teamId: goal.side === "home" ? match.home.id : match.away.id,
      ownGoal: goal.ownGoal,
    };
    if (goal.scorerId !== undefined) stored.scorerId = goal.scorerId;
    if (goal.assist !== undefined) stored.assistName = goal.assist;
    if (goal.assistId !== undefined) stored.assistId = goal.assistId;
    return stored;
  });
}

function isFinishedWithScore(match: Match): boolean {
  return match.status === "FINISHED" && match.score !== undefined;
}

/**
 * Folds one run into the store. `seasonMatches` is the whole season as the scoreboard gave
 * it ("scorers" goals); `windowMatches` the window's matches after the summaries were read
 * ("full" ones carry assists). A store of another season, or none, starts empty. An entry
 * already "full" is left alone; a "scorers" one is replaced by this run's goals, or upgraded
 * when the window has the match "full". A finished match whose goals could not be read
 * (they did not add up to the score) is stored with no goals as "scorers", so the backfill
 * picks it up. A match in `excluded` (qualifying rounds) is never stored, and one already
 * stored is purged, so a round added to config later disappears from the counts. Returns a
 * new store.
 */
export function updateGoalStore(
  store: GoalStore | null,
  season: string,
  seasonMatches: Match[],
  windowMatches: Match[],
  excluded: Set<string> = new Set(),
): GoalStore {
  const base = store !== null && store.season === season ? store : emptyGoalStore(season);
  const fullInWindow = new Map<string, Match>();
  for (const match of windowMatches) {
    if (match.goalDetail === "full" && match.goals !== undefined) fullInWindow.set(match.id, match);
  }

  const matches: Record<string, StoredMatch> = { ...base.matches };
  for (const id of excluded) delete matches[id];
  for (const match of seasonMatches) {
    if (excluded.has(match.id)) continue;
    if (!isFinishedWithScore(match) || match.score === undefined) continue;
    const existing = matches[match.id];
    if (existing?.detail === "full") continue;

    const full = fullInWindow.get(match.id);
    if (full?.goals !== undefined) {
      matches[match.id] = {
        kickoffUtc: match.kickoffUtc,
        detail: "full",
        goals: toStoredGoals(match, full.goals),
      };
    } else if (match.score.home + match.score.away === 0) {
      // A 0-0 has no goals to look up.
      matches[match.id] = { kickoffUtc: match.kickoffUtc, detail: "full", goals: [] };
    } else if (match.goals !== undefined) {
      matches[match.id] = {
        kickoffUtc: match.kickoffUtc,
        detail: "scorers",
        goals: toStoredGoals(match, match.goals),
      };
    } else if (existing === undefined) {
      matches[match.id] = { kickoffUtc: match.kickoffUtc, detail: "scorers", goals: [] };
    }
  }
  return { season, matches };
}

/**
 * The finished matches whose summary still has to be read, oldest first, at most `limit`.
 * Matches in `windowIds` are left out: this run's summary requests already tried them.
 */
export function backfillCandidates(
  store: GoalStore,
  seasonMatches: Match[],
  windowIds: Set<string>,
  limit: number,
): Match[] {
  return seasonMatches
    .filter((match) => store.matches[match.id]?.detail === "scorers" && !windowIds.has(match.id))
    .sort((a, b) => a.kickoffUtc.localeCompare(b.kickoffUtc))
    .slice(0, limit);
}

/**
 * Stores the goals the backfill read as "full". `fetched` is by match id; `matches` the ones
 * asked for. A match in `unreadable` (its summary arrived but did not add up to the score) also
 * becomes "full", keeping the goals it has, so it stops costing a request every run and
 * does not keep the league's assists on ESPN's list: that one match has no assists, and if
 * its scoreboard goals were unreadable too it has no goals at all.
 */
export function applyBackfill(
  store: GoalStore,
  matches: Match[],
  fetched: Map<string, Goal[]>,
  unreadable: string[] = [],
): GoalStore {
  const updated: Record<string, StoredMatch> = { ...store.matches };
  for (const match of matches) {
    const existing = updated[match.id];
    if (existing?.detail !== "scorers") continue;
    const goals = fetched.get(match.id);
    if (goals !== undefined) {
      updated[match.id] = {
        kickoffUtc: match.kickoffUtc,
        detail: "full",
        goals: toStoredGoals(match, goals),
      };
    } else if (unreadable.includes(match.id)) {
      updated[match.id] = { ...existing, detail: "full" };
    }
  }
  return { season: store.season, matches: updated };
}

/** How many finished matches are still "scorers" (no assists yet). */
export function countPending(store: GoalStore): number {
  return Object.values(store.matches).filter((stored) => stored.detail === "scorers").length;
}

type Tally = { playerName: string; teamId: string; value: number };

/**
 * Counts one kind of leaderboard from the store. Players are grouped by id (by name when a
 * goal has no id); their name and team are those of their latest goal in kickoff order.
 * Own goals count for nobody. Most first, then by name.
 */
function tally(store: GoalStore, kind: "goals" | "assists"): Leader[] {
  const ids = idsByKickoff(store);
  // A goal saved before ids were read has only a name: it joins the id that name has elsewhere.
  const idByName = new Map<string, string>();
  for (const id of ids) {
    for (const goal of store.matches[id]?.goals ?? []) {
      const name = kind === "goals" ? goal.scorerName : goal.assistName;
      const playerId = kind === "goals" ? goal.scorerId : goal.assistId;
      if (name !== undefined && playerId !== undefined) idByName.set(name, playerId);
    }
  }
  const players = new Map<string, Tally>();
  for (const id of ids) {
    for (const goal of store.matches[id]?.goals ?? []) {
      if (goal.ownGoal) continue;
      const name = kind === "goals" ? goal.scorerName : goal.assistName;
      const playerId = kind === "goals" ? goal.scorerId : goal.assistId;
      if (name === undefined) continue;
      const key = playerId ?? idByName.get(name) ?? `name:${name}`;
      const before = players.get(key);
      players.set(key, { playerName: name, teamId: goal.teamId, value: (before?.value ?? 0) + 1 });
    }
  }
  return [...players.values()]
    .sort((a, b) => b.value - a.value || a.playerName.localeCompare(b.playerName))
    .slice(0, LEADERS_TOP_N);
}

/**
 * The competition's leaderboards counted from the store. Goals always come from the store
 * (it holds the whole season every run); an empty store, a new season with nothing played,
 * gives empty lists, as ESPN's /statistics may still hold last season's. Assists are ours only when the league has them (`assistsAvailable`) and every match in the
 * store is "full"; until the backfill has caught up, ESPN's assists stay.
 */
export function countLeaders(
  store: GoalStore,
  competitionId: string,
  espnLeaders: CompetitionLeaders,
  assistsAvailable: boolean,
): CompetitionLeaders {
  const stored = Object.values(store.matches);
  if (stored.length === 0) return { competitionId, goals: [], assists: [] };
  const complete = stored.every((match) => match.detail === "full");
  return {
    competitionId,
    goals: tally(store, "goals"),
    assists: assistsAvailable && complete ? tally(store, "assists") : espnLeaders.assists,
  };
}
