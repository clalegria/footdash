/**
 * Where each team stood in its league table some days ago, for the ▲/▼ arrows. Nothing is
 * stored: the old table is today's table with the results of the last few days taken back
 * out. Pure: "now" and "since" are passed in.
 *
 * This is an approximation, like the live tables (src/live/table.ts): teams that did not play
 * keep ESPN's relative order, and only the teams that did are placed, by points, goal
 * difference, goals scored (`placeMovers`); rows still level keep ESPN's order.
 */

import { placeMovers } from "../../src/lib/tableOrder.js";
import type { Match, Snapshot, StandingRow } from "../../src/model.js";

/** One table of the standings: a competition, and its group when it has groups. */
export function tableKey(row: { competitionId: string; group?: string | undefined }): string {
  return `${row.competitionId}|${row.group ?? ""}`;
}

/** The key of one team in the map `positionsBefore` returns. */
export function positionKey(row: {
  competitionId: string;
  group?: string | undefined;
  teamId: string;
}): string {
  return `${tableKey(row)}|${row.teamId}`;
}

/** Takes one match's result back out of a copy of a row: the mirror of `withResult` in src/live/table.ts. */
function withoutResult(row: StandingRow, goalsFor: number, goalsAgainst: number): StandingRow {
  const previous: StandingRow = {
    ...row,
    played: row.played - 1,
    gf: row.gf - goalsFor,
    ga: row.ga - goalsAgainst,
    gd: row.gd - goalsFor + goalsAgainst,
  };
  if (goalsFor > goalsAgainst) {
    previous.won = row.won - 1;
    previous.points = row.points - 3;
  } else if (goalsFor === goalsAgainst) {
    previous.drawn = row.drawn - 1;
    previous.points = row.points - 1;
  } else {
    previous.lost = row.lost - 1;
  }
  return previous;
}

/**
 * The position of every row of `standings` at `since`, keyed by `positionKey`.
 * `matches` are the competition's league matches (no knockout ties, whose teams also have
 * table rows). A finished match with a score that kicked off from `since` up to `now` is
 * taken back out of both teams' rows, when both sit in the same table. Teams that did not play
 * keep ESPN's relative order; the teams that did are placed among them by points, goal
 * difference and goals scored. A table with no such match keeps every position it has.
 */
export function positionsBefore(
  standings: StandingRow[],
  matches: Match[],
  since: Date,
  now: Date,
): Map<string, number> {
  const sinceMs = since.getTime();
  const nowMs = now.getTime();
  // Copies, so the standings passed in are never changed.
  const rows = standings.map((row) => ({ ...row }));

  const inWindow: Match[] = [];
  for (const match of matches) {
    if (match.status !== "FINISHED" || match.score === undefined) continue;
    const kickoffMs = Date.parse(match.kickoffUtc);
    if (kickoffMs >= nowMs) continue;
    if (kickoffMs >= sinceMs) inWindow.push(match);
  }

  // For each table something was taken out of: the teams that played those matches.
  const moversByTable = new Map<string, Set<string>>();
  for (const match of inWindow) {
    if (match.score === undefined) continue;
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
    rows[homeIndex] = withoutResult(home, match.score.home, match.score.away);
    rows[awayIndex] = withoutResult(away, match.score.away, match.score.home);
    const key = tableKey(home);
    const movers = moversByTable.get(key) ?? new Set<string>();
    movers.add(home.teamId);
    movers.add(away.teamId);
    moversByTable.set(key, movers);
  }

  const tableKeys = new Set(rows.map(tableKey));
  const positions = new Map<string, number>();
  for (const key of tableKeys) {
    const members = rows.filter((row) => tableKey(row) === key);
    // A table nothing was taken out of keeps ESPN's order as it is.
    const movers = moversByTable.get(key);
    if (movers === undefined) {
      for (const row of members) positions.set(positionKey(row), row.position);
      continue;
    }
    // Teams that did not play keep ESPN's relative order (their `position` is still today's);
    // only the teams that played are placed by our sort, among them.
    const before = placeMovers(members, movers, undefined, []);
    before.forEach((row, i) => {
      positions.set(positionKey(row), i + 1);
    });
  }
  return positions;
}

/**
 * A copy of the snapshot whose standings rows all carry `previousPosition` from
 * `positionsBefore`, for every competition that has standings. Run on every ingest, from the
 * final snapshot, so a `--local` or carried-over competition never keeps a stale arrow.
 *
 * It relies on `movementDays` being no more than the week window's days into the past: then
 * every result of the movement window is in `snapshot.matches`. Knockout ties are left out:
 * their teams also have rows.
 */
export function withMovement(snapshot: Snapshot, now: Date, movementDays: number): Snapshot {
  const since = new Date(now.getTime() - movementDays * 24 * 60 * 60 * 1000);
  const competitionIds = new Set(snapshot.standings.map((row) => row.competitionId));
  const before = new Map<string, number>();
  for (const competitionId of competitionIds) {
    const knockoutIds = new Set(
      snapshot.phases
        .filter((phase) => phase.competitionId === competitionId && phase.kind === "ties")
        .flatMap((phase) => phase.matches.map((match) => match.id)),
    );
    const matches = snapshot.matches.filter(
      (match) => match.competitionId === competitionId && !knockoutIds.has(match.id),
    );
    const positions = positionsBefore(
      snapshot.standings.filter((row) => row.competitionId === competitionId),
      matches,
      since,
      now,
    );
    for (const [key, position] of positions) before.set(key, position);
  }
  return {
    ...snapshot,
    standings: snapshot.standings.map((row) => {
      const previousPosition = before.get(positionKey(row));
      if (previousPosition === undefined) return row;
      return { ...row, previousPosition };
    }),
  };
}
