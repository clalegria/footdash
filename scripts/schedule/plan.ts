/**
 * Decides what an hourly run should ingest, from the committed snapshot alone:
 * which competitions have a match that should be over but is not FINISHED yet, which
 * configured competitions have no entry in the snapshot yet (a newly added one), and
 * whether highlights are worth fetching. Pure: no files, no clock (the caller
 * passes `now`).
 */
import type { Match } from "../../src/model.js";

const HOUR_MS = 60 * 60 * 1000;

/**
 * A match is expected to be over this long after kickoff, so it is worth fetching. There is
 * no upper age: a missed run is caught by the next one. A match ESPN never settles is
 * fetched hourly until it leaves the snapshot's window (one competition, a cheap call).
 */
export const RESULT_MIN_AGE_HOURS = 2;
/** A priority match is checked for a missing highlight from this long after kickoff. */
export const HIGHLIGHT_MIN_AGE_HOURS = 2;
/** ...and until this long after kickoff, when it is given up on. */
export const HIGHLIGHT_MAX_AGE_HOURS = 26;

export type PlanInput = {
  matches: Match[];
  /** Favourite and follow team slugs. */
  priorityTeams: string[];
  /** Competitions covered by at least one highlight channel. */
  highlightCompetitions: string[];
  /** Ids `pnpm ingest --competitions` accepts (every competition in competitions.yaml). */
  configuredCompetitions: string[];
  /** Ids of `snapshot.competitions`. */
  snapshotCompetitions: string[];
  now: Date;
};

export type RunPlan = {
  /** Sorted, unique competition ids to fetch results for. */
  competitions: string[];
  highlights: boolean;
  /** One human line per cause. */
  reasons: string[];
};

/** Hours from kickoff to now; negative for a match in the future. */
function hoursSinceKickoff(match: Match, now: Date): number {
  return (now.getTime() - new Date(match.kickoffUtc).getTime()) / HOUR_MS;
}

function formatAge(hours: number): string {
  const wholeHours = Math.floor(hours);
  const minutes = Math.floor((hours - wholeHours) * 60);
  return `${wholeHours}h${String(minutes).padStart(2, "0")}`;
}

function label(match: Match): string {
  return `${match.home.name} - ${match.away.name}`;
}

export function planRun(input: PlanInput): RunPlan {
  const competitions = new Set<string>();
  const reasons: string[] = [];
  let highlights = false;

  for (const match of input.matches) {
    const age = hoursSinceKickoff(match, input.now);

    // Results: should be over by now, but the snapshot does not know yet.
    const isSettled =
      match.status === "FINISHED" || match.status === "POSTPONED" || match.status === "CANCELLED";
    if (!isSettled && age >= RESULT_MIN_AGE_HOURS) {
      competitions.add(match.competitionId);
      reasons.push(
        `${match.competitionId}: ${label(match)} kicked off ${formatAge(age)} ago, not FINISHED in the snapshot`,
      );
    }

    // Highlights: a priority team's match, in a covered competition, still without one.
    const isPriority =
      input.priorityTeams.includes(match.home.id) || input.priorityTeams.includes(match.away.id);
    const isCovered = input.highlightCompetitions.includes(match.competitionId);
    if (
      isPriority &&
      isCovered &&
      match.highlight === undefined &&
      age >= HIGHLIGHT_MIN_AGE_HOURS &&
      age <= HIGHLIGHT_MAX_AGE_HOURS
    ) {
      highlights = true;
      reasons.push(
        `highlights: ${label(match)} (${match.competitionId}) kicked off ${formatAge(age)} ago, no highlight yet`,
      );
    }
  }

  // A competition added to the config has no snapshot entry until something fetches it.
  for (const id of input.configuredCompetitions) {
    if (!input.snapshotCompetitions.includes(id)) {
      competitions.add(id);
      reasons.push(`${id}: in config, not in the snapshot yet`);
    }
  }

  // New results usually arrive together with new highlights.
  if (competitions.size > 0 && !highlights) {
    highlights = true;
    reasons.push("highlights: results are due, new highlights usually come with them");
  }

  return { competitions: [...competitions].sort(), highlights, reasons };
}
