/** Whether the owner chose the short tables (matches mode), remembered between visits. */
const STORAGE_KEY = "footdash.compactTables";

/** Reads the stored flag; only the exact text "true" turns it on. */
export function parseCompact(raw: string | null): boolean {
  return raw === "true";
}

/** The mode to start with; storage can throw (private mode), so it is wrapped. */
export function readCompact(): boolean {
  if (typeof localStorage === "undefined") {
    return false;
  }
  try {
    return parseCompact(localStorage.getItem(STORAGE_KEY));
  } catch {
    return false;
  }
}

/** Remembers the mode. Failing to is not worth surfacing. */
export function saveCompact(value: boolean): void {
  if (typeof localStorage === "undefined") {
    return;
  }
  try {
    localStorage.setItem(STORAGE_KEY, value ? "true" : "false");
  } catch {
    // Remembering is a convenience.
  }
}
