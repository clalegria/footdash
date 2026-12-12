/**
 * The order of one league table: points, then the league's first tie-break rule from config
 * (`tiebreak`: goal difference, wins, or head-to-head). Shared by the browser's live tables
 * (src/live/table.ts) and the ingest's movement arrows (scripts/ingest/movement.ts), which both
 * use `placeMovers` to keep ESPN's order for teams that did not play and place only the others.
 *
 * This is an approximation: real rules have more steps, so rows still level after that keep
 * the snapshot's order (their `position`).
 */
import type { LeagueResult, StandingRow } from "../model.js";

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
 * Sorts `rows` in place and returns them.
 */
export function sortTable(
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
 * One table's rows in their final order, where only the `movers` (teams of the table that played
 * a match this order must account for) are placed by our sort; every other team keeps ESPN's
 * relative order (its `position`). Each mover goes just before the first row our sort ranks below it.
 * Returns a new array; `rows` and their positions are not changed or renumbered.
 */
export function placeMovers(
  rows: StandingRow[],
  movers: Set<string>,
  tiebreak: "head-to-head" | "wins" | undefined,
  results: LeagueResult[],
): StandingRow[] {
  // Our full order, on a copy so `rows` keeps its own. Each team's rank in it.
  const ours = sortTable([...rows], tiebreak, results);
  const ourRank = new Map<string, number>();
  ours.forEach((row, i) => {
    ourRank.set(row.teamId, i + 1);
  });

  // Start with the teams that did not play, in ESPN's order (the positions)...
  const table = rows.filter((row) => !movers.has(row.teamId));
  table.sort((a, b) => a.position - b.position);
  // ...then place each mover, in our order, just before the first row we rank below it.
  const placed = ours.filter((row) => movers.has(row.teamId));
  for (const mover of placed) {
    const moverRank = ourRank.get(mover.teamId) ?? 0;
    let at = table.length;
    for (let i = 0; i < table.length; i++) {
      const other = table[i];
      if (other !== undefined && (ourRank.get(other.teamId) ?? 0) > moverRank) {
        at = i;
        break;
      }
    }
    table.splice(at, 0, mover);
  }
  return table;
}
