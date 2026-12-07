"use client";

import { AnvilRoot } from "anvilui";
import "anvilui/styles.css";
import { ThemeColor } from "@/components/theme-color";
import { darkTheme, lightTheme } from "@/theme/theme";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <AnvilRoot
      className="app-root"
      storageKey="doable-color-mode"
      lightTheme={lightTheme}
      darkTheme={darkTheme}
    >
      <ThemeColor />
      {children}
    </AnvilRoot>
  );
}
