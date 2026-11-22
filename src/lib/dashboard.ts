/**
 * Pure layout logic for the dashboard: which table rows to show, how matches fall
 * into the calendar's days, and the wording of data freshness. No React here.
 */
import type { Match, SourceStatus, StandingRow } from "../model.js";
import { DICTIONARY, type Lang } from "./i18n.js";
import { calendarDays, madeiraDayKey } from "./time.js";

// ── Tables ──

/** A table longer than this collapses its middle (the Champions League, 36 rows). */
export const LONG_TABLE_ROWS = 20;

export type TableLine =
  | { kind: "row"; row: StandingRow; cutAfter: boolean }
  | { kind: "gap"; from: number; to: number };

/**
 * The lines to draw for one competition's table.
 *
 * A short table (or one with fewer than 2 cut lines) is shown whole. A long one
 * shows ranks 1..(first cut + 4), one gap line, then (second cut - 2)..(second cut + 3),
 * so both cut lines stay visible. `cutAfter` marks the row a hairline goes under.
 */
export function pickTableLines(rows: StandingRow[], cutLines: number[]): TableLine[] {
  const sorted = [...rows].sort((a, b) => a.position - b.position);
  const first = cutLines[0];
  const second = cutLines[1];
  const collapse = sorted.length > LONG_TABLE_ROWS && first !== undefined && second !== undefined;

  const topEnd = first === undefined ? 0 : first + 4;
  const bottomStart = second === undefined ? 0 : second - 2;
  const bottomEnd = second === undefined ? 0 : second + 3;

  const lines: TableLine[] = [];
  let gapAdded = false;
  for (const row of sorted) {
    const cutAfter = cutLines.includes(row.position);
    if (!collapse) {
      lines.push({ kind: "row", row, cutAfter });
      continue;
    }
    const shown =
      row.position <= topEnd || (row.position >= bottomStart && row.position <= bottomEnd);
    if (shown) {
      lines.push({ kind: "row", row, cutAfter });
    } else if (!gapAdded && row.position > topEnd && row.position < bottomStart) {
      lines.push({ kind: "gap", from: topEnd + 1, to: bottomStart - 1 });
      gapAdded = true;
    }
  }
  return lines;
}

// ── Leaders ──

/** Lower-case words that belong to the surname after them: "De Bruyne", "van Dijk". */
const SURNAME_PARTICLES = [
  "da",
  "das",
  "de",
  "del",
  "della",
  "di",
  "do",
  "dos",
  "van",
  "von",
  "der",
  "den",
  "ten",
  "ter",
  "le",
  "la",
];

/** Words that never stand alone as a surname: "Cristian Cásseres Jr." gives "Cásseres Jr.". */
const SURNAME_SUFFIXES = ["jr", "jr.", "júnior", "junior", "filho", "neto", "ii", "iii"];

/**
 * The surname to show for a player: "Vangelis Pavlidis" gives "Pavlidis",
 * "Kevin De Bruyne" gives "De Bruyne", and a one-word name ("Pepê") stays whole.
 */
export function surname(playerName: string): string {
  const words = playerName.trim().split(/\s+/);
  if (words.length <= 1) {
    return playerName.trim();
  }
  let start = words.length - 1;
  if (SURNAME_SUFFIXES.includes(words[start]?.toLowerCase() ?? "")) {
    start -= 1;
  }
  while (start > 1 && SURNAME_PARTICLES.includes(words[start - 1]?.toLowerCase() ?? "")) {
    start -= 1;
  }
  return words.slice(start).join(" ");
}

// ── Calendar ──

export type DayBucket = {
  /** Madeira calendar day, "yyyy-MM-dd". */
  key: string;
  isToday: boolean;
  /** Sorted by kick-off, then higher importance first, then id. */
  matches: Match[];
  /** Today only: where the "now" marker goes, i.e. how many matches kicked off before now. */
  nowIndex: number | null;
};

function compareMatches(a: Match, b: Match): number {
  if (a.kickoffUtc !== b.kickoffUtc) {
    return a.kickoffUtc < b.kickoffUtc ? -1 : 1;
  }
  if (a.importance !== b.importance) {
    return b.importance - a.importance;
  }
  if (a.id === b.id) {
    return 0;
  }
  return a.id < b.id ? -1 : 1;
}

/** Splits matches into the calendar's days (today minus 3 to plus 3) in Madeira time. */
export function bucketMatches(
  matches: Match[],
  now: string | Date,
  before = 3,
  after = 3,
): DayBucket[] {
  const nowMs = new Date(now).getTime();
  const buckets: DayBucket[] = calendarDays(now, before, after).map((day) => ({
    key: day.key,
    isToday: day.offset === 0,
    matches: [],
    nowIndex: null,
  }));
  for (const match of matches) {
    const key = madeiraDayKey(match.kickoffUtc);
    const bucket = buckets.find((b) => b.key === key);
    if (bucket !== undefined) {
      bucket.matches.push(match);
    }
  }
  for (const bucket of buckets) {
    bucket.matches.sort(compareMatches);
    if (bucket.isToday) {
      bucket.nowIndex = bucket.matches.filter(
        (m) => new Date(m.kickoffUtc).getTime() < nowMs,
      ).length;
    }
  }
  return buckets;
}

// ── Freshness ──

/** Whole minutes from `fromUtc` to `now`, never negative. */
export function ageMinutes(fromUtc: string, now: string | Date): number {
  const diff = new Date(now).getTime() - new Date(fromUtc).getTime();
  return Math.max(0, Math.floor(diff / 60000));
}

/** "35 min", "3 h" or "2 d": the largest sensible unit, rounded down. */
export function formatAge(lang: Lang, minutes: number): string {
  const words = DICTIONARY[lang].age;
  if (minutes < 60) {
    return words.minutes(minutes);
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 48) {
    return words.hours(hours);
  }
  return words.days(Math.floor(hours / 24));
}

/** "atualizado há 3 h" / "updated 3 h ago"; stale: "dados de há 9 h" / "data from 9 h ago". */
export function freshnessText(lang: Lang, stale: boolean, minutes: number): string {
  const words = DICTIONARY[lang];
  const lead = stale ? words.staleLead : words.updated;
  return `${lead} ${words.ago(formatAge(lang, minutes))}`;
}

export type ProviderFreshness = {
  provider: string;
  stale: boolean;
  /** Fresh: since the snapshot was generated. Stale: since the oldest stale lastSuccessUtc. */
  ageMinutes: number;
};

/** One entry per provider, in order of first appearance in `sources`. */
export function providerFreshness(
  sources: SourceStatus[],
  generatedUtc: string,
  now: string | Date,
): ProviderFreshness[] {
  const order: string[] = [];
  for (const source of sources) {
    if (!order.includes(source.provider)) {
      order.push(source.provider);
    }
  }
  return order.map((provider) => {
    const stale = sources.filter((s) => s.provider === provider && s.stale);
    const oldest = stale.reduce<SourceStatus | undefined>(
      (a, b) => (a !== undefined && a.lastSuccessUtc <= b.lastSuccessUtc ? a : b),
      undefined,
    );
    if (oldest === undefined) {
      return { provider, stale: false, ageMinutes: ageMinutes(generatedUtc, now) };
    }
    return { provider, stale: true, ageMinutes: ageMinutes(oldest.lastSuccessUtc, now) };
  });
}
