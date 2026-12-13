import { clampShare } from "./splitShare.js";

/** The tables' share the owner dragged to, remembered between visits; no key means never dragged. */
const STORAGE_KEY = "footdash.tablesSplit";

/** Reads a stored share: a number is clamped to 0 to 1, anything else is null (the default layout). */
export function parseShare(raw: string | null): number | null {
  if (raw === null || raw.trim() === "") {
    return null;
  }
  const value = Number(raw);
  if (!Number.isFinite(value)) {
    return null;
  }
  return clampShare(value);
}

/** The share to start with; storage can throw (private mode), so it is wrapped. */
export function readShare(): number | null {
  if (typeof localStorage === "undefined") {
    return null;
  }
  try {
    return parseShare(localStorage.getItem(STORAGE_KEY));
  } catch {
    return null;
  }
}

/** Remembers the share; null forgets it (back to the default layout). Failing to is not worth surfacing. */
export function saveShare(value: number | null): void {
  if (typeof localStorage === "undefined") {
    return;
  }
  try {
    if (value === null) {
      localStorage.removeItem(STORAGE_KEY);
    } else {
      localStorage.setItem(STORAGE_KEY, String(clampShare(value)));
    }
  } catch {
    // Remembering is a convenience.
  }
}
