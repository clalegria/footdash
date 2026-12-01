/**
 * Light and dark, chosen explicitly rather than inherited from the system.
 *
 * Light is the default. Dark is what plain `:root` carries in `index.css` and light
 * an override hung off `data-theme="light"` on the document element, which the
 * script in index.html sets before first paint unless the reader chose dark. A page
 * with JavaScript disabled renders dark, which is still a styled page.
 */

export type Theme = "dark" | "light";

export const DEFAULT_THEME: Theme = "light";

/** Where the choice is remembered between visits. Also read by the script in index.html. */
const STORAGE_KEY = "footdash-theme";

export function otherTheme(theme: Theme): Theme {
  return theme === "dark" ? "light" : "dark";
}

/** Reads a stored value, falling back for anything that is not a known theme. */
export function parseTheme(raw: string | null): Theme {
  return raw === "light" || raw === "dark" ? raw : DEFAULT_THEME;
}

/**
 * The theme to start in. Storage access is wrapped because it throws outright in
 * a few real situations (Safari's private browsing, blocked third-party storage).
 */
export function readTheme(): Theme {
  if (typeof localStorage === "undefined") {
    return DEFAULT_THEME;
  }
  try {
    return parseTheme(localStorage.getItem(STORAGE_KEY));
  } catch {
    return DEFAULT_THEME;
  }
}

/** Puts a theme on the document and remembers it. */
export function applyTheme(theme: Theme): void {
  if (typeof document !== "undefined") {
    document.documentElement.setAttribute("data-theme", theme);
  }
  if (typeof localStorage === "undefined") {
    return;
  }
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // Remembering is a convenience; failing to is not worth surfacing.
  }
}
