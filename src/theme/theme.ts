import { baseDarkTheme, baseLightTheme, type Theme } from "anvilui";
import material from "./material-theme.json";

// The app's colors come from a Material Theme Builder export
// (material-theme.json). To change them, export a new theme and replace that
// file. Only the standard light and dark schemes are used.
//
// AnvilUI has fewer, differently named roles than Material 3. They're mapped
// the way AnvilUI's own base themes map the Material 3 baseline. Warning and
// success aren't in the export, so they keep AnvilUI's defaults.

type Scheme = typeof material.schemes.light;

function toAnvilTheme(s: Scheme, mode: "light" | "dark"): Theme {
  const light = mode === "light";
  return {
    ...(light ? baseLightTheme : baseDarkTheme),
    background: s.surface,
    onBackground: s.onSurface,
    onBackgroundMuted: s.onSurfaceVariant,
    container: light ? s.surfaceContainer : s.surfaceContainerHigh,
    onContainer: s.onSurface,
    surface: s.surfaceContainerLow,
    onSurface: light ? s.onSurfaceVariant : s.onSurface,
    outline: light ? s.outlineVariant : s.outline,
    divider: light ? s.surfaceContainerHighest : s.outlineVariant,
    primary: s.primary,
    onPrimary: s.onPrimary,
    primaryContainer: s.primaryContainer,
    onPrimaryContainer: s.onPrimaryContainer,
    tonal: s.secondaryContainer,
    onTonal: s.onSecondaryContainer,
    tonalContainer: s.secondaryContainer,
    onTonalContainer: light ? s.onSecondaryFixed : s.onSecondaryContainer,
    error: s.error,
    onError: s.onError,
    errorContainer: s.errorContainer,
    onErrorContainer: s.onErrorContainer,
    inverseSurface: s.inverseSurface,
    inverseOnSurface: s.inverseOnSurface,
    inversePrimary: s.inversePrimary,
  };
}

export const lightTheme = toAnvilTheme(material.schemes.light, "light");
export const darkTheme = toAnvilTheme(material.schemes.dark, "dark");
