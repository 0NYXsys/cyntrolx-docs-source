import { createContext, useContext } from "react";
import type { ReactNode } from "react";

import { createAdaptiveSurfacePalette } from "@/lib/utils/create-adaptive-surface-palette";

export type AccessFormTheme = ReturnType<typeof createAdaptiveSurfacePalette>;

const defaultTheme = createAdaptiveSurfacePalette(undefined);

const AccessFormThemeContext = createContext<AccessFormTheme>(defaultTheme);

// Modified for CyntrolX Docs (2026-11-14): without a stored accent the access
// form uses the product surface (#08070d) and a violet primary button.
export function createAccessFormTheme(accentColor: string | null | undefined) {
  if (accentColor) return createAdaptiveSurfacePalette(accentColor);
  return {
    ...createAdaptiveSurfacePalette("#08070d"),
    ctaBgColor: "#713dff",
    ctaTextColor: "#ffffff",
  };
}

export function AccessFormThemeProvider({
  value,
  children,
}: {
  value: AccessFormTheme;
  children: ReactNode;
}) {
  return (
    <AccessFormThemeContext.Provider value={value}>
      {children}
    </AccessFormThemeContext.Provider>
  );
}

export function useAccessFormTheme() {
  return useContext(AccessFormThemeContext);
}
