import type { Competition, Match, TablesView } from "../model.js";
import { isHosted } from "./cups.js";

/** What the top half shows: a tables view, or the feeds (news, podcasts, videos). */
export type DashView = TablesView | "feeds";

/** The view the owner chose, remembered between visits. */
const VIEW_KEY = "footdash.tablesView";
/** Club competitions the owner moved between main and secondary. */
const MOVED_KEY = "footdash.competitionViews";
/** The old "hide a league" list; its ids start as moved to secondary. */
const LEGACY_HIDDEN_KEY = "footdash.hiddenCompetitions";

/** Where the owner put a club competition, over its default: id to "main" or "secondary". */
export type ViewOverrides = Record<string, "main" | "secondary">;

/** The main view holds at most this many competitions. */
export const MAX_MAIN = 8;

/** The main view keeps at least this many competitions. */
export const MIN_MAIN = 1;

/** The owner's left-to-right order of competitions: a list of ids. */
const ORDER_KEY = "footdash.competitionOrder";

/** Reads the chosen view; anything unknown gives "main". */
export function parseView(raw: string | null): DashView {
  return raw === "secondary" || raw === "national" || raw === "feeds" ? raw : "main";
}

/** Reads the stored overrides; anything that is not an object of "main"/"secondary" gives {}. */
export function parseOverrides(raw: string | null): ViewOverrides {
  const overrides: ViewOverrides = {};
  if (raw === null) {
    return overrides;
  }
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value === "object" && value !== null && !Array.isArray(value)) {
      for (const [id, view] of Object.entries(value)) {
        if (view === "main" || view === "secondary") {
          overrides[id] = view;
        }
      }
    }
  } catch {
    // A broken value means nothing was moved.
  }
  return overrides;
}

/** Turns the old list of hidden ids into "secondary" overrides. */
export function parseLegacyHidden(raw: string | null): ViewOverrides {
  const overrides: ViewOverrides = {};
  if (raw === null) {
    return overrides;
  }
  try {
    const value: unknown = JSON.parse(raw);
    if (Array.isArray(value)) {
      for (const item of value) {
        if (typeof item === "string") {
          overrides[item] = "secondary";
        }
      }
    }
  } catch {
    // A broken value means nothing was hidden.
  }
  return overrides;
}

/** The view to start with; storage can throw (private mode), so it is wrapped. */
export function readView(): DashView {
  if (typeof localStorage === "undefined") {
    return "main";
  }
  try {
    return parseView(localStorage.getItem(VIEW_KEY));
  } catch {
    return "main";
  }
}

/** Remembers the view. Failing to is not worth surfacing. */
export function saveView(view: DashView): void {
  if (typeof localStorage === "undefined") {
    return;
  }
  try {
    localStorage.setItem(VIEW_KEY, view);
  } catch {
    // Remembering is a convenience.
  }
}

/** The overrides to start with. Without the new key, the old hidden list is read instead. */
export function readOverrides(): ViewOverrides {
  if (typeof localStorage === "undefined") {
    return {};
  }
  try {
    const stored = localStorage.getItem(MOVED_KEY);
    if (stored !== null) {
      return parseOverrides(stored);
    }
    return parseLegacyHidden(localStorage.getItem(LEGACY_HIDDEN_KEY));
  } catch {
    return {};
  }
}

/** Remembers the overrides. */
export function saveOverrides(overrides: ViewOverrides): void {
  if (typeof localStorage === "undefined") {
    return;
  }
  try {
    localStorage.setItem(MOVED_KEY, JSON.stringify(overrides));
  } catch {
    // Remembering is a convenience.
  }
}

/** The view a competition shows in: the owner's move for a club competition, else its default. */
export function viewOf(competition: Competition, overrides: ViewOverrides): TablesView {
  if (competition.defaultView === "national") {
    return "national";
  }
  return overrides[competition.id] ?? competition.defaultView;
}

/** How many competitions show in the main view; a cup hosted by a league is no column. */
export function mainCount(competitions: Competition[], overrides: ViewOverrides): number {
  return competitions.filter(
    (c) => !isHosted(c) && c.noCard !== true && viewOf(c, overrides) === "main",
  ).length;
}

/** Reads the stored order; anything that is not a list gives [], and non-strings are dropped. */
export function parseOrder(raw: string | null): string[] {
  if (raw === null) {
    return [];
  }
  try {
    const value: unknown = JSON.parse(raw);
    if (Array.isArray(value)) {
      return value.filter((item): item is string => typeof item === "string");
    }
  } catch {
    // A broken value means no order was saved.
  }
  return [];
}

/** The order to start with; storage can throw (private mode), so it is wrapped. */
export function readOrder(): string[] {
  if (typeof localStorage === "undefined") {
    return [];
  }
  try {
    return parseOrder(localStorage.getItem(ORDER_KEY));
  } catch {
    return [];
  }
}

/** Remembers the order. */
export function saveOrder(order: string[]): void {
  if (typeof localStorage === "undefined") {
    return;
  }
  try {
    localStorage.setItem(ORDER_KEY, JSON.stringify(order));
  } catch {
    // Remembering is a convenience.
  }
}

/**
 * Competitions in the saved order; ids not in it follow in config order. Ids not in the list
 * are ignored. A cup hosted by a league is left out: it has no column to place.
 */
export function orderCompetitions(competitions: Competition[], order: string[]): Competition[] {
  const columns = competitions.filter((c) => !isHosted(c));
  const placed: Competition[] = [];
  for (const id of order) {
    const found = columns.find((c) => c.id === id);
    if (found !== undefined && !placed.includes(found)) {
      placed.push(found);
    }
  }
  const rest = columns.filter((c) => !placed.includes(c));
  return [...placed, ...rest];
}

/** The ids of `ordered`, with the two competitions swapped. Unknown ids change nothing. */
export function swapInOrder(ordered: Competition[], aId: string, bId: string): string[] {
  const ids = ordered.map((c) => c.id);
  const a = ids.indexOf(aId);
  const b = ids.indexOf(bId);
  if (a === -1 || b === -1) {
    return ids;
  }
  ids[a] = bId;
  ids[b] = aId;
  return ids;
}

/**
 * The matches the calendar starts from. A match of a competition in the "secondary" view is
 * left out, unless one of its teams is a chosen team (main or secondary tier), the match is in
 * a round counted as main or secondary (`roundMatchIds`) or the calendar is filtered to that
 * competition. Main and national competitions are never left out, except a national one
 * config marks `calendarSecondary`. A cup hosted by a league (FA Cup, Taça de Portugal)
 * counts as secondary whatever its host's view.
 */
export function calendarMatches(
  matches: Match[],
  competitions: Competition[],
  overrides: ViewOverrides,
  chosenTeamIds: string[],
  filterId: string | null,
  roundMatchIds: Set<string> = new Set(),
): Match[] {
  const secondaryIds = new Set<string>();
  for (const competition of competitions) {
    if (
      competition.hostId !== undefined ||
      competition.calendarSecondary === true ||
      viewOf(competition, overrides) === "secondary"
    ) {
      secondaryIds.add(competition.id);
    }
  }
  const kept: Match[] = [];
  for (const match of matches) {
    const hidden =
      secondaryIds.has(match.competitionId) &&
      match.competitionId !== filterId &&
      !roundMatchIds.has(match.id) &&
      !chosenTeamIds.includes(match.home.id) &&
      !chosenTeamIds.includes(match.away.id);
    if (!hidden) {
      kept.push(match);
    }
  }
  return kept;
}

/**
 * What one view shows. The view decides, not the tier: main and national show every
 * competition as a full column; secondary shows leagues as mini cards and cups (UEL, UECL)
 * as full columns. `overflow` is the main competitions beyond the column setting; the
 * secondary view shows them first, leagues as minis and cups as full columns. In the national
 * view a competition that is neither active nor in progress is a one-line row (`lines`) instead of a full column,
 * and the age-group ones (config `age_group`) are split off into `ageGroupFull` and `ageGroupLines`.
 */
export type ViewSplit = {
  /** Full columns; in the national view only the senior competitions. */
  full: Competition[];
  minis: Competition[];
  /** One-line rows of the national view: its senior competitions neither active nor in progress; empty in the other views. */
  lines: Competition[];
  /** The national view's age-group competitions that are active or in progress; empty in the other views. */
  ageGroupFull: Competition[];
  /** The national view's age-group competitions neither active nor in progress, as lines; empty in the other views. */
  ageGroupLines: Competition[];
  overflow: Competition[];
};

/**
 * The competitions of one view, in the given order, split into full columns and mini cards.
 * Main shows its first `columns` competitions; the rest overflow into the secondary view.
 */
export function splitForView(
  competitions: Competition[],
  overrides: ViewOverrides,
  view: TablesView,
  columns: number,
): ViewSplit {
  // A cup hosted by a league has no column or mini card of its own.
  // A competition without a card (friendlies) has no column or line in any view.
  const own = competitions.filter((c) => !isHosted(c) && c.noCard !== true);
  const inMain = own.filter((c) => viewOf(c, overrides) === "main");
  const shownMain = inMain.slice(0, columns);
  const overflow = inMain.slice(columns);
  if (view === "main") {
    return { full: shownMain, minis: [], lines: [], ageGroupFull: [], ageGroupLines: [], overflow };
  }
  const inView = own.filter((c) => viewOf(c, overrides) === view);
  if (view === "national") {
    // A national competition that is active or still has matches to come is a full column; the rest are lines.
    // Senior ones first, then age-group ones, each in the order given (the caller passes config order).
    const underway = (c: Competition): boolean => c.active || c.inProgress === true;
    const senior = inView.filter((c) => c.ageGroup !== true);
    const young = inView.filter((c) => c.ageGroup === true);
    return {
      full: senior.filter(underway),
      minis: [],
      lines: senior.filter((c) => !underway(c)),
      ageGroupFull: young.filter(underway),
      ageGroupLines: young.filter((c) => !underway(c)),
      overflow,
    };
  }
  if (view !== "secondary") {
    return { full: inView, minis: [], lines: [], ageGroupFull: [], ageGroupLines: [], overflow };
  }
  // Overflowed competitions go first, and like the rest: leagues as minis, cups as full columns.
  const shown = [...overflow, ...inView];
  return {
    full: shown.filter((c) => c.type !== "league"),
    minis: shown.filter((c) => c.type === "league"),
    lines: [],
    ageGroupFull: [],
    ageGroupLines: [],
    overflow,
  };
}

/** A column stacks at most this many mini cards when the view fits its columns. */
export const MAX_STACK = 3;

/** When the view scrolls sideways anyway, stacks this short, so they are no taller than a full table. */
export const SCROLL_STACK = 2;

/**
 * Columns for mini cards, at most one per mini. When stacks of MAX_STACK fit in what the full
 * tables leave of `columns`, minis share those columns; otherwise the view scrolls sideways
 * and minis take as many columns as stacks of SCROLL_STACK need.
 */
export function miniColumnCount(fullCount: number, miniCount: number, columns: number): number {
  if (miniCount === 0) {
    return 0;
  }
  const left = columns - fullCount;
  if (left >= Math.ceil(miniCount / MAX_STACK)) {
    return Math.min(miniCount, left);
  }
  return Math.min(miniCount, Math.ceil(miniCount / SCROLL_STACK));
}

/**
 * A line is about two table rows tall, so a column of lines holds half as many lines as a
 * full table shows rows (a full table is up to 20 rows; 8 two-row lines keep a line column
 * no taller).
 */
export const LINES_PER_COLUMN = 8;

/** In matches mode the tables are 5 rows, so a line column is short too. */
export const LINES_PER_COLUMN_COMPACT = 3;

/** Columns for `lineCount` lines at `perColumn` a column; none for no lines. */
export function lineColumnCount(lineCount: number, perColumn: number): number {
  if (lineCount <= 0 || perColumn <= 0) {
    return 0;
  }
  return Math.ceil(lineCount / perColumn);
}

/**
 * The saved order after moving `id` to main when main is already full: the competition is
 * put just before the `columns`-th main competition, so it becomes the last column shown
 * (and the one that was last drops into overflow). `overrides` are those before the move.
 * When main has room, the order is unchanged.
 */
export function orderForMoveToMain(
  ordered: Competition[],
  overrides: ViewOverrides,
  id: string,
  columns: number,
): string[] {
  const ids = ordered.map((c) => c.id);
  const mainIds = ordered
    .filter((c) => c.id !== id && viewOf(c, overrides) === "main")
    .map((c) => c.id);
  const anchor = mainIds[columns - 1];
  if (anchor === undefined || !ids.includes(id)) {
    return ids;
  }
  const without = ids.filter((other) => other !== id);
  without.splice(without.indexOf(anchor), 0, id);
  return without;
}

/** Deals minis into columns in order, column by column: 9 over 5 gives 2,2,2,2,1. */
export function stackMinis(minis: Competition[], columns: number): Competition[][] {
  if (columns <= 0) {
    return [];
  }
  const base = Math.floor(minis.length / columns);
  const extra = minis.length % columns;
  const stacks: Competition[][] = [];
  let next = 0;
  for (let i = 0; i < columns; i++) {
    const size = base + (i < extra ? 1 : 0);
    stacks.push(minis.slice(next, next + size));
    next += size;
  }
  return stacks;
}
