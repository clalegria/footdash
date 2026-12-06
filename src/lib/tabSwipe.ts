/** A swipe must travel at least this far sideways to count. */
export const SWIPE_MIN_PX = 50;
/** ...and be this many times longer sideways than vertically (else it is a scroll). */
export const SWIPE_RATIO = 1.5;

/** Where a sideways-scrolling element was when the touch started. */
export type ScrollerEdges = { atStart: boolean; atEnd: boolean };

/**
 * The tab a swipe goes to, or null. `tabs` is the present tab values in order, `dx`/`dy` the
 * touch's travel (end minus start). Swipe left goes to the next tab, right to the previous;
 * no wrap-around. `scroller` is the nearest element the touch started in that scrolls
 * sideways (null if none): the swipe then only counts when it was already at its edge in the
 * swipe's direction, otherwise the swipe just scrolls it.
 */
export function swipeTarget(
  tabs: string[],
  current: string,
  dx: number,
  dy: number,
  scroller: ScrollerEdges | null,
): string | null {
  if (Math.abs(dx) < SWIPE_MIN_PX) return null;
  if (Math.abs(dx) <= SWIPE_RATIO * Math.abs(dy)) return null;
  const at = tabs.indexOf(current);
  if (at === -1) return null;
  if (dx < 0) {
    // Swiping left moves the content left, so a scroller must be at its right end.
    if (scroller !== null && !scroller.atEnd) return null;
    return tabs[at + 1] ?? null;
  }
  if (scroller !== null && !scroller.atStart) return null;
  return tabs[at - 1] ?? null;
}
