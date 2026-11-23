/** Which leagues the owner hid, remembered between visits. */
const STORAGE_KEY = "footdash.hiddenCompetitions";

/** Reads the stored JSON list of ids; anything that is not a list of strings gives []. */
export function parseHidden(raw: string | null): string[] {
  if (raw === null) {
    return [];
  }
  try {
    const value: unknown = JSON.parse(raw);
    if (Array.isArray(value)) {
      return value.filter((item): item is string => typeof item === "string");
    }
  } catch {
    // A broken value means nothing is hidden.
  }
  return [];
}

/** The hidden ids to start with; storage can throw (private mode), so it is wrapped. */
export function readHidden(): string[] {
  if (typeof localStorage === "undefined") {
    return [];
  }
  try {
    return parseHidden(localStorage.getItem(STORAGE_KEY));
  } catch {
    return [];
  }
}

/** Remembers the list. Failing to is not worth surfacing. */
export function saveHidden(ids: string[]): void {
  if (typeof localStorage === "undefined") {
    return;
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // Remembering is a convenience.
  }
}
