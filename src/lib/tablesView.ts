import type { Competition, Match, TablesView } from "../model.js";

/** The view the owner chose, remembered between visits. */
const VIEW_KEY = "footdash.tablesView";
/** Club competitions the owner moved between main and secondary. */
const MOVED_KEY = "footdash.competitionViews";
/** The old "hide a league" list; its ids start as moved to secondary. */
const LEGACY_HIDDEN_KEY = "footdash.hiddenCompetitions";

/** Where the owner put a club competition, over its default: id to "main" or "secondary". */
export type ViewOverrides = Record<string, "main" | "secondary">;

/** At most this many columns across the top half. */
export const MAX_COLUMNS = 7;

/** The main view holds at most this many competitions. */
export const MAX_MAIN = 8;

/** The main view keeps at least this many competitions. */
export const MIN_MAIN = 1;

/** The owner's left-to-right order of competitions: a list of ids. */
const ORDER_KEY = "footdash.competitionOrder";

/** Reads the chosen view; anything unknown gives "main". */
export function parseView(raw: string | null): TablesView {
  return raw === "secondary" || raw === "national" ? raw : "main";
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
export function readView(): TablesView {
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
export function saveView(view: TablesView): void {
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

/** How many competitions show in the main view. */
export function mainCount(competitions: Competition[], overrides: ViewOverrides): number {
  return competitions.filter((c) => viewOf(c, overrides) === "main").length;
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

/** Competitions in the saved order; ids not in it follow in config order. Ids not in the list are ignored. */
export function orderCompetitions(competitions: Competition[], order: string[]): Competition[] {
  const placed: Competition[] = [];
  for (const id of order) {
    const found = competitions.find((c) => c.id === id);
    if (found !== undefined && !placed.includes(found)) {
      placed.push(found);
    }
  }
  const rest = competitions.filter((c) => !placed.includes(c));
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
 * left out, unless one of its teams is a chosen team (main or secondary tier) or the calendar
 * is filtered to that competition. Main and national competitions are never left out.
 */
export function calendarMatches(
  matches: Match[],
  competitions: Competition[],
  overrides: ViewOverrides,
  chosenTeamIds: string[],
  filterId: string | null,
): Match[] {
  const secondaryIds = new Set<string>();
  for (const competition of competitions) {
    if (viewOf(competition, overrides) === "secondary") {
      secondaryIds.add(competition.id);
    }
  }
  const kept: Match[] = [];
  for (const match of matches) {
    const hidden =
      secondaryIds.has(match.competitionId) &&
      match.competitionId !== filterId &&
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
 * as full columns.
 */
export type ViewSplit = {
  full: Competition[];
  minis: Competition[];
};

/** The competitions of one view, in config order, split into full columns and mini cards. */
export function splitForView(
  competitions: Competition[],
  overrides: ViewOverrides,
  view: TablesView,
): ViewSplit {
  const inView = competitions.filter((c) => viewOf(c, overrides) === view);
  if (view !== "secondary") {
    return { full: inView, minis: [] };
  }
  return {
    full: inView.filter((c) => c.type !== "league"),
    minis: inView.filter((c) => c.type === "league"),
  };
}

/** Columns left for mini cards: what the full tables leave of 7, at least 1, at most one per mini. */
export function miniColumnCount(fullCount: number, miniCount: number): number {
  if (miniCount === 0) {
    return 0;
  }
  return Math.min(miniCount, Math.max(1, MAX_COLUMNS - fullCount));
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
