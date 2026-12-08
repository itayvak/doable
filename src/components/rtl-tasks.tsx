"use client";

import { createContext, useContext, useOptimistic, useTransition, type ReactNode } from "react";
import { useSnackbar } from "anvilui";
import { setWorkspaceRtl } from "@/app/actions/workspaces";
import type { Workspace } from "@/lib/types";

type RtlTasks = { rtlTasks: boolean; setRtlTasks: (rtl: boolean) => void };

const RtlTasksContext = createContext<RtlTasks>({ rtlTasks: false, setRtlTasks: () => {} });

/**
 * Whether tasks (their rows and the title in their form) are shown right to
 * left, for titles in Hebrew or Arabic. Set per workspace in Settings >
 * Workspace; a change shows at once, and goes back if saving fails.
 */
export function RtlTasksProvider({ workspace, children }: { workspace: Workspace; children: ReactNode }) {
  const snackbar = useSnackbar();
  const [rtlTasks, setOptimistic] = useOptimistic(workspace.rtlTasks);
  const [, startTransition] = useTransition();
  const setRtlTasks = (rtl: boolean) => {
    startTransition(async () => {
      setOptimistic(rtl);
      const result = await setWorkspaceRtl(workspace.id, rtl);
      if (!result.ok) snackbar.show({ message: result.message ?? "Couldn't save the setting." });
    });
  };
  return <RtlTasksContext value={{ rtlTasks, setRtlTasks }}>{children}</RtlTasksContext>;
}

export function useRtlTasks() {
  return useContext(RtlTasksContext);
}
