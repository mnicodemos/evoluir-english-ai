import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { supabase } from "@/integrations/supabase/client";
import { getAppThemePreference, setAppThemePreference } from "@/lib/focusInvitationPreference";
import { readStorage, removeStorage, writeStorage } from "@/lib/safeStorage";

export type AppTheme = "classic" | "google-dark";

/** The theme every visitor sees while signed out (owner decision, 2026-12-11). */
export const DEFAULT_APP_THEME: AppTheme = "classic";
/** This device's copy of the signed-in account's theme, so a reload paints it at once. */
export const APP_THEME_STORAGE_KEY = "evoluir-app-theme";

const THEME_COLORS: Record<AppTheme, string> = {
  classic: "#02060a",
  "google-dark": "#202124",
};

type AppThemeContextValue = {
  theme: AppTheme;
  /** Applies at once and saves the choice to the signed-in account. */
  setTheme: (theme: AppTheme) => Promise<void>;
};

export function appThemeColor(theme: AppTheme) {
  return THEME_COLORS[theme];
}

export function normalizeAppTheme(value: unknown): AppTheme {
  return value === "google-dark" ? "google-dark" : DEFAULT_APP_THEME;
}

/**
 * Which theme to show (owner decision, 2026-12-11): the default while signed
 * out; signed in, the account's saved theme, or the default when the account
 * has none. A Soft choice made on this device before themes were saved to the
 * account is adopted once (`adopt`), so nobody loses it.
 */
export function resolveAppTheme(input: {
  signedIn: boolean;
  account: AppTheme | null;
  device: AppTheme | null;
}): { theme: AppTheme; adopt: boolean } {
  if (!input.signedIn) return { theme: DEFAULT_APP_THEME, adopt: false };
  if (input.account) return { theme: input.account, adopt: false };
  if (input.device && input.device !== DEFAULT_APP_THEME) {
    return { theme: input.device, adopt: true };
  }
  return { theme: DEFAULT_APP_THEME, adopt: false };
}

/**
 * Runs before the app starts, so the first paint already has the theme. Built
 * from the same key, values and colours the provider uses.
 */
export function appThemeBootstrapScript() {
  return `
    (function () {
      var path = window.location.pathname;
      var isPublicEntry = path === '/' || path === '/auth' || path.startsWith('/auth/');
      var storedTheme = null;
      try { storedTheme = window.localStorage.getItem(${JSON.stringify(APP_THEME_STORAGE_KEY)}); } catch (_) {}
      var colors = ${JSON.stringify(THEME_COLORS)};
      var theme = Object.prototype.hasOwnProperty.call(colors, storedTheme) ? storedTheme : ${JSON.stringify(DEFAULT_APP_THEME)};
      document.documentElement.dataset.appTheme = theme;
      if (isPublicEntry) document.documentElement.classList.add('dark');
      var themeColor = document.querySelector('meta[name="theme-color"]');
      if (themeColor) themeColor.setAttribute('content', colors[theme]);
    })();
  `;
}

/** Waits before each read of the account's theme: at once, then two retries. */
const THEME_READ_RETRY_MS = [0, 800, 2500] as const;

const AppThemeContext = createContext<AppThemeContextValue | null>(null);

function readDeviceTheme(): AppTheme | null {
  const stored = readStorage(APP_THEME_STORAGE_KEY);
  return stored === null ? null : normalizeAppTheme(stored);
}

function paintTheme(theme: AppTheme) {
  document.documentElement.dataset["appTheme"] = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", appThemeColor(theme));
}

export function AppThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<AppTheme>(
    () => readDeviceTheme() ?? DEFAULT_APP_THEME,
  );
  const userId = useRef<string | null>(null);
  /** A signed-in account whose theme could not be read yet. */
  const pendingUser = useRef<string | null>(null);

  useEffect(() => {
    paintTheme(theme);
  }, [theme]);

  useEffect(() => {
    let active = true;

    async function follow(nextUserId: string | null) {
      if (!active) return;
      if (!nextUserId) {
        // Signed out: the default theme, and nothing kept for the next person
        // who uses this device.
        userId.current = null;
        pendingUser.current = null;
        removeStorage(APP_THEME_STORAGE_KEY);
        setThemeState(DEFAULT_APP_THEME);
        return;
      }
      if (userId.current === nextUserId) return;
      userId.current = nextUserId;
      const device = readDeviceTheme();
      // The account's theme is read again a few times before giving up: one
      // failed read right after sign-in used to leave the default theme on for
      // the whole visit (test report, 2026-12-11: accounts with Soft saved
      // opened in Dark).
      let account: AppTheme | null = null;
      let read = false;
      for (const waitMs of THEME_READ_RETRY_MS) {
        if (waitMs > 0) await new Promise((resolve) => window.setTimeout(resolve, waitMs));
        if (!active || userId.current !== nextUserId) return;
        try {
          account = await getAppThemePreference(nextUserId);
          read = true;
          break;
        } catch {
          // Try again below.
        }
      }
      if (!active || userId.current !== nextUserId) return;
      if (!read) {
        // Still unreadable: keep what this device shows and let the next
        // sign-in event or tab focus ask again.
        userId.current = null;
        pendingUser.current = nextUserId;
        return;
      }
      pendingUser.current = null;
      const resolved = resolveAppTheme({ signedIn: true, account, device });
      writeStorage(APP_THEME_STORAGE_KEY, resolved.theme);
      setThemeState(resolved.theme);
      if (resolved.adopt) {
        void setAppThemePreference(nextUserId, resolved.theme).catch(() => undefined);
      }
    }

    void supabase.auth.getSession().then(({ data }) => follow(data.session?.user.id ?? null));
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "TOKEN_REFRESHED") return;
      // Never call Supabase inside this callback: it runs while the auth lock is held.
      const nextUserId = session?.user.id ?? null;
      window.setTimeout(() => void follow(nextUserId), 0);
    });
    // Coming back to the tab asks again for a theme that could not be read.
    const retryPending = () => {
      if (document.visibilityState === "visible" && pendingUser.current) {
        void follow(pendingUser.current);
      }
    };
    document.addEventListener("visibilitychange", retryPending);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", retryPending);
      data.subscription.unsubscribe();
    };
  }, []);

  const setTheme = useCallback(async (next: AppTheme) => {
    setThemeState(next);
    const current = userId.current ?? pendingUser.current;
    if (!current) return;
    writeStorage(APP_THEME_STORAGE_KEY, next);
    await setAppThemePreference(current, next);
  }, []);

  return (
    <AppThemeContext.Provider value={{ theme, setTheme }}>{children}</AppThemeContext.Provider>
  );
}

export function useAppTheme() {
  const context = useContext(AppThemeContext);
  if (!context) throw new Error("useAppTheme must be used inside AppThemeProvider");
  return context;
}
