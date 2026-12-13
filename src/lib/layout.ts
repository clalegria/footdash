/**
 * How many columns the dashboard draws, worked out from the screen width: table columns in
 * the top half, day columns in the calendar below. Nothing is stored; there are no settings.
 *
 * The reference is a 1440p screen (2560px at zoom 1): 7 days, room for 8 tables. Zoom is the density
 * knob: the width is measured in CSS pixels, so zooming out fits more columns.
 */

/** Below this is the phone layout (useIsPhone, index.css), which keeps 7 and 7. */
export const DESKTOP_MIN_WIDTH = 560;

/**
 * Width of a table column and of a calendar day in CSS px: low enough for 5 on a 1080p
 * laptop at 125% Windows scaling (1536px), which makes 2560px fit 8 (days stop at 7).
 */
export const MIN_COLUMN_WIDTH = 280;
/** Without the form column (detailed columns off): low enough for 7 at 1536px, no sideways scroll. */
export const MIN_COLUMN_WIDTH_SIMPLE = 200;
export const MIN_DAY_WIDTH = 280;

/** The gaps between them: `.leagues` has 8px, `.days` 4px. */
export const COLUMN_GAP = 8;
export const DAY_GAP = 4;

/** What the band and the calendar do not get of the width: 2 x 16px padding, 28px rail, 8px gap. */
export const PAGE_CHROME_WIDTH = 68;

/** The calendar shows between these many days. */
export const CALENDAR_DAYS_MIN = 3;
export const CALENDAR_DAYS_MAX = 7;

/** What narrow screens and the phone get, as before. */
export const DEFAULT_TOP_COLUMNS = 7;
export const DEFAULT_CALENDAR_DAYS = 7;

export type FitLayout = {
  topColumns: number;
  calendarDays: number;
};

/** How many items of `minWidth` with `gap` between them fit in `available`; at least 1. */
export function fitCount(available: number, minWidth: number, gap: number): number {
  return Math.max(1, Math.floor((available + gap) / (minWidth + gap)));
}

/** The columns and days for a viewport width (px) at a zoom factor. */
export function fitLayout(viewportWidth: number, zoom: number, detailed = true): FitLayout {
  if (viewportWidth < DESKTOP_MIN_WIDTH) {
    return { topColumns: DEFAULT_TOP_COLUMNS, calendarDays: DEFAULT_CALENDAR_DAYS };
  }
  const available = viewportWidth / zoom - PAGE_CHROME_WIDTH;
  const days = fitCount(available, MIN_DAY_WIDTH, DAY_GAP);
  return {
    topColumns: fitCount(
      available,
      detailed ? MIN_COLUMN_WIDTH : MIN_COLUMN_WIDTH_SIMPLE,
      COLUMN_GAP,
    ),
    calendarDays: Math.min(CALENDAR_DAYS_MAX, Math.max(CALENDAR_DAYS_MIN, days)),
  };
}

/** Days before and after today for a window of `days` columns; the extra day goes to the future. */
export function daysAround(days: number): { before: number; after: number } {
  const before = Math.floor((days - 1) / 2);
  return { before, after: days - 1 - before };
}
