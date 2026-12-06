/**
 * Whether the dashboard checks live scores, and whether it adds them to the league tables
 * (both on by default), remembered between visits.
 */
const SCORES_KEY = "footdash.liveScores";
const TABLES_KEY = "footdash.liveTables";

/** Reads a stored flag; only the exact text "false" turns it off. */
export function parseLiveSetting(raw: string | null): boolean {
  return raw !== "false";
}

/** The stored flag of a key; storage can throw (private mode), so it is wrapped. */
function readFlag(key: string): boolean {
  if (typeof localStorage === "undefined") {
    return true;
  }
  try {
    return parseLiveSetting(localStorage.getItem(key));
  } catch {
    return true;
  }
}

/** Remembers a flag. Failing to is not worth surfacing. */
function writeFlag(key: string, on: boolean): void {
  if (typeof localStorage === "undefined") {
    return;
  }
  try {
    localStorage.setItem(key, on ? "true" : "false");
  } catch {
    // Remembering is a convenience.
  }
}

export function readLiveScores(): boolean {
  return readFlag(SCORES_KEY);
}

export function writeLiveScores(on: boolean): void {
  writeFlag(SCORES_KEY, on);
}

export function readLiveTables(): boolean {
  return readFlag(TABLES_KEY);
}

export function writeLiveTables(on: boolean): void {
  writeFlag(TABLES_KEY, on);
}
