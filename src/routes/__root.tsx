import type { ErrorComponentProps } from "@tanstack/react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useLocation,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, useLayoutEffect, type ReactNode } from "react";

import { Toaster } from "@/components/ui/sonner";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { UiLangProvider, useUiLang } from "@/lib/uiLang";
import { uiPt } from "@/lib/uiDictionary";
import { AppThemeProvider } from "@/lib/appTheme";
import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { initSentry, setSentryUser } from "../lib/sentry";
import { captureReferralFromUrl, claimStoredReferral } from "../lib/referral/capture";

function NotFoundComponent() {
  const { lang } = useUiLang();
  const t = (label: string) => (lang === "pt" ? (uiPt[label] ?? label) : label);
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">{t("Page not found")}</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          {t("The page you're looking for doesn't exist or has been moved.")}
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            {t("Go home")}
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const { lang } = useUiLang();
  const t = (label: string) => (lang === "pt" ? (uiPt[label] ?? label) : label);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          {t("This page didn't load")}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {t("Something went wrong on our end. You can try refreshing or head back home.")}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            {t("Go home")}
          </a>
        </div>
      </div>
    </div>
  );
}

const useIsomorphicLayoutEffect = typeof document !== "undefined" ? useLayoutEffect : useEffect;

function ScrollToTop() {
  const location = useLocation();
  useIsomorphicLayoutEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [location.pathname]);
  return null;
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      // Fallback title: the signed-in area renders in the browser only
      // (ssr: false), so its HTML would otherwise arrive without any title.
      { title: "English AI" },
      {
        name: "viewport",
        content:
          "width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover",
      },
      { property: "og:type", content: "website" },
      { property: "og:site_name", content: "English AI" },
      // The app's own dark background, so the phone's status bar blends in.
      { name: "theme-color", content: "#02060a" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700&family=Sora:wght@500;600;700&display=swap",
      },
      // Browser tab only (user request): the owner's symbol without a background,
      // dark strokes on light tabs and light strokes on dark ones. The app icon
      // (apple-touch-icon, manifest) stays as it is.
      {
        rel: "icon",
        href: "/favicon-light.png?v=16",
        type: "image/png",
        media: "(prefers-color-scheme: light)",
      },
      {
        rel: "icon",
        href: "/favicon.png?v=16",
        type: "image/png",
        media: "(prefers-color-scheme: dark)",
      },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png?v=13" },
      { rel: "manifest", href: "/site.webmanifest?v=16" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR">
      <head>
        <style>{`html { background-color: #1c1b1f; transition: background-color 180ms ease-out; } body { background-color: transparent; }`}</style>
        <HeadContent />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function () {
                var path = window.location.pathname;
                var isPublicEntry = path === '/' || path === '/auth' || path.startsWith('/auth/');
                var storedTheme = null;
                try { storedTheme = window.localStorage.getItem('evoluir-app-theme'); } catch (_) {}
                var theme = storedTheme === 'google-dark' ? 'google-dark' : 'classic';
                document.documentElement.dataset.appTheme = theme;
                if (isPublicEntry) {
                  document.documentElement.classList.toggle('dark', theme === 'google-dark');
                }
                var themeColor = document.querySelector('meta[name="theme-color"]');
                if (themeColor && theme === 'classic') themeColor.setAttribute('content', '#f7f5ff');
                else if (themeColor) themeColor.setAttribute('content', '#202124');
              })();
            `,
          }}
        />
      </head>
      <body>
        <UiLangProvider>
          <AppThemeProvider>{children}</AppThemeProvider>
        </UiLangProvider>
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();
  const location = useLocation();

  // In-app notifications belong to the page that triggered them. Dismiss every
  // visible toast when the student navigates to a different route so a message
  // from My Mistakes, Vocabulary, Focus, etc. cannot linger on another screen.
  useEffect(() => {
    toast.dismiss();
  }, [location.pathname]);

  // Indique e Ganhe: remember ?ref= and attach it once the new account signs in.
  useEffect(() => {
    captureReferralFromUrl();
    void claimStoredReferral();
  }, [location.pathname]);

  useEffect(() => {
    initSentry();

    // Keep one app-wide listener for profile changes. Study-plan preferences are
    // consumed by several routes; updating only the profile cache in the editor
    // does not notify other tabs/devices or refresh their derived queries.
    let profileChannel: ReturnType<typeof supabase.channel> | null = null;
    let subscribedUserId: string | null = null;
    let active = true;
    const subscriptionId = crypto.randomUUID();
    const syncProfileSubscription = (userId: string | null) => {
      if (!active) return;
      if (subscribedUserId === userId) return;
      if (profileChannel) {
        void supabase.removeChannel(profileChannel);
        profileChannel = null;
      }
      subscribedUserId = userId;
      if (!userId) return;

      profileChannel = supabase
        .channel(`profile-sync-${userId}-${subscriptionId}`)
        .on(
          "postgres_changes",
          { event: "UPDATE", schema: "public", table: "profiles", filter: `id=eq.${userId}` },
          ({ new: updatedProfile }) => {
            const previous = queryClient.getQueryData<Record<string, unknown>>(["profile"]);
            const preferenceFields = [
              "goal",
              "daily_minutes",
              "study_days_per_week",
              "study_days",
              "study_focus",
              "level",
            ] as const;
            const preferencesChanged =
              !previous ||
              preferenceFields.some(
                (field) =>
                  JSON.stringify(previous[field]) !== JSON.stringify(updatedProfile[field]),
              );

            queryClient.setQueryData(["profile"], (current: unknown) =>
              current && typeof current === "object"
                ? { ...current, ...updatedProfile }
                : updatedProfile,
            );

            // Only preference changes affect the study-plan consumers. Avoid
            // refetching unrelated route data for routine profile updates.
            if (preferencesChanged) {
              void queryClient.invalidateQueries({
                predicate: (query) => query.queryKey[0] !== "profile",
              });
            }
          },
        )
        .subscribe();
    };

    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      const userId = data.session?.user.id ?? null;
      setSentryUser(userId);
      syncProfileSubscription(userId);
    });
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      const userId = session?.user.id ?? null;
      setSentryUser(userId);
      syncProfileSubscription(userId);
      // A reset link may land on any page (e.g. the Site URL when /reset-password
      // is not an allowed redirect): always finish on the new-password screen.
      if (event === "PASSWORD_RECOVERY" && window.location.pathname !== "/reset-password") {
        void router.navigate({ to: "/reset-password", replace: true });
        return;
      }
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      router.invalidate();
      if (event !== "SIGNED_OUT") queryClient.invalidateQueries();
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
      if (profileChannel) void supabase.removeChannel(profileChannel);
    };
  }, [router, queryClient]);

  // No pinch zoom (user request, 2026-10-23: students enlarged the screen by
  // accident; it still happened with the viewport meta alone). The CSS
  // touch-action covers Android; iPhones ignore user-scalable=no, so their
  // pinch (Safari's gesture events and any two-finger move) is cancelled here.
  useEffect(() => {
    const block = (event: Event) => event.preventDefault();
    const blockPinch = (event: TouchEvent) => {
      if (event.touches.length > 1) event.preventDefault();
    };
    const gestures = ["gesturestart", "gesturechange", "gestureend"] as const;
    for (const name of gestures) document.addEventListener(name, block);
    document.addEventListener("touchmove", blockPinch, { passive: false });
    return () => {
      for (const name of gestures) document.removeEventListener(name, block);
      document.removeEventListener("touchmove", blockPinch);
    };
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <ScrollToTop />
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <Outlet />
      <Toaster
        className="dashboard-shell dark"
        position="top-right"
        mobileOffset={{ top: "calc(env(safe-area-inset-top) + 0.75rem)" }}
      />
    </QueryClientProvider>
  );
}
