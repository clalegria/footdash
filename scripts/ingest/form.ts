/**
 * A team's recent form, computed from matches (never from a provider's own
 * "form" field, so every provider and competition behaves the same).
 */
import type { Match, ResultLetter } from "../../src/model.js";

/** How many results make up "form". */
export const FORM_LENGTH = 5;

/**
 * The team's last FORM_LENGTH finished matches in `matches` that kicked off before
 * `now`, oldest first (most recent last). Pass one competition's matches to get
 * that competition's form.
 */
export function computeForm(matches: Match[], teamId: string, now: Date): ResultLetter[] {
  const played = matches
    .filter(
      (match) =>
        match.status === "FINISHED" &&
        match.score !== undefined &&
        Date.parse(match.kickoffUtc) < now.getTime() &&
        (match.home.id === teamId || match.away.id === teamId),
    )
    .sort((a, b) => a.kickoffUtc.localeCompare(b.kickoffUtc));

  const letters: ResultLetter[] = [];
  for (const match of played.slice(-FORM_LENGTH)) {
    if (match.score === undefined) continue;
    const mine = match.home.id === teamId ? match.score.home : match.score.away;
    const theirs = match.home.id === teamId ? match.score.away : match.score.home;
    if (mine > theirs) letters.push("W");
    else if (mine < theirs) letters.push("L");
    else letters.push("D");
  }
  return letters;
}
