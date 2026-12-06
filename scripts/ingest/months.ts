/**
 * Which ESPN scoreboard months to fetch. The scoreboard only takes whole months
 * (`?dates=YYYYMM`), and the "form" column needs the last five results, so we go
 * back to the start of the season. Pure: "now" is always passed in.
 */
import { monthsCovering, windowAround } from "../probe/window.js";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Never go back more than a year, even if ESPN reports an old season (an idle league). */
export const MAX_MONTHS = 12;

/** "YYYYMM" (UTC) of a moment, the format ESPN's scoreboard takes. */
export function monthOf(date: Date): string {
  return `${date.getUTCFullYear()}${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

/**
 * Every month from the season's start up to the month containing now + futureDays,
 * oldest first, at most MAX_MONTHS of them (the latest ones).
 */
export function monthsToFetch(seasonStartUtc: string, now: Date, futureDays: number): string[] {
  const end = new Date(now.getTime() + futureDays * DAY_MS);
  const months = monthsCovering({ from: new Date(seasonStartUtc), to: end });
  // A season that starts after the end of the window: just the last month.
  if (months.length === 0) return [monthOf(end)];
  return months.slice(-MAX_MONTHS);
}

/**
 * The months a Tier C cup fetches (no form to compute): the window's months, or, while the
 * snapshot has no phases for it yet (`fullHistory`), every month from the season's start
 * so its earlier rounds are found. Once it has phases the carried-over matches cover those.
 */
export function cupMonths(
  seasonStartUtc: string,
  now: Date,
  pastDays: number,
  futureDays: number,
  fullHistory: boolean,
): string[] {
  if (fullHistory) return monthsToFetch(seasonStartUtc, now, futureDays);
  return monthsCovering(windowAround(now, pastDays, futureDays));
}

/**
 * The months of a qualifying competition to fetch: from its season's start to the earlier of
 * now + futureDays and the end of its calendar (null = no calendar, so only the former).
 */
export function qualifyingMonths(
  seasonStartUtc: string,
  calendarEndUtc: string | null,
  now: Date,
  futureDays: number,
): string[] {
  const windowEnd = now.getTime() + futureDays * DAY_MS;
  const calendarEnd = calendarEndUtc === null ? windowEnd : Date.parse(calendarEndUtc);
  const end = Number.isNaN(calendarEnd) ? windowEnd : Math.min(windowEnd, calendarEnd);
  return monthsToFetch(seasonStartUtc, new Date(end), 0);
}
