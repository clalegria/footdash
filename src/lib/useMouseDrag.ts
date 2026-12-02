import { type RefObject, useEffect } from "react";
import { dragTargetSlot, isDrag, slotAt } from "./phonePager.js";

// After a release the strip glides to its page with snapping off; it snaps again once the
// scroll has been quiet this long.
const GLIDE_QUIET_MS = 150;

/**
 * Lets a mouse drag a swipe strip like a finger (touch keeps its own native scrolling).
 * While dragging the strip has the `dragging` class (index.css turns snapping off); on
 * release it glides to the nearest page, or the next or previous one after a long enough
 * drag, under the `gliding` class. A drag swallows the click that follows it, so a row
 * under the pointer is not picked.
 */
export function useMouseDrag(stripRef: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const strip = stripRef.current;
    if (strip === null) return;
    const el: HTMLElement = strip;

    let startX = 0;
    let startScroll = 0;
    let startSlot = 0;
    let dragging = false;
    let swallowClick = false;
    let glideTimer: number | undefined;

    function endGlide() {
      el.classList.remove("gliding");
    }

    function onGlideScroll() {
      window.clearTimeout(glideTimer);
      glideTimer = window.setTimeout(endGlide, GLIDE_QUIET_MS);
    }

    function onMove(event: PointerEvent) {
      if (event.pointerType !== "mouse") return;
      const delta = event.clientX - startX;
      if (!dragging) {
        if (!isDrag(delta)) return;
        dragging = true;
        el.classList.add("dragging");
        window.getSelection()?.removeAllRanges();
      }
      el.scrollLeft = startScroll - delta;
    }

    function onUp(event: PointerEvent) {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      if (!dragging) return;
      dragging = false;
      // The click (if any) follows the pointerup at once; stop listening for it after that.
      swallowClick = true;
      window.setTimeout(() => {
        swallowClick = false;
      }, 0);
      const width = el.clientWidth;
      const slotCount = width > 0 ? Math.round(el.scrollWidth / width) : 1;
      const target = dragTargetSlot(startSlot, event.clientX - startX, width, slotCount);
      el.classList.add("gliding");
      el.classList.remove("dragging");
      el.scrollTo({ left: target * width, behavior: "smooth" });
      onGlideScroll();
    }

    function onDown(event: PointerEvent) {
      if (event.pointerType !== "mouse" || event.button !== 0) return;
      const target = event.target;
      if (target instanceof HTMLElement) {
        // Not from a form control, nor from the scrollbar of a table scrolling inside.
        if (target.closest("select, input, textarea") !== null) return;
        // (An inline element has no client box: only a block can show a scrollbar. Client
        // sizes are in layout px, the pointer in screen px: divide the CSS zoom out.)
        const box = target.getBoundingClientRect();
        const scale = target.offsetWidth > 0 ? box.width / target.offsetWidth : 1;
        const x = (event.clientX - box.left) / scale;
        const y = (event.clientY - box.top) / scale;
        const onScrollbar =
          target.clientWidth > 0 &&
          target.clientHeight > 0 &&
          (x > target.clientLeft + target.clientWidth ||
            y > target.clientTop + target.clientHeight);
        if (onScrollbar) return;
      }
      window.clearTimeout(glideTimer);
      endGlide();
      startX = event.clientX;
      startScroll = el.scrollLeft;
      startSlot = slotAt(el.scrollLeft, el.clientWidth);
      dragging = false;
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onUp);
    }

    function onClickCapture(event: MouseEvent) {
      if (!swallowClick) return;
      swallowClick = false;
      event.stopPropagation();
      event.preventDefault();
    }

    // A dragged link or image would start the browser's own drag-and-drop.
    function onDragStart(event: DragEvent) {
      event.preventDefault();
    }

    el.addEventListener("pointerdown", onDown);
    el.addEventListener("click", onClickCapture, true);
    el.addEventListener("dragstart", onDragStart);
    el.addEventListener("scroll", onGlideScroll, { passive: true });
    return () => {
      window.clearTimeout(glideTimer);
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("click", onClickCapture, true);
      el.removeEventListener("dragstart", onDragStart);
      el.removeEventListener("scroll", onGlideScroll);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [stripRef]);
}
