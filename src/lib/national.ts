/**
 * The one-line status of an inactive national competition in the national view: its next
 * match, else its last edition's winner, else just its season.
 */
import type { Competition, Match, Phase } from "../model.js";

export type NationalStatus =
  | { kind: "next"; kickoffUtc: string }
  | { kind: "winner"; teamIds: string[]; year: string }
  | { kind: "season"; year: string };

/** The first "2024" or "2026-27" in a season label; the whole label when it has none. */
export function seasonYear(season: string): string {
  const found = /\d{4}(?:-\d{2})?/.exec(season);
  return found === null ? season : found[0];
}

/** Who won a finished match: the tie's winner, else the higher score (shoot-out included). */
function matchWinnerId(match: Match): string | undefined {
  if (match.tieWinnerId !== undefined) {
    return match.tieWinnerId;
  }
  const score = match.score;
  if (score === undefined) {
    return undefined;
  }
  if (score.home !== score.away) {
    return score.home > score.away ? match.home.id : match.away.id;
  }
  if (score.pens !== undefined && score.pens.home !== score.pens.away) {
    return score.pens.home > score.pens.away ? match.home.id : match.away.id;
  }
  return undefined;
}

/**
 * What to say about a national competition that is not under way. The earliest scheduled
 * match after `now` (in its phases or the snapshot's matches) wins; then the winner of its
 * final (the Olympics' gold-medal match too), once played, except for a qualifier, which has
 * none; else the season.
 */
export function nationalStatus(
  competition: Competition,
  phases: Phase[],
  matches: Match[],
  now: Date,
): NationalStatus {
  const own = phases.filter((p) => p.competitionId === competition.id);
  const phaseMatches = own.flatMap((p) => p.matches);
  const snapshotMatches = matches.filter((m) => m.competitionId === competition.id);

  let next: string | undefined;
  for (const match of [...phaseMatches, ...snapshotMatches]) {
    if (match.status !== "SCHEDULED" || new Date(match.kickoffUtc).getTime() <= now.getTime()) {
      continue;
    }
    if (next === undefined || match.kickoffUtc < next) {
      next = match.kickoffUtc;
    }
  }
  if (next !== undefined) {
    return { kind: "next", kickoffUtc: next };
  }

  const year = seasonYear(competition.season);
  // A qualifier only decides who goes through, so it never names a winner.
  if (competition.qualifier === true) {
    return { kind: "season", year };
  }
  // ESPN calls the Olympic final's round "gold-medal-match".
  const finals = own
    .filter((p) => p.round === "final" || p.round === "gold-medal-match")
    .flatMap((p) => p.matches)
    .filter((m) => m.status === "FINISHED")
    .sort((a, b) => a.kickoffUtc.localeCompare(b.kickoffUtc));
  // Usually one final; the World Cup play-offs have one per path, so every final's winner counts.
  const winnerIds: string[] = [];
  for (const final of finals) {
    const winnerId = matchWinnerId(final);
    if (winnerId !== undefined && !winnerIds.includes(winnerId)) {
      winnerIds.push(winnerId);
    }
  }
  if (winnerIds.length > 0) {
    return { kind: "winner", teamIds: winnerIds, year };
  }
  return { kind: "season", year };
}
