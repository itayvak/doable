"use client";

import { useConfetti, useSnackbar } from "anvilui";
import { setTaskDone } from "@/app/actions/tasks";

/** A small burst, so ticking off tasks doesn't get tiring. */
const DONE_CONFETTI = { count: 14, spread: 45, power: 0.35 };

/**
 * Marks a task done or not done. Completing one bursts confetti from `origin`
 * (the checkbox). Shows a snackbar and resolves to false if it fails.
 */
export function useSetTaskDone() {
  const confetti = useConfetti();
  const snackbar = useSnackbar();

  return async (id: string, done: boolean, origin?: Element | null) => {
    if (done && origin) confetti(origin, DONE_CONFETTI);
    const result = await setTaskDone(id, done);
    if (!result.ok) snackbar.show({ message: result.message ?? "Couldn't update the task." });
    return result.ok;
  };
}
