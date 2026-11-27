/**
 * Pure layout logic for the dashboard: which table rows to show, how matches fall
 * into the calendar's days, and the wording of data freshness. No React here.
 */
import type { Highlight, Match, Phase, SourceStatus, StandingRow, TvInfo } from "../model.js";
import { DICTIONARY, type Lang } from "./i18n.js";
import { calendarDays, madeiraDayKey } from "./time.js";

// ── Tables ──

export type TableLine = { row: StandingRow; cutAfter: boolean };

/**
 * The lines to draw for one competition's table: every row, sorted by position.
 * `cutAfter` marks the row a hairline goes under. A long table (the Champions League)
 * scrolls inside its box instead of collapsing; see `.tbl-scroll` in index.css.
 */
export function pickTableLines(rows: StandingRow[], cutLines: number[]): TableLine[] {
  const sorted = [...rows].sort((a, b) => a.position - b.position);
  return sorted.map((row) => ({ row, cutAfter: cutLines.includes(row.position) }));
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

// ── Goals ──

/** One row of a match's goal detail, ready to show. */
export type GoalLine = {
  minute: string;
  side: "home" | "away";
  /** Scorer surname plus a tag for an own goal or a penalty, e.g. "Salah (g.p.)". */
  scorer: string;
  /** Assist surname, when the provider gave one. */
  assist?: string;
};

/** The goal rows of a match, in match order; empty when there are no goals. */
export function goalLines(match: Match, lang: Lang): GoalLine[] {
  const t = DICTIONARY[lang];
  return (match.goals ?? []).map((goal) => {
    let scorer = surname(goal.scorer);
    if (goal.ownGoal) {
      scorer = `${scorer} ${t.ownGoalTag}`;
    } else if (goal.penalty) {
      scorer = `${scorer} ${t.penaltyTag}`;
    }
    const line: GoalLine = { minute: goal.minute, side: goal.side, scorer };
    if (goal.assist !== undefined && goal.assist !== "") {
      line.assist = surname(goal.assist);
    }
    return line;
  });
}

/** A finished match with at least one goal has detail to open. */
export function hasGoalDetail(match: Match): boolean {
  return match.status === "FINISHED" && (match.goals?.length ?? 0) > 0;
}

/** Open when the global state says so, unless this match was flipped on its own. */
export function isGoalDetailOpen(
  matchId: string,
  allOpen: boolean,
  flipped: ReadonlySet<string>,
): boolean {
  return allOpen !== flipped.has(matchId);
}

// ── TV ──

/** Channels are listed on a line for matches still to be played (or off), not for results. */
export function showsTvSlot(match: Match): boolean {
  return match.status !== "FINISHED" && match.status !== "CANCELLED";
}

/** The highlight to link on a result; none for a match that is not finished. */
export function highlightOf(match: Match): Highlight | undefined {
  return match.status === "FINISHED" ? match.highlight : undefined;
}

/** A match still to be played with any channel known has a TV panel to open. */
export function hasTvDetail(match: Match): boolean {
  return showsTvSlot(match) && (match.tvPt !== undefined || (match.tvAbroad?.length ?? 0) > 0);
}

/**
 * Whether a match's detail is open. A TV panel opens only by its own click, so the
 * "all goals" toggle does not touch it; goal detail follows `isGoalDetailOpen`.
 */
export function isMatchDetailOpen(
  match: Match,
  allGoalsOpen: boolean,
  flipped: ReadonlySet<string>,
): boolean {
  if (hasTvDetail(match)) {
    return flipped.has(match.id);
  }
  return isGoalDetailOpen(match.id, allGoalsOpen, flipped);
}

/** "Sport TV / DAZN": the channels of one country on one line. */
export function channelsText(info: TvInfo): string {
  return info.channels.join(" / ");
}

/** An all-caps word ("TV") stays whole; any other gives its first letter, upper-cased. */
function initial(word: string): string {
  return word.length > 1 && word === word.toUpperCase() ? word : word.charAt(0).toUpperCase();
}

/**
 * The line's short form: the first channel as initials ("Sport TV" gives "STV"), "+" if more.
 * DAZN and Sport TV together (the shared UEFA competitions) give "D/S".
 */
export function shortChannels(info: TvInfo): string {
  const first = info.channels[0] ?? "";
  const words = first.trim().split(/\s+/);
  const short = words.length > 1 ? words.map(initial).join("") : first;
  const shared =
    info.channels.length === 2 &&
    info.channels.includes("DAZN") &&
    info.channels.includes("Sport TV");
  if (shared) return "D/S";
  return info.channels.length > 1 ? `${short}+` : short;
}

/** The hover text of the line's TV slot: one country per line, "likely" entries marked. */
export function tvTitle(match: Match, lang: Lang): string {
  const t = DICTIONARY[lang];
  const mark = (info: TvInfo): string =>
    info.confidence === "likely" ? `${channelsText(info)} (${t.tvLikely})` : channelsText(info);
  const lines = [`${t.tvCountry.pt}: ${match.tvPt === undefined ? "—" : mark(match.tvPt)}`];
  for (const abroad of match.tvAbroad ?? []) {
    lines.push(`${t.tvCountry[abroad.country]}: ${mark(abroad)}`);
  }
  return lines.join("\n");
}

// ── Calendar ──

export type DayBucket = {
  /** Madeira calendar day, "yyyy-MM-dd". */
  key: string;
  isToday: boolean;
  /** A day before today. */
  isPast: boolean;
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

/**
 * Splits matches into the calendar's days (today minus 3 to plus 3) in Madeira time.
 * `shift` slides the window; today, past and the "now" marker still follow the real date.
 */
export function bucketMatches(
  matches: Match[],
  now: string | Date,
  before = 3,
  after = 3,
  shift = 0,
): DayBucket[] {
  const nowMs = new Date(now).getTime();
  const buckets: DayBucket[] = calendarDays(now, before, after, shift).map((day) => ({
    key: day.key,
    isToday: day.offset === 0,
    isPast: day.offset < 0,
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

/** The first and last Madeira day ("yyyy-MM-dd") that any match falls on. */
export type DayRange = { first: string; last: string };

/** The days the snapshot has data for; null when there are no matches. */
export function matchDayRange(matches: Match[]): DayRange | null {
  let first: string | null = null;
  let last: string | null = null;
  for (const match of matches) {
    const key = madeiraDayKey(match.kickoffUtc);
    if (first === null || key < first) first = key;
    if (last === null || key > last) last = key;
  }
  return first === null || last === null ? null : { first, last };
}

/**
 * Whether the window can move one day earlier or later: not once its edge day already
 * reaches the snapshot's first or last day. Day keys sort as text.
 */
export function canShiftWindow(
  buckets: DayBucket[],
  range: DayRange | null,
  direction: "earlier" | "later",
): boolean {
  if (range === null) {
    return false;
  }
  if (direction === "earlier") {
    const edge = buckets[0]?.key;
    return edge !== undefined && edge > range.first;
  }
  const edge = buckets[buckets.length - 1]?.key;
  return edge !== undefined && edge < range.last;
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

// ── Interest ──

/** How much a match matters to the owner, 0 (none) to 4 (two main teams). */
export type Interest = 0 | 1 | 2 | 3 | 4;

/** Competitions whose semi-finals and final are main matches, whoever plays. Hardcoded for now; to become a setting. */
export const BIG_KNOCKOUT_COMPETITIONS = ["libertadores", "europa-league", "conference-league"];

/** Ids of the matches in the semi-final and final phases of BIG_KNOCKOUT_COMPETITIONS. */
export function bigMatchIds(phases: Phase[]): Set<string> {
  const ids = new Set<string>();
  for (const phase of phases) {
    if (phase.stage === undefined || !BIG_KNOCKOUT_COMPETITIONS.includes(phase.competitionId)) {
      continue;
    }
    for (const match of phase.matches) ids.add(match.id);
  }
  return ids;
}

/**
 * Each side scores 2 if its team is a main-interest team, 1 if secondary, else 0;
 * the match gets the sum:
 *   4 main v main        3 main v secondary      2 main v other
 *   2 secondary v secondary   1 secondary v other   0 other v other
 * A match in `big` (a semi-final or final of a big knockout) counts at least 2, as if a
 * main team played.
 */
export function matchInterest(
  match: Match,
  main: Set<string>,
  secondary: Set<string>,
  big: Set<string> = new Set(),
): Interest {
  const score = (teamId: string): number => (main.has(teamId) ? 2 : secondary.has(teamId) ? 1 : 0);
  const total = Math.max(score(match.home.id) + score(match.away.id), big.has(match.id) ? 2 : 0);
  switch (total) {
    case 4:
      return 4;
    case 3:
      return 3;
    case 2:
      return 2;
    case 1:
      return 1;
    default:
      return 0;
  }
}

/**
 * A copy of the matches, highest interest first; equal interest keeps the given order
 * (the sort is stable), so a day already in kick-off order stays in it within a level.
 */
export function sortByInterest(
  matches: Match[],
  main: Set<string>,
  secondary: Set<string>,
  big: Set<string> = new Set(),
): Match[] {
  return [...matches].sort(
    (a, b) => matchInterest(b, main, secondary, big) - matchInterest(a, main, secondary, big),
  );
}

export type InterestFilter = "all" | "main" | "mainSecondary";

/** Whether the calendar shows this match under the chosen interest filter. */
export function passesInterestFilter(
  match: Match,
  filter: InterestFilter,
  main: Set<string>,
  secondary: Set<string>,
  big: Set<string> = new Set(),
): boolean {
  if (filter === "all" || big.has(match.id)) {
    return true;
  }
  const ids = [match.home.id, match.away.id];
  if (filter === "main") {
    return ids.some((id) => main.has(id));
  }
  return ids.some((id) => main.has(id) || secondary.has(id));
}

/**
 * Every match a team plays, home or away, in the order given. Used when a team is chosen
 * in a table: it ignores the interest filter and the secondary-view rule.
 */
export function teamMatches(matches: Match[], teamId: string): Match[] {
  return matches.filter((m) => m.home.id === teamId || m.away.id === teamId);
}
