/**
 * Live league tables: the snapshot's standings with the score of every match in play (or that
 * the live check says is over but the snapshot has not caught up with) added in the browser.
 *
 * This is an approximation. It follows each league's first tie-break rule from config
 * (`tiebreak`: goal difference, wins, or head-to-head), but real rules have more steps (some
 * leagues only use head-to-head once both games are played), so rows still level after that
 * keep the snapshot's order. Because it is an approximation, teams not in a live match keep
 * ESPN's order; only the teams playing are placed by it.
 */

import { placeMovers } from "../lib/tableOrder.js";
import type { LeagueResult, Match, ResultLetter, Snapshot, StandingRow } from "../model.js";
import { allMatches } from "./index.js";
import type { LiveCheck } from "./types.js";

/** One table of the standings: a competition, and its group when it has groups. */
function tableKey(row: { competitionId: string; group?: string | undefined }): string {
  return `${row.competitionId}|${row.group ?? ""}`;
}

/** Adds one match's result to a copy of a row; `live` (W, D or L as it stands) only while the match is in play. */
function withResult(
  row: StandingRow,
  goalsFor: number,
  goalsAgainst: number,
  live: boolean,
): StandingRow {
  const next: StandingRow = {
    ...row,
    played: row.played + 1,
    gf: row.gf + goalsFor,
    ga: row.ga + goalsAgainst,
    gd: row.gd + goalsFor - goalsAgainst,
  };
  let result: ResultLetter = "L";
  if (goalsFor > goalsAgainst) {
    result = "W";
    next.won = row.won + 1;
    next.points = row.points + 3;
  } else if (goalsFor === goalsAgainst) {
    result = "D";
    next.drawn = row.drawn + 1;
    next.points = row.points + 1;
  } else {
    next.lost = row.lost + 1;
  }
  if (live) next.live = result;
  return next;
}

/** The matches whose live result belongs in the table: see `liveStandings`. */
function matchesToAdd(base: Snapshot, check: LiveCheck): Match[] {
  // Knockout ties are left out: their teams also have league-phase rows (the Champions League).
  const tieIds = new Set<string>();
  for (const phase of base.phases) {
    if (phase.kind !== "ties") continue;
    for (const match of phase.matches) tieIds.add(match.id);
  }
  return allMatches(base).filter((match) => {
    if (match.status !== "SCHEDULED" && match.status !== "LIVE") return false;
    if (tieIds.has(match.id)) return false;
    const update = check.updates[match.id];
    if (update === undefined || update.score === undefined) return false;
    return update.status === "LIVE" || update.status === "FINISHED";
  });
}

/**
 * The standings with the live results added. Teams not in a live match keep ESPN's order; only
 * the playing teams are placed by points and then the competition's tie-break (see the header).
 * `base` is the raw snapshot, before `applyLiveCheck`.
 * A table nothing touched comes back as it was; no input is changed.
 */
export function liveStandings(base: Snapshot, check: LiveCheck): StandingRow[] {
  // Copies, so the snapshot's rows are never changed; the positions below are set on the copies.
  const rows = base.standings.map((row) => ({ ...row }));
  const changed = new Set<string>();
  // The live matches added, as results, so a head-to-head order counts them too.
  const added: LeagueResult[] = [];

  for (const match of matchesToAdd(base, check)) {
    const update = check.updates[match.id];
    if (update === undefined || update.score === undefined) continue;
    const homeIndex = rows.findIndex(
      (r) => r.competitionId === match.competitionId && r.teamId === match.home.id,
    );
    const awayIndex = rows.findIndex(
      (r) => r.competitionId === match.competitionId && r.teamId === match.away.id,
    );
    const home = rows[homeIndex];
    const away = rows[awayIndex];
    if (home === undefined || away === undefined) continue;
    // Both teams must sit in the same table (the same group, or both without one).
    if (home.group !== away.group) continue;
    const live = update.status === "LIVE";
    rows[homeIndex] = withResult(home, update.score.home, update.score.away, live);
    rows[awayIndex] = withResult(away, update.score.away, update.score.home, live);
    changed.add(tableKey(home));
    added.push({
      competitionId: match.competitionId,
      homeId: match.home.id,
      awayId: match.away.id,
      homeGoals: update.score.home,
      awayGoals: update.score.away,
    });
  }

  // Re-sort and renumber only the tables that changed.
  for (const key of changed) {
    const members = rows.filter((row) => tableKey(row) === key);
    const first = members[0];
    if (first === undefined) continue;
    const competition = base.competitions.find((c) => c.id === first.competitionId);
    // The matches between this table's teams: the snapshot's results plus the live ones.
    const teamIds = new Set(members.map((row) => row.teamId));
    const results = [...(base.results ?? []), ...added].filter(
      (r) =>
        r.competitionId === first.competitionId && teamIds.has(r.homeId) && teamIds.has(r.awayId),
    );
    // No snapshot results for the competition (an old snapshot): head-to-head can't be judged.
    const hasResults = (base.results ?? []).some((r) => r.competitionId === first.competitionId);
    // Teams in a live match of this table; the rest keep ESPN's order.
    const playing = new Set<string>();
    for (const result of added) {
      if (result.competitionId !== first.competitionId) continue;
      if (teamIds.has(result.homeId)) playing.add(result.homeId);
      if (teamIds.has(result.awayId)) playing.add(result.awayId);
    }

    const table = placeMovers(members, playing, competition?.tiebreak, hasResults ? results : []);
    table.forEach((row, i) => {
      row.position = i + 1;
    });
  }
  return rows;
}
