/**
 * Pure layout logic for the dashboard: which table rows to show, how matches fall
 * into the calendar's days, and the wording of data freshness. No React here.
 */

import type {
  Highlight,
  LiveClock,
  Match,
  RedCard,
  SourceStatus,
  StandingRow,
  TvInfo,
} from "../model.js";
import { DICTIONARY, type Dictionary, type Lang } from "./i18n.js";
import type { RoundMatches } from "./roundTiers.js";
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

/**
 * A player as "K. Mbappé": first initial and surname, so a common surname stays clear.
 * A one-word name ("Pepê") stays whole, and so does one the surname already covers
 * ("Pedro Neto", not "P. Pedro Neto").
 */
export function initialAndSurname(playerName: string): string {
  const words = playerName.trim().split(/\s+/);
  const last = surname(playerName);
  if (words.length <= 1 || last === "" || last === words.join(" ")) {
    return last;
  }
  return `${words[0]?.charAt(0) ?? ""}. ${last}`;
}

// ── Goals ──

/** One row of a match's goal detail, ready to show. */
export type GoalLine = {
  /** "goal" for a goal, "red" for a red card (no assist, and the surname may be empty). */
  kind: "goal" | "red";
  minute: string;
  side: "home" | "away";
  /** Scorer surname plus a tag for an own goal or a penalty, e.g. "Salah (g.p.)"; a red card's player surname. */
  scorer: string;
  /** Assist surname, when the provider gave one. */
  assist?: string;
  /** A goal's score just after it, home first, e.g. "2-1"; none on a red card. */
  score?: string;
  /** Hover text with full names, e.g. "Goal for Benfica (1-0), minute 7, scored by ...". */
  tip: string;
};

/**
 * A minute as a sortable number: "45'" is 45, "45+1'" and "45'+1'" are 45.01, "90'+12'"
 * is 90.12. Unparsable is infinity, so it sorts last.
 */
export function minuteOrder(minute: string): number {
  const found = /^(\d+)'?(?:\+(\d+)'?)?$/.exec(minute.trim());
  if (found === null) return Number.POSITIVE_INFINITY;
  return Number(found[1]) + Number(found[2] ?? "0") / 100;
}

/**
 * The goal and red card rows of a match, merged in match order (a goal comes before a red
 * card in the same minute); empty when there are neither. `teams` names the sides in the
 * hover text; it defaults to the names on the match.
 */
export function goalLines(
  match: Match,
  lang: Lang,
  teams: { home: string; away: string } = { home: match.home.name, away: match.away.name },
): GoalLine[] {
  const t = DICTIONARY[lang];
  // Goals in match order, so the score after each one can be counted as we go.
  const goals = [...(match.goals ?? [])].sort(
    (a, b) => minuteOrder(a.minute) - minuteOrder(b.minute),
  );
  let homeGoals = 0;
  let awayGoals = 0;
  const goalRows = goals.map((goal) => {
    if (goal.side === "home") {
      homeGoals += 1;
    } else {
      awayGoals += 1;
    }
    let scorer = initialAndSurname(goal.scorer);
    if (goal.ownGoal) {
      scorer = `${scorer} ${t.ownGoalTag}`;
    } else if (goal.penalty) {
      scorer = `${scorer} ${t.penaltyTag}`;
    }
    const hasAssist = goal.assist !== undefined && goal.assist !== "";
    const tip = t.goalTip({
      team: teams[goal.side],
      score: `${homeGoals}-${awayGoals}`,
      minute: bareMinute(goal.minute),
      scorer: goal.scorer,
      assist: hasAssist ? goal.assist : undefined,
      ownGoal: goal.ownGoal,
      penalty: goal.penalty,
    });
    const line: GoalLine = {
      kind: "goal",
      minute: goal.minute,
      side: goal.side,
      scorer,
      score: `${homeGoals}-${awayGoals}`,
      tip,
    };
    if (hasAssist && goal.assist !== undefined) {
      line.assist = initialAndSurname(goal.assist);
    }
    return line;
  });
  const redRows = playerRedCards(match).map(
    (card): GoalLine => ({
      kind: "red",
      minute: card.minute,
      side: card.side,
      scorer: initialAndSurname(card.player ?? ""),
      tip: t.redCardTip(card.player ?? "", teams[card.side], bareMinute(card.minute)),
    }),
  );
  // Array.sort is stable, so goals (listed first) stay before reds of the same minute.
  return [...goalRows, ...redRows].sort((a, b) => minuteOrder(a.minute) - minuteOrder(b.minute));
}

/** A minute without its marks, for prose: "45'+1'" gives "45+1". */
function bareMinute(minute: string): string {
  return minute.replaceAll("'", "").trim();
}

// ── Clock status ──

/** How long after kick-off a match still counts as being played: 90 minutes, half-time, stoppage and some spare. */
export const LIVE_WINDOW_MINUTES = 120;

/**
 * The snapshot is refreshed hourly, so a match can kick off while it still says SCHEDULED.
 * Shown as LIVE from kick-off until the window ends, or until the next snapshot says otherwise.
 */
export function withClockStatus(match: Match, now: string | Date): Match {
  if (match.status !== "SCHEDULED") return match;
  const sinceKickoff = new Date(now).getTime() - new Date(match.kickoffUtc).getTime();
  if (sinceKickoff < 0 || sinceKickoff >= LIVE_WINDOW_MINUTES * 60000) return match;
  return { ...match, status: "LIVE" };
}

/** Where each period ends on the clock: 45, 90, then the two halves of extra time. */
const PERIOD_END = [0, 45, 90, 105, 120];
/** Stoppage past this many added minutes is shown as a bare "90+'". */
const MAX_ADDED = 15;

/**
 * The minute of a live match, ticking forward from when it was checked: "67'", "90+3'".
 * A pause shows its own label. Past the end of a period with no added time known, "45+'".
 */
export function liveMinuteLabel(clock: LiveClock, now: Date, t: Dictionary): string {
  if (clock.pause !== undefined) return t.livePause[clock.pause];
  // Whole minutes since the check, never negative (a clock a little behind the check's).
  const elapsed = Math.max(
    0,
    Math.floor((now.getTime() - new Date(clock.checkedUtc).getTime()) / 60000),
  );
  const end = PERIOD_END[clock.period] ?? 120;
  if (clock.addedMinutes > 0) {
    const added = clock.addedMinutes + elapsed;
    return added > MAX_ADDED ? `${end}+'` : `${end}+${added}'`;
  }
  const minute = clock.minute + elapsed;
  return minute <= end ? `${minute}'` : `${end}+'`;
}

/** A finished or live match with at least one goal or red card has detail to open. */
export function hasGoalDetail(match: Match): boolean {
  return (
    (match.status === "FINISHED" || match.status === "LIVE") &&
    ((match.goals?.length ?? 0) > 0 || playerRedCards(match).length > 0)
  );
}

/** A match's red cards that name a player; an unnamed one is a coach's (older snapshots). */
function playerRedCards(match: Match): RedCard[] {
  return (match.redCards ?? []).filter((card) => card.player !== undefined && card.player !== "");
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

/** A match still to be played with any channel known has a TV panel to open; a live one with goals opens those instead. */
export function hasTvDetail(match: Match): boolean {
  return (
    showsTvSlot(match) &&
    !hasGoalDetail(match) &&
    (match.tvPt !== undefined || (match.tvAbroad?.length ?? 0) > 0)
  );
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
 * Splits matches into the calendar's days (`before` days ago to `after` days ahead) in Madeira time.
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

/** The hourly run has stopped: a check older than this is overdue. */
export const CHECK_LATE_MINUTES = 120;

export type FreshnessWarning = {
  reason: "stale" | "late";
  /** Stale: the oldest stale lastSuccessUtc. Late: when the data was generated. */
  dataUtc: string;
};

/** Null when all is well; a stale source wins over a late check. */
export function freshnessWarning(
  sources: SourceStatus[],
  generatedUtc: string,
  checkedUtc: string | undefined,
  now: string | Date,
): FreshnessWarning | null {
  const stale = sources.filter((s) => s.stale);
  const oldest = stale.reduce<SourceStatus | undefined>(
    (a, b) => (a !== undefined && a.lastSuccessUtc <= b.lastSuccessUtc ? a : b),
    undefined,
  );
  if (oldest !== undefined) {
    return { reason: "stale", dataUtc: oldest.lastSuccessUtc };
  }
  if (ageMinutes(checkedUtc ?? generatedUtc, now) > CHECK_LATE_MINUTES) {
    return { reason: "late", dataUtc: generatedUtc };
  }
  return null;
}

// ── Interest ──

/** How much a match matters to the owner, 0 (none) to 4 (two main teams). */
export type Interest = 0 | 1 | 2 | 3 | 4;

const NO_ROUNDS: RoundMatches = { main: new Set(), secondary: new Set() };

/**
 * Each side scores 2 if its team is a main-interest team, 1 if secondary, else 0;
 * the match gets the sum:
 *   4 main v main        3 main v secondary      2 main v other
 *   2 secondary v secondary   1 secondary v other   0 other v other
 * A match in `rounds.main` (a round set to main in settings) counts at least 2, as if a main
 * team played; one in `rounds.secondary` counts at least 1.
 */
export function matchInterest(
  match: Match,
  main: Set<string>,
  secondary: Set<string>,
  rounds: RoundMatches = NO_ROUNDS,
): Interest {
  const score = (teamId: string): number => (main.has(teamId) ? 2 : secondary.has(teamId) ? 1 : 0);
  const roundScore = rounds.main.has(match.id) ? 2 : rounds.secondary.has(match.id) ? 1 : 0;
  const total = Math.max(score(match.home.id) + score(match.away.id), roundScore);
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
  rounds: RoundMatches = NO_ROUNDS,
): Match[] {
  return [...matches].sort(
    (a, b) => matchInterest(b, main, secondary, rounds) - matchInterest(a, main, secondary, rounds),
  );
}

export type InterestFilter = "all" | "main" | "mainSecondary";

/**
 * Whether the calendar shows this match under the chosen interest filter. A match in a main
 * round passes "main"; one in a main or secondary round passes "mainSecondary".
 */
export function passesInterestFilter(
  match: Match,
  filter: InterestFilter,
  main: Set<string>,
  secondary: Set<string>,
  rounds: RoundMatches = NO_ROUNDS,
): boolean {
  if (filter === "all") {
    return true;
  }
  if (rounds.main.has(match.id) || (filter === "mainSecondary" && rounds.secondary.has(match.id))) {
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
