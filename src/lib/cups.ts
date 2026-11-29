/**
 * Domestic cups shown inside their league's card (a competition with `hostId`).
 */
import type { Competition, Phase, StandingRow } from "../model.js";

/** One hosted cup with what its card view needs. */
export type HostedCup = {
  competition: Competition;
  /** The cup's phases in order; empty when the edition has no matches yet. */
  phases: Phase[];
  /** The cup's standings rows, for a table phase. */
  rows: StandingRow[];
};

/** A cup that lives inside a league's card: it never gets a column of its own. */
export function isHosted(competition: Competition): boolean {
  return competition.hostId !== undefined;
}

/** The cups hosted by one league, in the snapshot's (config) order. */
export function hostedCups(competitions: Competition[], hostId: string): Competition[] {
  return competitions.filter((c) => c.hostId === hostId);
}

/**
 * The id of the cup whose matches hold the one nearest to `now`, any status; a tie goes to
 * the earlier cup in the list. With no matches at all, the first cup. Undefined for no cups.
 */
export function nearestCupId(cups: HostedCup[], now: Date): string | undefined {
  let bestId: string | undefined;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const cup of cups) {
    for (const phase of cup.phases) {
      for (const match of phase.matches) {
        const distance = Math.abs(new Date(match.kickoffUtc).getTime() - now.getTime());
        if (distance < bestDistance) {
          bestDistance = distance;
          bestId = cup.competition.id;
        }
      }
    }
  }
  return bestId ?? cups[0]?.competition.id;
}
