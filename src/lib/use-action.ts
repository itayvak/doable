"use client";

import { useState, useTransition } from "react";
import type { ActionResult } from "./types";

/**
 * Calls a server action that takes plain values (not FormData) and keeps its
 * errors, for forms whose state lives in React rather than in inputs. Like
 * useFormAction: `invalid(name)` / `error(name)` for each Field, `message`
 * for the form, and `clear(name)` once a field is edited.
 */
export function useAction<Args extends unknown[], Result extends ActionResult = ActionResult>(
  action: (...args: Args) => Promise<Result>,
  onSuccess?: (result: Extract<Result, { ok: true }>) => void,
) {
  const [result, setResult] = useState<ActionResult | null>(null);
  const [pending, startTransition] = useTransition();
  const errors = result && !result.ok ? (result.errors ?? {}) : {};

  return {
    pending,
    message: result && !result.ok ? result.message : undefined,
    error: (name: string) => errors[name],
    invalid: (name: string) => (errors[name] ? true : undefined),
    /** Clears one field's error (and the form message) after an edit. */
    clear(name: string) {
      if (result && !result.ok && (result.errors?.[name] || result.message)) {
        setResult({ ...result, message: undefined, errors: { ...result.errors, [name]: undefined } });
      }
    },
    reset: () => setResult(null),
    run(...args: Args) {
      startTransition(async () => {
        const next = await action(...args);
        setResult(next);
        if (next.ok) onSuccess?.(next as Extract<Result, { ok: true }>);
      });
    },
  };
}
