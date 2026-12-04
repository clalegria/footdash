/** Whether the dashboard shows club colours (on by default), remembered between visits. */
const STORAGE_KEY = "footdash.clubColours";

/** Reads the stored flag; only the exact text "false" turns the colours off. */
export function parseClubColours(raw: string | null): boolean {
  return raw !== "false";
}

/** The setting to start with; storage can throw (private mode), so it is wrapped. */
export function readClubColours(): boolean {
  if (typeof localStorage === "undefined") {
    return true;
  }
  try {
    return parseClubColours(localStorage.getItem(STORAGE_KEY));
  } catch {
    return true;
  }
}

/** Remembers the setting. Failing to is not worth surfacing. */
export function writeClubColours(on: boolean): void {
  if (typeof localStorage === "undefined") {
    return;
  }
  try {
    localStorage.setItem(STORAGE_KEY, on ? "true" : "false");
  } catch {
    // Remembering is a convenience.
  }
}
