"use client";

import { useRef, type PointerEvent } from "react";

/**
 * Lets the mouse scroll an element sideways by holding a button down on its
 * empty space (the element itself, not anything in it) and dragging, like
 * touch already does. Spread the handlers on the scrolling element.
 */
export function useDragScroll<T extends HTMLElement>() {
  const start = useRef<{ x: number; scrollLeft: number } | null>(null);

  const end = () => {
    start.current = null;
  };

  return {
    onPointerDown(event: PointerEvent<T>) {
      if (event.pointerType !== "mouse" || event.button !== 0) return;
      if (event.target !== event.currentTarget) return;
      // No text selection while dragging.
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      start.current = { x: event.clientX, scrollLeft: event.currentTarget.scrollLeft };
    },
    onPointerMove(event: PointerEvent<T>) {
      if (!start.current) return;
      event.currentTarget.scrollLeft = start.current.scrollLeft - (event.clientX - start.current.x);
    },
    onPointerUp: end,
    onPointerCancel: end,
  };
}
