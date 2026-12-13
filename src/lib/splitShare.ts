/**
 * The draggable divider between the tables and the calendar. Once the owner has dragged it,
 * the tables' share `f` is their fraction of the height the tables row and the calendar row
 * share: 0 is no tables, 1 is no calendar. Never dragged (null) is the default layout, which
 * the CSS sizes by itself. This file holds the rules for the numbers.
 */

/** A drag that ends this close to 0 or 1 sticks to it. */
export const SNAP_DISTANCE = 0.02;

/** Keeps a share inside [0, 1]; not a number falls back to 1. */
export function clampShare(share: number): number {
  if (!Number.isFinite(share)) {
    return 1;
  }
  return Math.min(1, Math.max(0, share));
}

/** The tables' share of the two rows' height; 1 when there is no height to share. */
export function shareOfRows(tablesPx: number, calendarPx: number): number {
  const total = tablesPx + calendarPx;
  if (!(total > 0)) {
    return 1;
  }
  return clampShare(tablesPx / total);
}

export interface DragInput {
  /** The tables row's height when the drag started, in screen pixels. */
  tablesPx: number;
  /** The calendar row's height then, in the same pixels. */
  calendarPx: number;
  /** How far the pointer moved down since then (up is negative). */
  deltaScreenPx: number;
}

/** The share a drag lands on: the tables row grows by the pointer's move, snapped to the ends. */
export function shareFromDrag(input: DragInput): number {
  const total = input.tablesPx + input.calendarPx;
  if (!(total > 0)) {
    return 1;
  }
  const share = clampShare((input.tablesPx + input.deltaScreenPx) / total);
  if (share < SNAP_DISTANCE) {
    return 0;
  }
  if (share > 1 - SNAP_DISTANCE) {
    return 1;
  }
  return share;
}

/**
 * Matches mode (no Leaders, fewer lines): the owner has sized the tables and they are shorter
 * than `thresholdPx`, what a card needs for its scorers strip plus a few table rows. Both
 * heights are in the same pixels. Never dragged (null) is the default, never matches mode.
 */
export function isCompact(share: number | null, heightPx: number, thresholdPx: number): boolean {
  return share !== null && heightPx < thresholdPx;
}

export interface RailOffsetInput {
  /** The calendar row's top, from the top of the tables-to-calendar area (any one unit). */
  calendarTop: number;
  /** The top rail's height, same unit. */
  railTopHeight: number;
  /** The bottom rail's height, same unit. */
  railBottomHeight: number;
  /** The area's height (tables row, divider and calendar row), same unit. */
  areaHeight: number;
  /** The space kept between the two rails. */
  gap: number;
}

/**
 * Where the bottom rail starts, from the area's top: beside the calendar, but never under the
 * top rail (plus the gap) nor past the area's end. In a window too short for both rails the
 * first limit wins, so the rails never overlap.
 */
export function railBottomOffset(input: RailOffsetInput): number {
  const lowest = input.railTopHeight + input.gap;
  const highest = input.areaHeight - input.railBottomHeight;
  return Math.max(lowest, Math.min(highest, input.calendarTop));
}
