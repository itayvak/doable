"use client";

import { useSyncExternalStore } from "react";

/** Where the app shell swaps the sidebar for the app bar (see globals.css). */
const NARROW = "(width < 840px)";

function subscribe(onChange: () => void) {
  const query = window.matchMedia(NARROW);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/** Whether the screen is narrow (phone-sized), following it as it's resized. False on the server. */
export function useNarrow() {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(NARROW).matches,
    () => false,
  );
}
