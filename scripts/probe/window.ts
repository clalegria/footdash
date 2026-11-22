/**
 * Date helpers for the probe's window (today − past … today + future days).
 * Pure: "today" is always passed in, never read from the clock here.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

export type DateWindow = { from: Date; to: Date };

export function windowAround(today: Date, pastDays: number, futureDays: number): DateWindow {
  return {
    from: new Date(today.getTime() - pastDays * DAY_MS),
    to: new Date(today.getTime() + futureDays * DAY_MS),
  };
}

export function isInWindow(isoDate: string, window: DateWindow): boolean {
  const time = Date.parse(isoDate);
  return time >= window.from.getTime() && time <= window.to.getTime();
}

/** "2026-11-21" (UTC), the format football-data.org and API-Football take. */
export function isoDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/**
 * Every month the window touches, as "YYYYMM" (UTC). ESPN's scoreboard rejects
 * day ranges ("20261114-20261128" → 400) but accepts a whole month ("202611").
 */
export function monthsCovering(window: DateWindow): string[] {
  const months: string[] = [];
  let year = window.from.getUTCFullYear();
  let month = window.from.getUTCMonth();
  const lastYear = window.to.getUTCFullYear();
  const lastMonth = window.to.getUTCMonth();
  while (year < lastYear || (year === lastYear && month <= lastMonth)) {
    months.push(`${year}${String(month + 1).padStart(2, "0")}`);
    month += 1;
    if (month === 12) {
      month = 0;
      year += 1;
    }
  }
  return months;
}
