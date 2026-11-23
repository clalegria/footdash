/** Whether the owner wants every finished match's goals open, remembered between visits. */
const STORAGE_KEY = "footdash.goalsOpen";

/** Reads the stored flag; only the exact text "true" turns it on. */
export function parseGoalsOpen(raw: string | null): boolean {
  return raw === "true";
}

/** The state to start with; storage can throw (private mode), so it is wrapped. */
export function readGoalsOpen(): boolean {
  if (typeof localStorage === "undefined") {
    return false;
  }
  try {
    return parseGoalsOpen(localStorage.getItem(STORAGE_KEY));
  } catch {
    return false;
  }
}

/** Remembers the state. Failing to is not worth surfacing. */
export function saveGoalsOpen(value: boolean): void {
  if (typeof localStorage === "undefined") {
    return;
  }
  try {
    localStorage.setItem(STORAGE_KEY, value ? "true" : "false");
  } catch {
    // Remembering is a convenience.
  }
}
