/**
 * Live league tables: the snapshot's standings with the score of every match in play (or that
 * the live check says is over but the snapshot has not caught up with) added in the browser.
 *
 * This is an approximation. It follows each league's first tie-break rule from config
 * (`tiebreak`: goal difference, wins, or head-to-head), but real rules have more steps (some
 * leagues only use head-to-head once both games are played), so rows still level after that
 * keep the snapshot's order.
 */
import type { LeagueResult, Match, Snapshot, StandingRow } from "../model.js";
import { allMatches } from "./index.js";
import type { LiveCheck } from "./types.js";

/** One table of the standings: a competition, and its group when it has groups. */
function tableKey(row: { competitionId: string; group?: string | undefined }): string {
  return `${row.competitionId}|${row.group ?? ""}`;
}

/** Adds one match's result to a copy of a row; `live` only while the match is in play. */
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
  if (goalsFor > goalsAgainst) {
    next.won = row.won + 1;
    next.points = row.points + 3;
  } else if (goalsFor === goalsAgainst) {
    next.drawn = row.drawn + 1;
    next.points = row.points + 1;
  } else {
    next.lost = row.lost + 1;
  }
  if (live) next.live = true;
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

/** Points, goals for and goals against of one team in a mini-table of head-to-head results. */
type MiniRow = { points: number; gf: number; ga: number };

/**
 * For each team level on points with another, its record in the matches between only the
 * teams on that same number of points. `results` are the table's matches; teams not level
 * with anyone get no entry.
 */
function miniTables(rows: StandingRow[], results: LeagueResult[]): Map<string, MiniRow> {
  const pointsOf = new Map<string, number>();
  for (const row of rows) pointsOf.set(row.teamId, row.points);
  const mini = new Map<string, MiniRow>();
  for (const row of rows) {
    const level = rows.filter((other) => other.points === row.points).length > 1;
    if (level) mini.set(row.teamId, { points: 0, gf: 0, ga: 0 });
  }
  for (const result of results) {
    const home = mini.get(result.homeId);
    const away = mini.get(result.awayId);
    if (home === undefined || away === undefined) continue;
    // Only a match between two teams on the same number of points counts.
    if (pointsOf.get(result.homeId) !== pointsOf.get(result.awayId)) continue;
    home.gf += result.homeGoals;
    home.ga += result.awayGoals;
    away.gf += result.awayGoals;
    away.ga += result.homeGoals;
    if (result.homeGoals > result.awayGoals) home.points += 3;
    else if (result.homeGoals < result.awayGoals) away.points += 3;
    else {
      home.points += 1;
      away.points += 1;
    }
  }
  return mini;
}

/** Goal difference, goals scored, then the snapshot's position: the last steps of every order. */
function byGoals(a: StandingRow, b: StandingRow): number {
  return b.gd - a.gd || b.gf - a.gf || a.position - b.position;
}

/**
 * One table's rows in order: points, then the league's `tiebreak`. `results` are the table's
 * finished matches (head-to-head only); without any, head-to-head falls back to goal difference.
 */
function sortTable(
  rows: StandingRow[],
  tiebreak: "head-to-head" | "wins" | undefined,
  results: LeagueResult[],
): StandingRow[] {
  if (tiebreak === "wins") {
    return rows.sort((a, b) => b.points - a.points || b.won - a.won || byGoals(a, b));
  }
  if (tiebreak === "head-to-head" && results.length > 0) {
    const mini = miniTables(rows, results);
    const none: MiniRow = { points: 0, gf: 0, ga: 0 };
    return rows.sort((a, b) => {
      if (a.points !== b.points) return b.points - a.points;
      const ma = mini.get(a.teamId) ?? none;
      const mb = mini.get(b.teamId) ?? none;
      return (
        mb.points - ma.points || mb.gf - mb.ga - (ma.gf - ma.ga) || mb.gf - ma.gf || byGoals(a, b)
      );
    });
  }
  return rows.sort((a, b) => b.points - a.points || byGoals(a, b));
}

/**
 * The standings with the live results added, re-sorted by points and then the competition's
 * tie-break (see the header). `base` is the raw snapshot, before `applyLiveCheck`.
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
    const table = sortTable(members, competition?.tiebreak, hasResults ? results : []);
    table.forEach((row, i) => {
      row.position = i + 1;
    });
  }
  return rows;
}
