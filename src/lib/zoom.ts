/**
 * How big the whole interface is drawn, chosen per computer with the slider on the settings page.
 *
 * The value is a CSS `zoom` factor, kept in the `--zoom` custom property on the
 * document element (read by `#root` and `.menu` in `index.css`, which multiply it by the
 * `--base-zoom` factor: 1.1, or 1.2 on a phone). The slider's 100% is that base size.
 */

export const ZOOM_MIN = 0.8;
export const ZOOM_MAX = 1.4;
export const ZOOM_STEP = 0.05;
export const DEFAULT_ZOOM = 1;

/** Where the choice is remembered between visits. Also read, with the limits above, by the script in index.html. */
const STORAGE_KEY = "footdash-zoom";

/** Reads a stored value: anything that is not a number falls back, the rest is clamped and rounded. */
export function parseZoom(raw: string | null): number {
  if (raw === null || raw.trim() === "") {
    return DEFAULT_ZOOM;
  }
  const value = Number(raw);
  if (!Number.isFinite(value)) {
    return DEFAULT_ZOOM;
  }
  const clamped = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, value));
  return Math.round(clamped * 100) / 100;
}

/** The zoom to start with; storage can throw (private mode), so it is wrapped. */
export function readZoom(): number {
  if (typeof localStorage === "undefined") {
    return DEFAULT_ZOOM;
  }
  try {
    return parseZoom(localStorage.getItem(STORAGE_KEY));
  } catch {
    return DEFAULT_ZOOM;
  }
}

/** Puts a zoom on the document and remembers it. */
export function applyZoom(zoom: number): void {
  if (typeof document !== "undefined") {
    document.documentElement.style.setProperty("--zoom", String(zoom));
  }
  if (typeof localStorage === "undefined") {
    return;
  }
  try {
    localStorage.setItem(STORAGE_KEY, String(zoom));
  } catch {
    // Remembering is a convenience; failing to is not worth surfacing.
  }
}
