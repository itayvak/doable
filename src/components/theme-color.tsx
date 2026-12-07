"use client";

import { useEffect } from "react";
import { useAnvil } from "anvilui";

/**
 * Keeps the browser's and installed app's status and navigation bars the
 * color of the page. The layout's `themeColor` follows the OS setting, which
 * is all the server knows; once the app knows the mode it actually shows
 * (the user can pick light or dark in the app), this sets every
 * `theme-color` tag to that mode's background.
 */
export function ThemeColor() {
  const { colorMode, darkTheme, lightTheme } = useAnvil();
  const color = colorMode === "dark" ? darkTheme.background : lightTheme.background;

  useEffect(() => {
    for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
      meta.content = color;
    }
  }, [color]);

  return null;
}
