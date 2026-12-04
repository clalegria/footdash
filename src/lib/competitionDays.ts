import type { Match } from "../model.js";
import type { DayBucket } from "./dashboard.js";
import { madeiraDayKey } from "./time.js";

/**
 * One competition's matches grouped by Madeira day, oldest day first, each day in kick-off
 * order. Only days that have matches. Today gets the calendar's "now" marker position.
 */
export function competitionDays(matches: Match[], now: Date): DayBucket[] {
  const todayKey = madeiraDayKey(now);
  const nowMs = now.getTime();
  const sorted = [...matches].sort(
    (a, b) => a.kickoffUtc.localeCompare(b.kickoffUtc) || a.id.localeCompare(b.id),
  );
  const days: DayBucket[] = [];
  for (const match of sorted) {
    const key = madeiraDayKey(match.kickoffUtc);
    let day = days[days.length - 1];
    if (day === undefined || day.key !== key) {
      day = { key, isToday: key === todayKey, isPast: key < todayKey, matches: [], nowIndex: null };
      days.push(day);
    }
    day.matches.push(match);
  }
  for (const day of days) {
    if (day.isToday) {
      day.nowIndex = day.matches.filter((m) => new Date(m.kickoffUtc).getTime() < nowMs).length;
    }
  }
  return days;
}
