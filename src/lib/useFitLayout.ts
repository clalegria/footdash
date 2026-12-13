import { useEffect, useState } from "react";
import { DESKTOP_MIN_WIDTH, type FitLayout, fitLayout } from "./layout.js";
import { readZoom } from "./zoom.js";

/** The layout for the window as it is now. */
function currentLayout(detailed: boolean): FitLayout {
  return fitLayout(document.documentElement.clientWidth, readZoom(), detailed);
}

/**
 * The table columns and calendar days that fit the window, kept up to date as it is resized.
 * Zoom is changed on the settings page, which remounts the dashboard, so it is read again then.
 * `detailed` is whether the tables show the form column: without it a column needs less width.
 */
export function useFitLayout(detailed: boolean): FitLayout {
  const [layout, setLayout] = useState<FitLayout>(() => currentLayout(detailed));
  useEffect(() => {
    function update() {
      const next = currentLayout(detailed);
      // Keep the same object when nothing changed, so a resize does not re-render the page.
      setLayout((previous) =>
        previous.topColumns === next.topColumns && previous.calendarDays === next.calendarDays
          ? previous
          : next,
      );
    }
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, [detailed]);
  return layout;
}

/** Whether the window is wide enough for the desktop layout, kept up to date as it is resized. */
export function useIsDesktop(): boolean {
  const [desktop, setDesktop] = useState<boolean>(
    () => document.documentElement.clientWidth >= DESKTOP_MIN_WIDTH,
  );
  useEffect(() => {
    function update() {
      setDesktop(document.documentElement.clientWidth >= DESKTOP_MIN_WIDTH);
    }
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  return desktop;
}
