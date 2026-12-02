import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { realPageAt, slotAt, wrapTarget } from "../../lib/phonePager.js";
import { useMouseDrag } from "../../lib/useMouseDrag.js";

/** One page of the phone's top half: a key and what it shows. */
export type PagerPage = { key: string; node: ReactNode };

type Props = {
  pages: PagerPage[];
  /** A different value (the view) starts the strip again on its first page. */
  resetKey: string;
};

// A scroll gesture's last event is followed by this quiet time before the strip settles;
// `scrollend` is not in every browser.
const SETTLE_MS = 120;

/**
 * The strip itself. With two or more pages it holds a clone of the last page before the
 * first and of the first after the last: settling on a clone jumps (instantly, unseen) to
 * the real page, so swiping wraps around both ways.
 */
function Strip({ pages }: { pages: PagerPage[] }) {
  const count = pages.length;
  const looping = count > 1;
  const stripRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<number | undefined>(undefined);
  const [current, setCurrent] = useState(0);
  useMouseDrag(stripRef);

  // Opens on the first real page (slot 1 when there is a clone before it).
  useLayoutEffect(() => {
    const strip = stripRef.current;
    if (strip === null) return;
    strip.scrollTo({ left: looping ? strip.clientWidth : 0, behavior: "instant" });
  }, [looping]);

  useEffect(() => () => window.clearTimeout(timerRef.current), []);

  function settle() {
    const strip = stripRef.current;
    if (strip === null || strip.clientWidth === 0) return;
    // A mouse drag holding still on a clone must not jump the strip from under it.
    if (strip.classList.contains("dragging")) return;
    const slot = slotAt(strip.scrollLeft, strip.clientWidth);
    const jump = wrapTarget(slot, count);
    if (jump !== null) {
      strip.scrollTo({ left: jump * strip.clientWidth, behavior: "instant" });
    }
    setCurrent(realPageAt(jump ?? slot, count));
  }

  function onScroll() {
    const strip = stripRef.current;
    if (strip !== null) {
      setCurrent(realPageAt(slotAt(strip.scrollLeft, strip.clientWidth), count));
    }
    window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(settle, SETTLE_MS);
  }

  const first = pages[0];
  const last = pages[count - 1];

  return (
    <>
      <div className="pager" ref={stripRef} onScroll={onScroll}>
        {looping && last !== undefined ? (
          <div className="pager-page" key={`clone-before-${last.key}`} aria-hidden="true" inert>
            {last.node}
          </div>
        ) : null}
        {pages.map((page) => (
          <div className="pager-page" key={page.key}>
            {page.node}
          </div>
        ))}
        {looping && first !== undefined ? (
          <div className="pager-page" key={`clone-after-${first.key}`} aria-hidden="true" inert>
            {first.node}
          </div>
        ) : null}
      </div>
      {looping ? (
        <div className="pager-dots" aria-hidden="true">
          {pages.map((page, i) => (
            <i key={page.key} className={i === current ? "on" : undefined} />
          ))}
        </div>
      ) : null}
    </>
  );
}

/** The phone's top half: one page per column, swiped sideways, wrapping around. */
export function LeaguePager({ pages, resetKey }: Props) {
  // Remounting the strip resets it to the first page; a changed page count does too.
  return <Strip key={`${resetKey}:${pages.length}`} pages={pages} />;
}
