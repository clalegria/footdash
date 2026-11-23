import type { InterestFilter } from "./dashboard.js";

/** Which interest filter the calendar uses, remembered between visits. */
const STORAGE_KEY = "footdash.interestFilter";

/** Reads the stored value; anything unknown gives "all". */
export function parseInterestFilter(raw: string | null): InterestFilter {
  if (raw === "main" || raw === "mainSecondary") {
    return raw;
  }
  return "all";
}

/** The filter to start with; storage can throw (private mode), so it is wrapped. */
export function readInterestFilter(): InterestFilter {
  if (typeof localStorage === "undefined") {
    return "all";
  }
  try {
    return parseInterestFilter(localStorage.getItem(STORAGE_KEY));
  } catch {
    return "all";
  }
}

/** Remembers the filter. Failing to is not worth surfacing. */
export function saveInterestFilter(filter: InterestFilter): void {
  if (typeof localStorage === "undefined") {
    return;
  }
  try {
    localStorage.setItem(STORAGE_KEY, filter);
  } catch {
    // Remembering is a convenience.
  }
}
