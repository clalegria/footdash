/** Whether the tables show the form column and the assists (detailed), remembered between visits. */
const STORAGE_KEY = "footdash.detailedColumns";

/** Reads the stored flag; only the exact text "false" turns it off, anything else is on. */
export function parseDetailed(raw: string | null): boolean {
  return raw !== "false";
}

/** The mode to start with; storage can throw (private mode), so it is wrapped. */
export function readDetailed(): boolean {
  if (typeof localStorage === "undefined") {
    return true;
  }
  try {
    return parseDetailed(localStorage.getItem(STORAGE_KEY));
  } catch {
    return true;
  }
}

/** Remembers the mode. Failing to is not worth surfacing. */
export function saveDetailed(value: boolean): void {
  if (typeof localStorage === "undefined") {
    return;
  }
  try {
    localStorage.setItem(STORAGE_KEY, value ? "true" : "false");
  } catch {
    // Remembering is a convenience.
  }
}
