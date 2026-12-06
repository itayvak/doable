"use client";

import { AnvilRoot } from "anvilui";
import "anvilui/styles.css";
import { darkTheme, lightTheme } from "@/theme/theme";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <AnvilRoot
      className="app-root"
      storageKey="doable-color-mode"
      lightTheme={lightTheme}
      darkTheme={darkTheme}
    >
      {children}
    </AnvilRoot>
  );
}
