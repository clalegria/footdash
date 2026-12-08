/**
 * Display of kick-off times. Everything stored is a UTC ISO string; it becomes
 * Madeira local time only here, at the edge of the UI.
 */
import { addDays, differenceInCalendarDays, format } from "date-fns";
import { enGB, pt } from "date-fns/locale";

/** The owner's zone. Always the same offset as Lisbon (UTC+0 winter, UTC+1 summer). */
export const DISPLAY_TIME_ZONE = "Atlantic/Madeira";

// Reads an instant's Madeira wall clock. Plain Intl, because @date-fns/tz needs
// `timeZoneName: "longOffset"`, which Chrome before 95 (an LG webOS 22 TV) lacks.
const madeiraParts = new Intl.DateTimeFormat("en-GB", {
  timeZone: DISPLAY_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

/**
 * A Date whose machine-local fields (year to second) equal Madeira's wall clock at that
 * instant, so date-fns `format` prints Madeira time. Only for formatting: the instant
 * it stands for is not the original one.
 */
function madeiraWallClock(utc: string | number | Date): Date {
  const parts: Record<string, number> = {};
  for (const part of madeiraParts.formatToParts(new Date(utc))) {
    parts[part.type] = Number(part.value);
  }
  return new Date(
    parts.year ?? 1970,
    (parts.month ?? 1) - 1,
    parts.day ?? 1,
    parts.hour ?? 0,
    parts.minute ?? 0,
    parts.second ?? 0,
  );
}

/** The two display languages. Kept here so this file needs nothing from the UI. */
export type TimeLang = "pt" | "en";

function localeFor(lang: TimeLang) {
  return lang === "pt" ? pt : enGB;
}

/** Capital first letter on each word, as English already prints them: "sáb 21 nov" → "Sáb 21 Nov". */
function capitalizeWords(text: string): string {
  return text.replace(
    /(^|\s)(\p{L})/gu,
    (_match, space: string, letter: string) => space + letter.toUpperCase(),
  );
}

/** A day further than this from today (either way) is shown with its year. */
const YEAR_SHOWN_AFTER_DAYS = 180;

/** "EEE d MMM", plus the year when `day` is more than 180 calendar days from `now`'s Madeira day. */
function formatDay(day: Date, now: Date, lang: TimeLang): string {
  const far =
    Math.abs(differenceInCalendarDays(day, madeiraWallClock(now))) > YEAR_SHOWN_AFTER_DAYS;
  return capitalizeWords(
    format(day, far ? "EEE d MMM yyyy" : "EEE d MMM", { locale: localeFor(lang) }),
  );
}

/**
 * "Sáb 21 Nov" (pt) or "Sat 21 Nov" (en): short weekday, day, short month, Madeira time.
 * More than 180 days from `now` it adds the year: "Sáb 21 Nov 2023".
 */
export function formatMatchDay(kickoffUtc: string, now: Date, lang: TimeLang = "pt"): string {
  return formatDay(madeiraWallClock(kickoffUtc), now, lang);
}

/** "Set 2027" (pt) or "Sep 2027" (en): short month and year, Madeira time. */
export function formatMonthYear(utc: string, lang: TimeLang = "pt"): string {
  return capitalizeWords(format(madeiraWallClock(utc), "MMM yyyy", { locale: localeFor(lang) }));
}

/** "Sáb 21 Nov, 14:05" / "Sat 21 Nov, 14:05": day and 24-hour time in Madeira time. */
export function formatUpdated(utc: string, lang: TimeLang = "pt"): string {
  return capitalizeWords(
    format(madeiraWallClock(utc), "EEE d MMM, HH:mm", { locale: localeFor(lang) }),
  );
}

/**
 * How long ago something was published: "há 12 min" / "12 min ago" under an hour, "há 3 h"
 * under a day, else the short date ("Sáb 21 Nov"). A time ahead of `now` counts as 0 min.
 */
export function formatAge(utc: string, now: Date, lang: TimeLang = "pt"): string {
  const minutes = Math.max(0, Math.floor((now.getTime() - new Date(utc).getTime()) / 60000));
  if (minutes < 60) {
    return lang === "pt" ? `há ${minutes} min` : `${minutes} min ago`;
  }
  if (minutes < 24 * 60) {
    const hours = Math.floor(minutes / 60);
    return lang === "pt" ? `há ${hours} h` : `${hours} h ago`;
  }
  return formatMatchDay(utc, now, lang);
}

/** "12:04" under an hour, "1:02:03" from an hour on; a podcast's or video's length. */
export function formatDuration(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = String(seconds % 60).padStart(2, "0");
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, "0")}:${rest}`;
  }
  return `${minutes}:${rest}`;
}

/** "15:17": 24-hour time in Madeira time, for when the data was last checked. */
export function formatCheckTime(utc: string): string {
  return format(madeiraWallClock(utc), "HH:mm");
}

/** "20:45": 24-hour kick-off time in Madeira time. */
export function formatKickoffTime(kickoffUtc: string): string {
  return format(madeiraWallClock(kickoffUtc), "HH:mm");
}

/** "2026-11-21": the Madeira calendar day a UTC instant falls on. */
export function madeiraDayKey(utc: string | Date): string {
  return format(madeiraWallClock(utc), "yyyy-MM-dd");
}

/** One day column of the calendar. */
export type CalendarDay = {
  /** Madeira calendar day, "yyyy-MM-dd". */
  key: string;
  /** Days from the real today: -3 for three days ago, 0 for today, +3 for three days ahead. */
  offset: number;
};

/**
 * The calendar's day list around `now`: `before` days ago up to `after` days ahead,
 * by Madeira calendar day (so a day is never 23 or 25 hours wide at a DST change).
 * `shift` slides the whole window by that many days; `offset` stays relative to the real
 * today, so offset 0 is today (when it is in the window) whatever the shift.
 */
export function calendarDays(now: string | Date, before = 3, after = 3, shift = 0): CalendarDay[] {
  // Noon of the Madeira day, so adding days can never land in the machine's own DST gap.
  const wall = madeiraWallClock(now);
  const today = new Date(wall.getFullYear(), wall.getMonth(), wall.getDate(), 12);
  const days: CalendarDay[] = [];
  for (let offset = -before + shift; offset <= after + shift; offset++) {
    days.push({ key: format(addDays(today, offset), "yyyy-MM-dd"), offset });
  }
  return days;
}

/** "Sáb 21 Nov" / "Sat 21 Nov" for a day key from `calendarDays`; with the year when over 180 days from `now`. */
export function formatDayKey(key: string, now: Date, lang: TimeLang = "pt"): string {
  const [year, month, day] = key.split("-").map(Number);
  // Built at noon in the machine's own zone: the date parts then print back unchanged.
  const date = new Date(year ?? 1970, (month ?? 1) - 1, day ?? 1, 12);
  return formatDay(date, now, lang);
}

/** "29 November 2026" (en) or "29 de novembro de 2026" (pt) for a day key. */
export function formatLongDay(key: string, lang: TimeLang = "pt"): string {
  const [year, month, day] = key.split("-").map(Number);
  // Built at noon in the machine's own zone: the date parts then print back unchanged.
  const date = new Date(year ?? 1970, (month ?? 1) - 1, day ?? 1, 12);
  const pattern = lang === "pt" ? "d 'de' MMMM 'de' yyyy" : "d MMMM yyyy";
  return format(date, pattern, { locale: localeFor(lang) });
}
