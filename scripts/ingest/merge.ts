/**
 * Puts one run's results together with the previous snapshot. A competition that
 * failed keeps its last good data, marked stale; good data is never replaced by
 * nothing (.claude/rules/ingest.md). Pure: "now" and the previous file are passed in.
 */
import type { Snapshot } from "../../src/model.js";
import { uniqueTeams } from "./teamIdentity.js";
import type { CompetitionResult } from "./types.js";

export type MergeOptions = {
  now: Date;
  /** Written into the source entry of every competition fetched successfully. */
  provider: string;
  favourites: string[];
  follow: string[];
};

/** What happened to one competition, for the log. */
export type Outcome =
  | { competitionId: string; kind: "ok" }
  | { competitionId: string; kind: "stale"; reason: string; lastSuccessUtc: string }
  | { competitionId: string; kind: "missing"; reason: string };

export type MergeResult = { snapshot: Snapshot; outcomes: Outcome[] };

/** `results` must be in config order; the snapshot keeps that order. */
export function mergeWithPrevious(
  previous: Snapshot | null,
  results: CompetitionResult[],
  options: MergeOptions,
): MergeResult {
  // "2026-11-22T16:11:43Z": seconds, no milliseconds, like every stored time.
  const nowUtc = `${options.now.toISOString().slice(0, 19)}Z`;
  const snapshot: Snapshot = {
    generatedUtc: nowUtc,
    competitions: [],
    teams: [],
    standings: [],
    matches: [],
    leaders: [],
    sources: [],
    favourites: options.favourites,
    follow: options.follow,
  };
  const outcomes: Outcome[] = [];

  for (const result of results) {
    const id = result.competitionId;

    if (result.ok) {
      const data = result.data;
      snapshot.competitions.push(data.competition);
      snapshot.teams.push(...data.teams);
      snapshot.standings.push(...data.standings);
      snapshot.matches.push(...data.matches);
      snapshot.leaders.push(data.leaders);
      snapshot.sources.push({
        competitionId: id,
        provider: options.provider,
        lastSuccessUtc: nowUtc,
        stale: false,
      });
      outcomes.push({ competitionId: id, kind: "ok" });
      continue;
    }

    // Failed: carry over the previous data, if there is any.
    const oldCompetition = previous?.competitions.find((c) => c.id === id);
    if (previous === null || oldCompetition === undefined) {
      outcomes.push({ competitionId: id, kind: "missing", reason: result.error });
      continue;
    }
    const oldSource = previous.sources.find((s) => s.competitionId === id);
    const lastSuccessUtc = oldSource?.lastSuccessUtc ?? previous.generatedUtc;

    const standings = previous.standings.filter((row) => row.competitionId === id);
    const matches = previous.matches.filter((match) => match.competitionId === id);
    const leaders = previous.leaders.filter((entry) => entry.competitionId === id);

    const referenced = new Set<string>();
    for (const row of standings) referenced.add(row.teamId);
    for (const match of matches) {
      referenced.add(match.home.id);
      referenced.add(match.away.id);
    }
    for (const entry of leaders) {
      for (const leader of [...entry.goals, ...entry.assists]) referenced.add(leader.teamId);
    }

    snapshot.competitions.push(oldCompetition);
    snapshot.teams.push(...previous.teams.filter((team) => referenced.has(team.id)));
    snapshot.standings.push(...standings);
    snapshot.matches.push(...matches);
    snapshot.leaders.push(...leaders);
    snapshot.sources.push({
      competitionId: id,
      provider: oldSource?.provider ?? options.provider,
      lastSuccessUtc,
      stale: true,
    });
    outcomes.push({ competitionId: id, kind: "stale", reason: result.error, lastSuccessUtc });
  }

  // A team seen in a fresh competition wins over the carried-over copy.
  snapshot.teams = uniqueTeams(snapshot.teams);
  return { snapshot, outcomes };
}
