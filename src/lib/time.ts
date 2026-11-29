/**
 * Display of kick-off times. Everything stored is a UTC ISO string; it becomes
 * Madeira local time only here, at the edge of the UI.
 */
import { TZDate } from "@date-fns/tz";
import { addDays, format } from "date-fns";
import { enGB, pt } from "date-fns/locale";

/** The owner's zone. Always the same offset as Lisbon (UTC+0 winter, UTC+1 summer). */
export const DISPLAY_TIME_ZONE = "Atlantic/Madeira";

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

/** "Sáb 21 Nov" (pt) or "Sat 21 Nov" (en): short weekday, day, short month, Madeira time. */
export function formatMatchDay(kickoffUtc: string, lang: TimeLang = "pt"): string {
  return capitalizeWords(
    format(new TZDate(kickoffUtc, DISPLAY_TIME_ZONE), "EEE d MMM", { locale: localeFor(lang) }),
  );
}

/** "Sáb 21 Nov, 14:05" / "Sat 21 Nov, 14:05": day and 24-hour time in Madeira time. */
export function formatUpdated(utc: string, lang: TimeLang = "pt"): string {
  return capitalizeWords(
    format(new TZDate(utc, DISPLAY_TIME_ZONE), "EEE d MMM, HH:mm", { locale: localeFor(lang) }),
  );
}

/** "15:17": 24-hour time in Madeira time, for when the data was last checked. */
export function formatCheckTime(utc: string): string {
  return format(new TZDate(utc, DISPLAY_TIME_ZONE), "HH:mm");
}

/** "20:45": 24-hour kick-off time in Madeira time. */
export function formatKickoffTime(kickoffUtc: string): string {
  return format(new TZDate(kickoffUtc, DISPLAY_TIME_ZONE), "HH:mm");
}

/** "2026-11-21": the Madeira calendar day a UTC instant falls on. */
export function madeiraDayKey(utc: string | Date): string {
  return format(new TZDate(new Date(utc).getTime(), DISPLAY_TIME_ZONE), "yyyy-MM-dd");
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
  const today = new TZDate(new Date(now).getTime(), DISPLAY_TIME_ZONE);
  const days: CalendarDay[] = [];
  for (let offset = -before + shift; offset <= after + shift; offset++) {
    days.push({ key: format(addDays(today, offset), "yyyy-MM-dd"), offset });
  }
  return days;
}

/** "Sáb 21 Nov" / "Sat 21 Nov" for a day key from `calendarDays`. */
export function formatDayKey(key: string, lang: TimeLang = "pt"): string {
  const [year, month, day] = key.split("-").map(Number);
  // Built at noon in the machine's own zone: the date parts then print back unchanged.
  const date = new Date(year ?? 1970, (month ?? 1) - 1, day ?? 1, 12);
  return capitalizeWords(format(date, "EEE d MMM", { locale: localeFor(lang) }));
}

/** "29 November 2026" (en) or "29 de novembro de 2026" (pt) for a day key. */
export function formatLongDay(key: string, lang: TimeLang = "pt"): string {
  const [year, month, day] = key.split("-").map(Number);
  // Built at noon in the machine's own zone: the date parts then print back unchanged.
  const date = new Date(year ?? 1970, (month ?? 1) - 1, day ?? 1, 12);
  const pattern = lang === "pt" ? "d 'de' MMMM 'de' yyyy" : "d MMMM yyyy";
  return format(date, pattern, { locale: localeFor(lang) });
}
