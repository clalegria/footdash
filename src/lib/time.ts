/**
 * Display of kick-off times. Everything stored is a UTC ISO string; it becomes
 * Madeira local time only here, at the edge of the UI.
 */
import { TZDate } from "@date-fns/tz";
import { format } from "date-fns";
import { pt } from "date-fns/locale";

/** The owner's zone. Always the same offset as Lisbon (UTC+0 winter, UTC+1 summer). */
export const DISPLAY_TIME_ZONE = "Atlantic/Madeira";

/** "sáb 21 nov": Portuguese short weekday, day, short month, in Madeira time. */
export function formatMatchDay(kickoffUtc: string): string {
  return format(new TZDate(kickoffUtc, DISPLAY_TIME_ZONE), "EEE d MMM", { locale: pt });
}

/** "20:45": 24-hour kick-off time in Madeira time. */
export function formatKickoffTime(kickoffUtc: string): string {
  return format(new TZDate(kickoffUtc, DISPLAY_TIME_ZONE), "HH:mm");
}
