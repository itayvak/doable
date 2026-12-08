"use client";

import { useEffect } from "react";
import { useAnvil } from "anvilui";
import { useNarrow } from "@/lib/use-narrow";

/**
 * Keeps the browser's and installed app's status and navigation bars the
 * color of what's under them: the app bar's on narrow screens, the page's
 * on wide ones. The layout's `themeColor` follows the OS setting, which is
 * all the server knows; once the app knows the mode it actually shows (the
 * user can pick light or dark in the app), this sets every `theme-color` tag
 * to that mode's color.
 */
export function ThemeColor() {
  const { colorMode, darkTheme, lightTheme } = useAnvil();
  const narrow = useNarrow();
  const theme = colorMode === "dark" ? darkTheme : lightTheme;
  const color = narrow ? theme.container : theme.background;

  useEffect(() => {
    for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
      meta.content = color;
    }
  }, [color]);

  return null;
}
