import { type KeyboardEvent, type PointerEvent, useEffect, useRef, useState } from "react";
import { clampShare, railBottomOffset, shareFromDrag, shareOfRows } from "../../lib/splitShare.js";
import { readZoom } from "../../lib/zoom.js";
import { useLang } from "../LangProvider.js";

/** The tables row (desktop, or the phone's) and the calendar row, as grid items of the page. */
const TABLES_SELECTOR = ".app.dash > .leagues, .app.dash > .phone-leagues";
const CALENDAR_SELECTOR = ".app.dash > .lower";

/** How far an arrow key moves the share. */
const KEY_STEP = 0.1;

/** What the page needs to know about the tables' real size. */
export interface TablesSize {
  /** The tables row's height, in screen pixels. */
  heightPx: number;
  /** The height below which the tables are in matches mode (--compact-below), in screen pixels. */
  compactBelowPx: number;
  /** One mini card's height as drawn (header and body), in screen pixels. */
  miniPx: number;
  /** The tables' share of the tables and calendar rows together, 0 to 1. */
  share: number;
  /** Where the bottom rail starts below the area's top, in CSS px (--rail-bottom-at). */
  railBottomAt: number;
}

/** The space kept between the two rails (CSS px). */
const RAIL_GAP = 8;

const UNKNOWN_SIZE: TablesSize = {
  heightPx: 0,
  compactBelowPx: 0,
  miniPx: 0,
  share: 1,
  railBottomAt: 0,
};

/**
 * Keeps the tables row's real size up to date (a ResizeObserver on it and on the calendar).
 * Measured with getBoundingClientRect, so the page's CSS zoom is in every number. The
 * matches-mode threshold is a CSS length (it uses the table geometry variables), so it is read
 * from a hidden box that takes its height, made and removed on the spot.
 */
export function useTablesSize(ready: boolean, view: string, isPhone: boolean): TablesSize {
  const [size, setSize] = useState<TablesSize>(UNKNOWN_SIZE);
  // biome-ignore lint/correctness/useExhaustiveDependencies: view and isPhone swap the elements observed
  useEffect(() => {
    if (!ready) return;
    const tables = document.querySelector(TABLES_SELECTOR);
    const calendar = document.querySelector(CALENDAR_SELECTOR);
    const app = document.querySelector(".app.dash");
    const railTop = document.querySelector(".app.dash > .rail-top");
    const railBottom = document.querySelector(".app.dash > .rail-bottom");
    if (tables === null || calendar === null || app === null) return;
    function measure() {
      if (tables === null || calendar === null || app === null) return;
      const heightPx = Math.round(tables.getBoundingClientRect().height);
      const calendarPx = calendar.getBoundingClientRect().height;
      const probe = document.createElement("div");
      probe.style.cssText =
        "position:fixed;top:0;left:0;width:0;visibility:hidden;pointer-events:none;height:var(--compact-below)";
      app.appendChild(probe);
      const compactBelowPx = Math.round(probe.getBoundingClientRect().height);
      // A mini card: 2px border, 27px header, then its body (the same pieces as .leagues' height).
      probe.style.height = "calc(2px + 27px + var(--mini-body-h))";
      const miniPx = Math.round(probe.getBoundingClientRect().height);
      probe.remove();
      const share = Math.round(shareOfRows(heightPx, calendarPx) * 1000) / 1000;
      // The rails leave their rows when sized: the bottom one is placed beside the calendar,
      // held clear of the top one and inside the area. Screen px divided by the zoom: CSS px.
      const zoom = readZoom();
      const areaTop = tables.getBoundingClientRect().top;
      const calendarRect = calendar.getBoundingClientRect();
      const railBottomAt = Math.round(
        railBottomOffset({
          calendarTop: (calendarRect.top - areaTop) / zoom,
          railTopHeight: (railTop?.getBoundingClientRect().height ?? 0) / zoom,
          railBottomHeight: (railBottom?.getBoundingClientRect().height ?? 0) / zoom,
          areaHeight: (calendarRect.bottom - areaTop) / zoom,
          gap: RAIL_GAP,
        }),
      );
      setSize((old) =>
        old.heightPx === heightPx &&
        old.compactBelowPx === compactBelowPx &&
        old.miniPx === miniPx &&
        old.share === share &&
        old.railBottomAt === railBottomAt
          ? old
          : { heightPx, compactBelowPx, miniPx, share, railBottomAt },
      );
    }
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(tables);
    observer.observe(calendar);
    if (railTop !== null) observer.observe(railTop);
    if (railBottom !== null) observer.observe(railBottom);
    return () => observer.disconnect();
  }, [ready, view, isPhone]);
  return size;
}

interface Props {
  /** The tables' share chosen by dragging (0 to 1), or null while the default layout is in use. */
  share: number | null;
  /** The share the tables really have now, for the keys and the slider value. */
  current: number;
  /** Called on every move of a drag; the page shows it but does not remember it. */
  onChange: (share: number) => void;
  /** Called when a choice is final (drag end, button, key, double-click); the page remembers it. */
  onCommit: (share: number | null) => void;
}

/** What a drag needs, measured once when it starts. */
interface Drag {
  startY: number;
  tablesPx: number;
  calendarPx: number;
  latest: number | null;
}

function Chevron({ up }: { up: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={up ? "M6 15l6-6 6 6" : "M6 9l6 6 6-6"} />
    </svg>
  );
}

/**
 * The line between the tables and the calendar: drag it anywhere (all the way up hides the
 * tables, all the way down the calendar), or use the two buttons at its left (no tables, no
 * calendar); a double-click goes back to the default layout. Mouse and touch share the
 * pointer events.
 */
export function SplitHandle({ share, current, onChange, onCommit }: Props) {
  const { t } = useLang();
  const drag = useRef<Drag | null>(null);

  function startDrag(e: PointerEvent<HTMLDivElement>) {
    const tables = document.querySelector(TABLES_SELECTOR);
    const calendar = document.querySelector(CALENDAR_SELECTOR);
    if (tables === null || calendar === null) {
      return;
    }
    // Screen pixels from getBoundingClientRect: the CSS zoom is already in them, so it cancels
    // against the pointer's clientY.
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = {
      startY: e.clientY,
      tablesPx: tables.getBoundingClientRect().height,
      calendarPx: calendar.getBoundingClientRect().height,
      latest: null,
    };
  }

  function moveDrag(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (d === null) return;
    d.latest = shareFromDrag({
      tablesPx: d.tablesPx,
      calendarPx: d.calendarPx,
      deltaScreenPx: e.clientY - d.startY,
    });
    onChange(d.latest);
  }

  function endDrag() {
    const d = drag.current;
    drag.current = null;
    // A click without a move leaves the layout as it was.
    if (d !== null && d.latest !== null) {
      onCommit(d.latest);
    }
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const from = share ?? current;
    let next: number | null = null;
    // Up moves the line up: smaller tables.
    if (e.key === "ArrowUp") next = from - KEY_STEP;
    else if (e.key === "ArrowDown") next = from + KEY_STEP;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = 1;
    if (next === null) return;
    e.preventDefault();
    onCommit(Math.round(clampShare(next) * 1000) / 1000);
  }

  return (
    <div className="split">
      {/* biome-ignore lint/a11y/useSemanticElements: a focusable separator that holds the grip; <hr> cannot */}
      <div
        className="split-handle"
        role="separator"
        aria-orientation="horizontal"
        aria-label={t.dragToResize}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round((share ?? current) * 100)}
        tabIndex={0}
        title={t.dragToResize}
        onPointerDown={startDrag}
        onPointerMove={moveDrag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onKeyDown={onKeyDown}
        onDoubleClick={() => onCommit(null)}
      >
        <span className="split-grip" aria-hidden="true" />
      </div>
      <span className="split-btns">
        <button
          type="button"
          className="split-btn"
          aria-label={t.moreRoomForMatches}
          title={t.moreRoomForMatches}
          disabled={share === 0}
          onClick={() => onCommit(0)}
        >
          <Chevron up={true} />
        </button>
        <button
          type="button"
          className="split-btn"
          aria-label={t.fullTables}
          title={t.fullTables}
          disabled={share === 1}
          onClick={() => onCommit(1)}
        >
          <Chevron up={false} />
        </button>
      </span>
    </div>
  );
}
