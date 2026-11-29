import { useEffect, useState } from "react";
import { applyZoom, DEFAULT_ZOOM, readZoom, ZOOM_MAX, ZOOM_MIN, ZOOM_STEP } from "../lib/zoom.js";
import { useLang } from "./LangProvider.js";

/**
 * A slider for the size of the whole interface, plus its value as a button that
 * resets it. Remembered per computer, like the theme.
 */
export function ZoomControl() {
  const { t } = useLang();
  // Read once, on mount. The blocking script in index.html has already put the
  // stored zoom on the document, so there is no jump in size on load.
  const [zoom, setZoom] = useState<number>(readZoom);

  useEffect(() => {
    applyZoom(zoom);
  }, [zoom]);

  return (
    <div className="zoom">
      <input
        type="range"
        min={ZOOM_MIN}
        max={ZOOM_MAX}
        step={ZOOM_STEP}
        value={zoom}
        title={t.zoom}
        aria-label={t.zoom}
        onChange={(event) => {
          setZoom(Number(event.target.value));
        }}
      />
      <button
        type="button"
        title={t.zoomReset}
        aria-label={t.zoomReset}
        onClick={() => {
          setZoom(DEFAULT_ZOOM);
        }}
      >
        {Math.round(zoom * 100)}%
      </button>
    </div>
  );
}
