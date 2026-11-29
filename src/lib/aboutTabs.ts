/**
 * The About page's tabs, as a search param (`/about?tab=whats-new`): a place in the
 * address bar, checked, and About itself when the URL names none or an unknown one.
 * Their names and headings are in the dictionary (`src/lib/i18n.ts`).
 */

export const ABOUT_TABS = ["about", "whats-new", "known-issues", "submit-bug"] as const;

export type AboutTab = (typeof ABOUT_TABS)[number];

/** The page's search params, checked: the route's `validateSearch`. */
export function aboutSearch(search: Record<string, unknown>): { tab?: AboutTab } {
  const tab = ABOUT_TABS.find((one) => one === search.tab);
  return tab === undefined ? {} : { tab };
}
