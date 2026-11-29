/**
 * How many columns the dashboard draws, chosen per computer on the settings page: table
 * columns in the top half, day columns in the calendar below.
 *
 * The defaults are what the dashboard always had (7 and 7), so nothing changes until the
 * owner picks something else. Table columns beyond the setting overflow from main into the
 * secondary view; see `splitForView` in `tablesView.ts`.
 */

export const TOP_COLUMNS_MIN = 3;
export const TOP_COLUMNS_MAX = 8;
export const DEFAULT_TOP_COLUMNS = 7;

export const CALENDAR_DAYS_MIN = 3;
export const CALENDAR_DAYS_MAX = 9;
export const DEFAULT_CALENDAR_DAYS = 7;

/** Where the choices are remembered between visits. */
const TOP_COLUMNS_KEY = "footdash.topColumns";
const CALENDAR_DAYS_KEY = "footdash.calendarDays";

/** An integer within [min, max], else the fallback. */
function parseCount(raw: string | null, min: number, max: number, fallback: number): number {
  if (raw === null || raw.trim() === "") {
    return fallback;
  }
  const value = Number(raw);
  if (!Number.isInteger(value) || value < min || value > max) {
    return fallback;
  }
  return value;
}

/** Reads a stored column count: anything but an integer within range falls back to 7. */
export function parseTopColumns(raw: string | null): number {
  return parseCount(raw, TOP_COLUMNS_MIN, TOP_COLUMNS_MAX, DEFAULT_TOP_COLUMNS);
}

/** Reads a stored day count: anything but an integer within range falls back to 7. */
export function parseCalendarDays(raw: string | null): number {
  return parseCount(raw, CALENDAR_DAYS_MIN, CALENDAR_DAYS_MAX, DEFAULT_CALENDAR_DAYS);
}

/** The table columns to start with; storage can throw (private mode), so it is wrapped. */
export function readTopColumns(): number {
  if (typeof localStorage === "undefined") {
    return DEFAULT_TOP_COLUMNS;
  }
  try {
    return parseTopColumns(localStorage.getItem(TOP_COLUMNS_KEY));
  } catch {
    return DEFAULT_TOP_COLUMNS;
  }
}

/** Remembers the table columns. Failing to is not worth surfacing. */
export function saveTopColumns(columns: number): void {
  if (typeof localStorage === "undefined") {
    return;
  }
  try {
    localStorage.setItem(TOP_COLUMNS_KEY, String(columns));
  } catch {
    // Remembering is a convenience.
  }
}

/** The calendar days to start with; storage can throw (private mode), so it is wrapped. */
export function readCalendarDays(): number {
  if (typeof localStorage === "undefined") {
    return DEFAULT_CALENDAR_DAYS;
  }
  try {
    return parseCalendarDays(localStorage.getItem(CALENDAR_DAYS_KEY));
  } catch {
    return DEFAULT_CALENDAR_DAYS;
  }
}

/** Remembers the calendar days. */
export function saveCalendarDays(days: number): void {
  if (typeof localStorage === "undefined") {
    return;
  }
  try {
    localStorage.setItem(CALENDAR_DAYS_KEY, String(days));
  } catch {
    // Remembering is a convenience.
  }
}

/** Days before and after today for a window of `days` columns; the extra day goes to the future. */
export function daysAround(days: number): { before: number; after: number } {
  const before = Math.floor((days - 1) / 2);
  return { before, after: days - 1 - before };
}
