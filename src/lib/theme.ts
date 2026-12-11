/**
 * Five themes, chosen explicitly rather than inherited from the system.
 *
 * Light is the default. The document element carries `data-theme` (the palette) and
 * `data-tone` (its family, light or dark). Dark is what plain `:root` carries in
 * `index.css`; the light family overrides it on `data-tone="light"`, and dim, blue and
 * sand override their own tokens on `data-theme`. The script in index.html sets both
 * before first paint. A page with JavaScript disabled renders dark, which is still a
 * styled page.
 */

export type Theme = "light" | "dark" | "dim" | "blue" | "sand";

/** Every theme, in the order the settings buttons show them. */
export const THEMES: Theme[] = ["light", "dark", "dim", "blue", "sand"];

/** The family a palette belongs to: rules that differ by family test this, not the id. */
export function toneOf(theme: Theme): "light" | "dark" {
  return theme === "dark" || theme === "dim" ? "dark" : "light";
}

export const DEFAULT_THEME: Theme = "light";

/** Where the choice is remembered between visits. Also read by the script in index.html. */
const STORAGE_KEY = "footdash-theme";

/** Reads a stored value, falling back for anything that is not a known theme. */
export function parseTheme(raw: string | null): Theme {
  for (const theme of THEMES) {
    if (raw === theme) {
      return theme;
    }
  }
  return DEFAULT_THEME;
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
    document.documentElement.setAttribute("data-tone", toneOf(theme));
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
