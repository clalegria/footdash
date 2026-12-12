/** Whether each goal under a match shows the score after it, e.g. "(2-1)" (on by default), remembered between visits. */
const STORAGE_KEY = "footdash.goalScores";

/** Reads the stored flag; only the exact text "false" turns the scores off. */
export function parseGoalScores(raw: string | null): boolean {
  return raw !== "false";
}

/** The setting to start with; storage can throw (private mode), so it is wrapped. */
export function readGoalScores(): boolean {
  if (typeof localStorage === "undefined") {
    return true;
  }
  try {
    return parseGoalScores(localStorage.getItem(STORAGE_KEY));
  } catch {
    return true;
  }
}

/** Remembers the setting. Failing to is not worth surfacing. */
export function writeGoalScores(on: boolean): void {
  if (typeof localStorage === "undefined") {
    return;
  }
  try {
    localStorage.setItem(STORAGE_KEY, on ? "true" : "false");
  } catch {
    // Remembering is a convenience.
  }
}
