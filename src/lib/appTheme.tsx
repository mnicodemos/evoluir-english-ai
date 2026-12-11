import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

import { readStorage, writeStorage } from "@/lib/safeStorage";

export type AppTheme = "classic" | "google-dark";

type AppThemeContextValue = {
  theme: AppTheme;
  setTheme: (theme: AppTheme) => void;
};

const STORAGE_KEY = "evoluir-app-theme";
const AppThemeContext = createContext<AppThemeContextValue | null>(null);

function readInitialTheme(): AppTheme {
  return readStorage(STORAGE_KEY) === "google-dark" ? "google-dark" : "classic";
}

export function AppThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<AppTheme>(readInitialTheme);

  useEffect(() => {
    document.documentElement.dataset["appTheme"] = theme;
    if (theme === "classic") {
      document.querySelector('meta[name="theme-color"]')?.setAttribute("content", "#202124");
    }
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
