/**
 * Phases of a cup or tournament: which one to show first, and a "ties" phase's
 * matches grouped into ties (one match, or the two legs of a series).
 */
import type { Match, Phase } from "../model.js";

/** One tie: its legs oldest first, and who went through once that is known. */
export type Tie = {
  legs: Match[];
  /** The first leg's home team. */
  firstTeamId: string;
  /** The first leg's away team. */
  secondTeamId: string;
  /** Goals summed over the legs per team; only for 2+ legs that all have a score. */
  aggregate?: { first: number; second: number };
  winnerId?: string;
};

/** The phases of one competition, in order. */
export function phasesOf(phases: Phase[], competitionId: string): Phase[] {
  return phases.filter((p) => p.competitionId === competitionId).sort((a, b) => a.order - b.order);
}

/** A competition shows phases when it has at least one knockout ("ties") phase. */
export function hasPhases(phases: Phase[]): boolean {
  return phases.some((p) => p.kind === "ties");
}

/**
 * The kickoff to announce under a table phase that has not started: its first match's, when
 * that is still ahead of `now`. Undefined for a knockout phase, an unknown start or a stage
 * already under way.
 */
export function upcomingStart(phase: Phase, now: Date): string | undefined {
  if (phase.kind !== "table" || phase.firstKickoffUtc === undefined) {
    return undefined;
  }
  return new Date(phase.firstKickoffUtc).getTime() > now.getTime()
    ? phase.firstKickoffUtc
    : undefined;
}

/**
 * The phase to show first: one under way, else the next one once all of a phase's
 * matches are done. After the final, the final stays. -1 for an empty list. A table phase
 * that has not started yet is shown even when later rounds already list placeholder ties
 * ("TBD v TBD", the U21 Euro months ahead).
 */
export function currentPhaseIndex(phases: Phase[], now: Date = new Date()): number {
  if (phases.length === 0) {
    return -1;
  }
  for (let i = 0; i < phases.length; i++) {
    const phase = phases[i];
    if (phase === undefined) {
      continue;
    }
    if (phase.kind === "ties") {
      const open = phase.matches.some((m) => m.status !== "FINISHED" && m.status !== "CANCELLED");
      if (open) {
        return i;
      }
    } else {
      if (upcomingStart(phase, now) !== undefined) {
        return i;
      }
      const laterTies = phases.slice(i + 1).some((p) => p.kind === "ties" && p.matches.length > 0);
      if (!laterTies) {
        return i;
      }
    }
  }
  return phases.length - 1;
}

/** The winner of a single finished match: more goals, or more penalties when level. */
function singleMatchWinner(match: Match): string | undefined {
  if (match.status !== "FINISHED" || match.score === undefined) {
    return undefined;
  }
  const { home, away, pens } = match.score;
  if (home !== away) {
    return home > away ? match.home.id : match.away.id;
  }
  if (pens !== undefined && pens.home !== pens.away) {
    return pens.home > pens.away ? match.home.id : match.away.id;
  }
  return undefined;
}

function buildTie(legs: Match[]): Tie {
  const first = legs[0];
  if (first === undefined) {
    throw new Error("a tie needs at least one match");
  }
  const firstTeamId = first.home.id;
  const secondTeamId = first.away.id;
  const tie: Tie = { legs, firstTeamId, secondTeamId };

  if (legs.length > 1 && legs.every((m) => m.score !== undefined)) {
    let firstGoals = 0;
    let secondGoals = 0;
    for (const leg of legs) {
      if (leg.score === undefined) {
        continue;
      }
      if (leg.home.id === firstTeamId) {
        firstGoals += leg.score.home;
        secondGoals += leg.score.away;
      } else {
        firstGoals += leg.score.away;
        secondGoals += leg.score.home;
      }
    }
    tie.aggregate = { first: firstGoals, second: secondGoals };
  }

  const declared = legs.find((m) => m.tieWinnerId !== undefined)?.tieWinnerId;
  const winnerId = declared ?? (legs.length === 1 ? singleMatchWinner(first) : undefined);
  if (winnerId !== undefined) {
    tie.winnerId = winnerId;
  }
  return tie;
}

/** A ties phase's matches as ties, ordered by first kick-off, legs oldest first. */
export function tiesOf(phase: Phase): Tie[] {
  const byPair = new Map<string, Match[]>();
  for (const match of phase.matches) {
    const key = [match.home.id, match.away.id].sort().join("|");
    const group = byPair.get(key);
    if (group === undefined) {
      byPair.set(key, [match]);
    } else {
      group.push(match);
    }
  }
  const ties: Tie[] = [];
  for (const legs of byPair.values()) {
    legs.sort((a, b) => a.kickoffUtc.localeCompare(b.kickoffUtc));
    ties.push(buildTie(legs));
  }
  ties.sort((a, b) => (a.legs[0]?.kickoffUtc ?? "").localeCompare(b.legs[0]?.kickoffUtc ?? ""));
  return ties;
}
