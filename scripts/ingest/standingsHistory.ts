/**
 * ESPN's own table positions, stored run after run, so the ▲/▼ arrows can say where a team
 * really stood `movement_days` ago, in ESPN's order, with no tie-break approximation. A table
 * whose history does not reach back that far keeps the re-sort fallback in movement.ts.
 * Pure: no files, no network, "now" and "at" are passed in; index.ts reads and writes the file.
 */
import { z } from "zod";
import type { StandingRow } from "../../src/model.js";
import { tableKey } from "./movement.js";

/** One table's positions from `sinceUtc` until the next entry. */
export type HistoryEntry = { sinceUtc: string; positions: Record<string, number> }; // teamId → position
export type StandingsHistory = { tables: Record<string, HistoryEntry[]> }; // table key → entries, oldest first

/** Entries older than this are dropped, except the one still in force at the cutoff. */
export const HISTORY_KEEP_DAYS = 14;

const DAY_MS = 24 * 60 * 60 * 1000;

const historySchema = z.object({
  tables: z.record(
    z.string(),
    z.array(
      z.object({
        sinceUtc: z.string(),
        positions: z.record(z.string(), z.number()),
      }),
    ),
  ),
});

export function emptyHistory(): StandingsHistory {
  return { tables: {} };
}

/** The history in `text`; null when it is not JSON or not the right shape. */
export function parseStandingsHistory(text: string): StandingsHistory | null {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return null;
  }
  const parsed = historySchema.safeParse(json);
  return parsed.success ? parsed.data : null;
}

/** The entry in force at `at`: the last one since `at` or earlier; null when the table starts later. */
function entryAt(entries: HistoryEntry[], at: Date): HistoryEntry | null {
  let found: HistoryEntry | null = null;
  for (const entry of entries) {
    if (new Date(entry.sinceUtc).getTime() <= at.getTime()) found = entry;
  }
  return found;
}

/** Rows of tables the history covers at `at` get previousPosition from it; other rows unchanged. */
export function withHistoryPositions(
  standings: StandingRow[],
  history: StandingsHistory,
  at: Date,
): StandingRow[] {
  return standings.map((row) => {
    const entries = history.tables[tableKey(row)];
    if (entries === undefined) return row;
    // A table is covered only when its first entry is at `at` or earlier.
    const entry = entryAt(entries, at);
    if (entry === null) return row;
    const position = entry.positions[row.teamId];
    if (position === undefined) {
      // Not in the table back then (promoted, new season): no arrow.
      const { previousPosition: _dropped, ...rest } = row;
      return rest;
    }
    return { ...row, previousPosition: position };
  });
}

function samePositions(a: Record<string, number>, b: Record<string, number>): boolean {
  const keys = Object.keys(a);
  if (keys.length !== Object.keys(b).length) return false;
  return keys.every((key) => a[key] === b[key]);
}

/** Drops entries before the cutoff, keeping the newest of them: it is still in force there. */
function prune(entries: HistoryEntry[], cutoff: Date): HistoryEntry[] {
  let firstKept = 0;
  entries.forEach((entry, index) => {
    if (new Date(entry.sinceUtc).getTime() <= cutoff.getTime()) firstKept = index;
  });
  return entries.slice(firstKept);
}

/** Appends today's positions per table, when they differ from that table's last entry, then prunes. */
export function recordStandings(
  history: StandingsHistory,
  standings: StandingRow[],
  now: Date,
): StandingsHistory {
  const sinceUtc = `${now.toISOString().slice(0, 19)}Z`;
  const cutoff = new Date(now.getTime() - HISTORY_KEEP_DAYS * DAY_MS);

  const today: Record<string, Record<string, number>> = {};
  for (const row of standings) {
    const key = tableKey(row);
    const positions = today[key] ?? {};
    positions[row.teamId] = row.position;
    today[key] = positions;
  }

  const tables: Record<string, HistoryEntry[]> = {};
  for (const [key, entries] of Object.entries(history.tables)) {
    tables[key] = [...entries];
  }
  for (const [key, positions] of Object.entries(today)) {
    const entries = tables[key] ?? [];
    const last = entries[entries.length - 1];
    if (last === undefined || !samePositions(last.positions, positions)) {
      entries.push({ sinceUtc, positions });
    }
    tables[key] = entries;
  }

  const result: Record<string, HistoryEntry[]> = {};
  for (const [key, entries] of Object.entries(tables)) {
    const last = entries[entries.length - 1];
    // A table gone from the standings, and untouched for two weeks, is forgotten.
    const stale =
      today[key] === undefined &&
      last !== undefined &&
      new Date(last.sinceUtc).getTime() <= cutoff.getTime();
    if (stale) continue;
    result[key] = prune(entries, cutoff);
  }
  return { tables: result };
}
