/**
 * Where each team stood in its league table some days ago, for the ▲/▼ arrows. Nothing is
 * stored: the old table is today's table with the results of the last few days taken back
 * out, then sorted again. Pure: "now" and "since" are passed in.
 *
 * This is an approximation, like the live tables (src/live/table.ts): it sorts by points, goal
 * difference, goals scored, because ESPN's tables do so mid-season; rows still level keep ESPN's order.
 */

import { sortTable } from "../../src/lib/tableOrder.js";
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
 * taken back out of both teams' rows, when both sit in the same table. The rows are then
 * sorted by points, goal difference and goals scored. Today's rows are sorted the same way,
 * and a row whose rank is the same in both sorts keeps its position. A table with no such
 * match keeps every position it has.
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

  const changed = new Set<string>();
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
    changed.add(tableKey(home));
  }

  const tableKeys = new Set(rows.map(tableKey));
  const positions = new Map<string, number>();
  for (const key of tableKeys) {
    const members = rows.filter((row) => tableKey(row) === key);
    // A table nothing was taken out of keeps ESPN's order as it is.
    if (!changed.has(key)) {
      for (const row of members) positions.set(positionKey(row), row.position);
      continue;
    }
    // Today's table is sorted by the same rules, and a team moved by the difference of its rank
    // in the two sorts, applied to ESPN's position. Comparing with ESPN's order directly would
    // show arrows wherever our sort disagrees with ESPN's, even when nobody played.
    // Their `position` is still today's, which settles level rows.
    const todayMembers = standings
      .filter((row) => tableKey(row) === key)
      .map((row) => ({ ...row }));
    const rankToday = new Map<string, number>();
    sortTable(todayMembers, undefined, []).forEach((row, i) => {
      rankToday.set(row.teamId, i + 1);
    });
    sortTable(members, undefined, []).forEach((row, i) => {
      const moved = i + 1 - (rankToday.get(row.teamId) ?? i + 1);
      const previous = Math.min(Math.max(row.position + moved, 1), members.length);
      positions.set(positionKey(row), previous);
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
