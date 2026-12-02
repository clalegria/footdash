import type { DayRange } from "./dashboard.js";

// Pure helpers behind the phone layout's two swipe strips (components/dashboard).

// ── League pager: real pages, plus a clone of the last before the first and of the first
// after the last, so swiping past either end wraps around. ──

/** Which slot of the strip a scroll position is nearest to. */
export function slotAt(scrollLeft: number, width: number): number {
  if (width <= 0) return 0;
  return Math.max(0, Math.round(scrollLeft / width));
}

/** The strip's slot to jump to when it settles on a clone; null on a real page. */
export function wrapTarget(slot: number, count: number): number | null {
  if (count <= 1) return null;
  if (slot <= 0) return count;
  if (slot >= count + 1) return 1;
  return null;
}

/** The real page (0-based) a slot shows; a clone shows the page it copies. */
export function realPageAt(slot: number, count: number): number {
  if (count <= 1) return 0;
  if (slot <= 0) return count - 1;
  if (slot >= count + 1) return 0;
  return slot - 1;
}

// ── Day pager ──

function dayNumber(key: string): number {
  const [year, month, day] = key.split("-").map(Number);
  return Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1) / 86400000;
}

/** Whole days from key a to key b ("yyyy-MM-dd"); negative when b is earlier. */
export function daysBetween(a: string, b: string): number {
  return Math.round(dayNumber(b) - dayNumber(a));
}

/**
 * How many days before and after today the day pager spans: the snapshot's first to last
 * match day, always including today. Without matches, today alone.
 */
export function dayWindow(
  range: DayRange | null,
  todayKey: string,
): { before: number; after: number } {
  const first = range === null || range.first > todayKey ? todayKey : range.first;
  const last = range === null || range.last < todayKey ? todayKey : range.last;
  return { before: daysBetween(first, todayKey), after: daysBetween(todayKey, last) };
}

/** Index of the first day key on or after today; the last one when all are earlier, 0 when empty. */
export function startIndexFor(keys: string[], todayKey: string): number {
  const index = keys.findIndex((key) => key >= todayKey);
  if (index >= 0) return index;
  return Math.max(0, keys.length - 1);
}

// ── Mouse drag on a strip (a desktop browser narrowed to phone width) ──

/** A mouse drag past this many px is a drag, not a click. */
export const DRAG_MIN_PX = 5;

/** A drag past this share of the strip's width goes to the next or previous page. */
export const DRAG_PAGE_FRACTION = 0.15;

/** Whether a pointer that moved `deltaX` px sideways is dragging rather than clicking. */
export function isDrag(deltaX: number): boolean {
  return Math.abs(deltaX) > DRAG_MIN_PX;
}

/**
 * The slot a drag released at settles on. `deltaX` is how far the pointer moved (negative
 * = left, which shows the next page). Past the fraction of `width` it goes one slot that
 * way, otherwise it stays; never outside 0..slotCount-1.
 */
export function dragTargetSlot(
  startSlot: number,
  deltaX: number,
  width: number,
  slotCount: number,
): number {
  const last = Math.max(0, slotCount - 1);
  let target = startSlot;
  if (width > 0 && Math.abs(deltaX) > width * DRAG_PAGE_FRACTION) {
    target = deltaX < 0 ? startSlot + 1 : startSlot - 1;
  }
  return Math.min(last, Math.max(0, target));
}
