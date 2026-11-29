import { type SyntheticEvent, useState } from "react";
import { applyZoom, DEFAULT_ZOOM, readZoom, ZOOM_MAX, ZOOM_MIN, ZOOM_STEP } from "../lib/zoom.js";
import { useLang } from "./LangProvider.js";

/**
 * A slider for the size of the whole interface, plus its value as a button that
 * resets it. Remembered per computer, like the theme.
 *
 * Zooming re-lays out the page under the mouse, which makes a slider that zooms while it
 * is dragged unusable. So dragging only moves a draft value (and the % label); the zoom
 * is applied when the drag ends, a key is released, or the slider loses focus.
 */
export function ZoomControl() {
  const { t } = useLang();
  // Read once, on mount. The blocking script in index.html has already put the
  // stored zoom on the document, so there is no jump in size on load.
  const [draft, setDraft] = useState<number>(readZoom);

  // Applies what the slider shows now; read from the element, so it is never one step behind.
  function commit(event: SyntheticEvent<HTMLInputElement>) {
    const value = Number(event.currentTarget.value);
    setDraft(value);
    applyZoom(value);
  }

  return (
    <div className="zoom">
      <input
        type="range"
        min={ZOOM_MIN}
        max={ZOOM_MAX}
        step={ZOOM_STEP}
        value={draft}
        title={t.zoom}
        aria-label={t.zoom}
        onChange={(event) => {
          setDraft(Number(event.target.value));
        }}
        onPointerUp={commit}
        onKeyUp={commit}
        onBlur={commit}
      />
      <button
        type="button"
        title={t.zoomReset}
        aria-label={t.zoomReset}
        onClick={() => {
          setDraft(DEFAULT_ZOOM);
          applyZoom(DEFAULT_ZOOM);
        }}
      >
        {Math.round(draft * 100)}%
      </button>
    </div>
  );
}
