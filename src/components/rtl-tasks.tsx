"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { RTL_TASKS_COOKIE } from "@/lib/rtl-tasks";

type RtlTasks = { rtlTasks: boolean; setRtlTasks: (rtl: boolean) => void };

const RtlTasksContext = createContext<RtlTasks>({ rtlTasks: false, setRtlTasks: () => {} });

/**
 * Whether tasks (their rows and the title in their form) are shown right to
 * left, for titles in Hebrew or Arabic. Set in Settings > Appearance, and kept
 * per device in a cookie, like the theme.
 */
export function RtlTasksProvider({ initial, children }: { initial: boolean; children: ReactNode }) {
  const [rtlTasks, setState] = useState(initial);
  const setRtlTasks = (rtl: boolean) => {
    setState(rtl);
    document.cookie = `${RTL_TASKS_COOKIE}=${rtl ? "on" : "off"}; path=/; max-age=31536000; samesite=lax`;
  };
  return <RtlTasksContext value={{ rtlTasks, setRtlTasks }}>{children}</RtlTasksContext>;
}

export function useRtlTasks() {
  return useContext(RtlTasksContext);
}
