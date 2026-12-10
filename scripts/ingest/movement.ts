/**
 * Where each team stood in its league table some days ago, for the ▲/▼ arrows. Nothing is
 * stored: the old table is today's table with the results of the last few days taken back
 * out, then sorted again. Pure: "now" and "since" are passed in.
 *
 * This is an approximation, like the live tables (src/live/table.ts): it follows each league's
 * first tie-break rule from config, and rows still level keep ESPN's current order.
 */

import { sortTable } from "../../src/lib/tableOrder.js";
import type { LeagueResult, Match, StandingRow } from "../../src/model.js";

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
 * sorted by points and the league's `tiebreak`; head-to-head uses the table's finished
 * results from before `since`. Today's rows are sorted the same way, and a row whose rank is
 * the same in both sorts keeps its position. A table with no such match keeps every position it has.
 */
export function positionsBefore(
  standings: StandingRow[],
  matches: Match[],
  since: Date,
  now: Date,
  tiebreak: "head-to-head" | "wins" | undefined,
): Map<string, number> {
  const sinceMs = since.getTime();
  const nowMs = now.getTime();
  // Copies, so the standings passed in are never changed.
  const rows = standings.map((row) => ({ ...row }));

  const inWindow: Match[] = [];
  const earlier: LeagueResult[] = [];
  // Every finished result up to now, for sorting today's table the same way.
  const all: LeagueResult[] = [];
  for (const match of matches) {
    if (match.status !== "FINISHED" || match.score === undefined) continue;
    const kickoffMs = Date.parse(match.kickoffUtc);
    if (kickoffMs >= nowMs) continue;
    const result: LeagueResult = {
      competitionId: match.competitionId,
      homeId: match.home.id,
      awayId: match.away.id,
      homeGoals: match.score.home,
      awayGoals: match.score.away,
    };
    all.push(result);
    if (kickoffMs >= sinceMs) inWindow.push(match);
    else earlier.push(result);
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
    const first = members[0];
    if (first === undefined) continue;
    // A table nothing was taken out of keeps ESPN's order as it is.
    if (!changed.has(key)) {
      for (const row of members) positions.set(positionKey(row), row.position);
      continue;
    }
    const teamIds = new Set(members.map((row) => row.teamId));
    const inTable = (r: LeagueResult) =>
      r.competitionId === first.competitionId && teamIds.has(r.homeId) && teamIds.has(r.awayId);
    // Today's table is sorted by the same rules, and a team only moved when its rank in the
    // two sorts differs. Comparing with ESPN's order instead would show arrows wherever the
    // approximate tie-break disagrees with ESPN's full rules, even when nobody played.
    // Their `position` is still today's, which settles rows nothing separates.
    const todayMembers = standings
      .filter((row) => tableKey(row) === key)
      .map((row) => ({ ...row }));
    const rankToday = new Map<string, number>();
    sortTable(todayMembers, tiebreak, all.filter(inTable)).forEach((row, i) => {
      rankToday.set(row.teamId, i + 1);
    });
    sortTable(members, tiebreak, earlier.filter(inTable)).forEach((row, i) => {
      const before = i + 1;
      positions.set(positionKey(row), before === rankToday.get(row.teamId) ? row.position : before);
    });
  }
  return positions;
}
