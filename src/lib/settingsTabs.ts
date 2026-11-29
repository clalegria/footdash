/**
 * The settings page's tabs, as a search param (`/settings?tab=teams`): a place in the
 * address bar, checked, and Display when the URL names none or an unknown one.
 * Their names are in the dictionary (`src/lib/i18n.ts`).
 */

export const SETTINGS_TABS = ["display", "teams", "rounds"] as const;

export type SettingsTab = (typeof SETTINGS_TABS)[number];

/** The page's search params, checked: the route's `validateSearch`. */
export function settingsSearch(search: Record<string, unknown>): { tab?: SettingsTab } {
  const tab = SETTINGS_TABS.find((one) => one === search.tab);
  return tab === undefined ? {} : { tab };
}
