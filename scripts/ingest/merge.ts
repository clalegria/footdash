/**
 * Puts one run's results together with the previous snapshot. A competition that
 * failed keeps its last good data, marked stale; good data is never replaced by
 * nothing (.claude/rules/ingest.md). Pure: "now" and the previous file are passed in.
 */
import type { CompetitionLeaders, Match, Phase, Snapshot, StandingRow } from "../../src/model.js";
import { uniqueTeams } from "./teamIdentity.js";
import type { CompetitionResult } from "./types.js";

export type MergeOptions = {
  now: Date;
  favourites: string[];
  follow: string[];
};

/** What happened to one competition, for the log. */
export type Outcome =
  | { competitionId: string; kind: "ok" }
  | { competitionId: string; kind: "kept" }
  | { competitionId: string; kind: "stale"; reason: string; lastSuccessUtc: string }
  | { competitionId: string; kind: "missing"; reason: string };

/** The ids of the teams that standings, matches and leaders mention. */
export function referencedTeamIds(
  standings: StandingRow[],
  matches: Match[],
  leaders: CompetitionLeaders[],
  phases: Phase[] = [],
): Set<string> {
  const referenced = new Set<string>();
  for (const row of standings) referenced.add(row.teamId);
  for (const match of [...matches, ...phases.flatMap((phase) => phase.matches)]) {
    referenced.add(match.home.id);
    referenced.add(match.away.id);
  }
  for (const entry of leaders) {
    for (const leader of [...entry.goals, ...entry.assists]) referenced.add(leader.teamId);
  }
  return referenced;
}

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
    phases: [],
    leaders: [],
    results: [],
    sources: [],
    favourites: options.favourites,
    follow: options.follow,
  };
  const outcomes: Outcome[] = [];

  for (const result of results) {
    const id = result.competitionId;

    if (result.kind === "ok") {
      const data = result.data;
      snapshot.competitions.push(data.competition);
      snapshot.teams.push(...data.teams);
      snapshot.standings.push(...data.standings);
      snapshot.matches.push(...data.matches);
      snapshot.phases.push(...data.phases);
      snapshot.leaders.push(data.leaders);
      snapshot.results?.push(...data.results);
      snapshot.sources.push({
        competitionId: id,
        provider: result.provider,
        lastSuccessUtc: nowUtc,
        stale: false,
      });
      outcomes.push({ competitionId: id, kind: "ok" });
      continue;
    }

    // Failed or kept: carry over the previous data, if there is any.
    const failure = result.kind === "failed" ? result.error : "not in the previous snapshot";
    const oldCompetition = previous?.competitions.find((c) => c.id === id);
    if (previous === null || oldCompetition === undefined) {
      outcomes.push({ competitionId: id, kind: "missing", reason: failure });
      continue;
    }
    const oldSource = previous.sources.find((s) => s.competitionId === id);
    const lastSuccessUtc = oldSource?.lastSuccessUtc ?? previous.generatedUtc;

    const standings = previous.standings.filter((row) => row.competitionId === id);
    const matches = previous.matches.filter((match) => match.competitionId === id);
    const phases = previous.phases.filter((phase) => phase.competitionId === id);
    const leaders = previous.leaders.filter((entry) => entry.competitionId === id);

    const referenced = referencedTeamIds(standings, matches, leaders, phases);

    snapshot.competitions.push(oldCompetition);
    snapshot.teams.push(...previous.teams.filter((team) => referenced.has(team.id)));
    snapshot.standings.push(...standings);
    snapshot.matches.push(...matches);
    snapshot.phases.push(...phases);
    snapshot.leaders.push(...leaders);
    snapshot.results?.push(...(previous.results ?? []).filter((r) => r.competitionId === id));
    if (result.kind === "kept") {
      // Not fetched on purpose: not stale, and its source entry stays as it was.
      if (oldSource !== undefined) snapshot.sources.push(oldSource);
      outcomes.push({ competitionId: id, kind: "kept" });
      continue;
    }

    snapshot.sources.push({
      competitionId: id,
      provider: oldSource?.provider ?? result.provider,
      lastSuccessUtc,
      stale: true,
    });
    outcomes.push({ competitionId: id, kind: "stale", reason: failure, lastSuccessUtc });
  }

  // A team seen in a fresh competition wins over the carried-over copy.
  snapshot.teams = uniqueTeams(snapshot.teams);
  return { snapshot, outcomes };
}
