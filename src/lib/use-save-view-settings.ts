"use client";

import { useEffect, useRef, type RefObject } from "react";
import { useSnackbar } from "anvilui";
import { saveViewSettings } from "@/app/actions/views";
import type { ViewSettings } from "./types";

/** How long after the last change the settings are saved, so typing a number saves once. */
const SAVE_DELAY_MS = 600;

type Pending = { viewId: string; json: string };

/**
 * Saves a view's filters, sort and "Show completed tasks" as they change: a
 * moment after the last change, or at once when the page is left (Next.js
 * hides the page, which runs effect cleanups). Does nothing without a view.
 */
export function useSaveViewSettings(viewId: string | null, settings: ViewSettings) {
  const snackbar = useSnackbar();
  const json = JSON.stringify(settings);
  // What the server has.
  const saved = useRef(json);
  // Changes not sent yet.
  const pending = useRef<Pending | null>(null);
  const onError = useRef(snackbar.show);
  useEffect(() => {
    onError.current = snackbar.show;
  });

  useEffect(() => {
    if (!viewId || json === saved.current) {
      pending.current = null;
      return;
    }
    pending.current = { viewId, json };
    const timer = setTimeout(() => flush(pending, saved, onError), SAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [viewId, json]);

  // Leaving the page doesn't wait for the delay.
  useEffect(() => () => flush(pending, saved, onError), []);
}

function flush(
  pending: RefObject<Pending | null>,
  saved: RefObject<string>,
  onError: RefObject<(options: { message: string }) => void>,
) {
  const next = pending.current;
  if (!next) return;
  pending.current = null;
  saved.current = next.json;
  saveViewSettings(next.viewId, JSON.parse(next.json)).then(
    (result) => {
      if (!result.ok) onError.current({ message: result.message ?? "Couldn't save the view." });
    },
    () => onError.current({ message: "Couldn't save the view." }),
  );
}
