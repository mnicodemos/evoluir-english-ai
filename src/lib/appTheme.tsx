import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

import { readStorage, writeStorage } from "@/lib/safeStorage";

export type AppTheme = "classic" | "google-dark";

type AppThemeContextValue = {
  theme: AppTheme;
  setTheme: (theme: AppTheme) => void;
};

export function appThemeColor(theme: AppTheme) {
  return theme === "google-dark" ? "#202124" : "#02060a";
}

const STORAGE_KEY = "evoluir-app-theme";
const AppThemeContext = createContext<AppThemeContextValue | null>(null);

function readInitialTheme(): AppTheme {
  return readStorage(STORAGE_KEY) === "google-dark" ? "google-dark" : "classic";
}

export function AppThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<AppTheme>(readInitialTheme);

  useEffect(() => {
    document.documentElement.dataset["appTheme"] = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", appThemeColor(theme));
    writeStorage(STORAGE_KEY, theme);
  }, [theme]);

  return (
    <AppThemeContext.Provider value={{ theme, setTheme }}>{children}</AppThemeContext.Provider>
  );
}

export function useAppTheme() {
  const context = useContext(AppThemeContext);
  if (!context) throw new Error("useAppTheme must be used inside AppThemeProvider");
  return context;
}
