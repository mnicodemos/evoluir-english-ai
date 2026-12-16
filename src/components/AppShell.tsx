import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useLocation, useNavigate, useRouter } from "@tanstack/react-router";
import {
  BookOpen,
  BookOpenText,
  Briefcase,
  Clapperboard,
  CalendarCheck,
  Compass,
  Crown,
  Gift,
  GraduationCap,
  Headphones,
  House,
  LifeBuoy,
  LogOut,
  Menu,
  MessageSquareText,
  Mic,
  PenLine,
  Sparkles,
  SpellCheck,
  Sprout,
  Target,
  Trophy,
  Video,
} from "lucide-react";
import {
  Fragment,
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type TouchEvent,
} from "react";

import { FocusController } from "@/components/focus/FocusWidget";
import { Button } from "@/components/ui/button";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Logo } from "@/components/Logo";
import { Footer } from "@/components/Footer";
import { ProfileMenu } from "@/components/ProfileMenu";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { supabase } from "@/integrations/supabase/client";
import { registerAppServiceWorker } from "@/lib/firebaseConfig";
import { stopSpeaking } from "@/lib/speech";
import { retryPendingPedagogicalWrites } from "@/lib/pedagogy/dualWrite.functions";
import { sendActivityPush } from "@/lib/push.functions";
import { useUiLang } from "@/lib/uiLang";
import { uiPt } from "@/lib/uiDictionary";
import { graphitePanelClass } from "@/lib/surfaces";
import { cn } from "@/lib/utils";
import { useActivityIndicators } from "@/hooks/useActivityIndicators";
import { useLessonRound } from "@/hooks/useLessonRound";
import { readStorage, writeStorage } from "@/lib/safeStorage";
import { useProfile } from "@/hooks/useProfile";
import { getPushNotificationsEnabled } from "@/lib/focusInvitationPreference";
import { studyToday } from "@/lib/today";

// Mobile sheet menu: excludes the four items already in the bottom navigation bar.
// My Subscription sits with the settings rows at the bottom, as on desktop.
// Same groups and order as the desktop sidebar (Plan / Practice / With EVO),
// so the student learns one map; bottom-tab items stay out of the sheet.
const mobileSheetNav = [
  { to: "/life", label: "Life+ AI", icon: Sprout, group: "Plan" },
  { to: "/study-plan", label: "Study Plan", icon: CalendarCheck },
  { to: "/learning", label: "Learning", icon: GraduationCap },
  { to: "/adventures", label: "English Adventures", icon: Compass },
  { to: "/business", label: "Business English", icon: Briefcase },
  { to: "/vocabulary", label: "Vocabulary", icon: BookOpen, group: "Practice" },
  { to: "/listening", label: "Listening", icon: Headphones },
  { to: "/reading", label: "Reading", icon: BookOpenText },
  { to: "/writing", label: "Writing", icon: PenLine },
  { to: "/mistakes", label: "My mistakes", icon: SpellCheck },
  { to: "/league", label: "Weekly league", icon: Trophy },
  // Shorts are one of the app's flagships (owner request, 2026-11-01).
  { to: "/shorts", label: "Shorts", icon: Clapperboard, group: "With EVO" },
] as const;

// One list in study order, in small titled groups: plan, practise, talk with
// EVO. The weekly league opens from the Dashboard header (user request: not in
// the desktop sidebar); the phone menu keeps it.
// My Progress opens from the Dashboard's Today's Progress card; My
// Subscription lives with the settings rows at the bottom.
// `group` is the title above a group's first item ("" draws a plain divider).
const dashboardSidebarNav = [
  { to: "/dashboard", label: "Home", icon: House },
  // Life+ AI holds the goals (user decision): Today, Goals, Routine, Habits, Life Coach.
  { to: "/life", label: "Life+ AI", icon: Sprout, group: "Plan" },
  { to: "/study-plan", label: "Study Plan", icon: CalendarCheck },
  { to: "/learning", label: "Learning", icon: GraduationCap },
  { to: "/vocabulary", label: "Vocabulary", icon: BookOpen, group: "Practice" },
  { to: "/listening", label: "Listening", icon: Headphones },
  { to: "/reading", label: "Reading", icon: BookOpenText },
  { to: "/writing", label: "Writing", icon: PenLine },
  { to: "/mistakes", label: "My mistakes", icon: SpellCheck },
  // Shorts open the With EVO group (owner request, 2026-11-01: one of the
  // app's flagships, so it gets its own sidebar row).
  { to: "/shorts", label: "Shorts", icon: Clapperboard, group: "With EVO" },
  { to: "/coach", label: "AI Speaking", icon: MessageSquareText },
  { to: "/call", label: "Video call", icon: Video },
  { to: "/teacher", label: "AI Teacher", icon: Sparkles },
] as const;

/**
 * Exactly one nav item lit at a time: exact match, except sections with
 * sub-routes (Learning lessons, Life+ tabs) which keep their parent lit.
 */
function navActiveOptions(to: string) {
  return { exact: to !== "/learning" && to !== "/life" };
}

/** The Goals screen is a Life+ AI tab, so the Life+ AI menu item stays lit there. */
function lifeTabOpen(pathname: string, to: string) {
  return to === "/life" && pathname.startsWith("/goals");
}

const browserPageTitles: Array<[string, string]> = [
  ["/learning/videos", "Extra learning videos"],
  ["/learning/review", "Flashcard review"],
  ["/learning/final-test", "Final Test"],
  ["/learning/unit-test", "Unit test"],
  ["/learning/", "Learning"],
  ["/dashboard", "Home"],
  ["/life/coach", "Life Coach"],
  ["/life/habits", "Habits"],
  ["/life/routine", "Routine"],
  ["/life/decisions", "Decisions"],
  ["/life/guide", "Life+ AI guide"],
  ["/life", "Life+ AI"],
  ["/goals", "Life+ AI"],
  ["/study-plan", "Study Plan"],
  ["/learning", "Learning"],
  ["/vocabulary", "Vocabulary"],
  ["/listening", "Listening"],
  ["/reading", "Reading"],
  ["/writing", "Writing"],
  ["/mistakes", "My mistakes"],
  ["/shorts", "Shorts"],
  ["/coach", "AI Speaking"],
  ["/call", "Video call"],
  ["/teacher", "AI Teacher"],
  ["/guide", "App guide"],
  ["/help", "Help & Support"],
  ["/premium", "My Subscription"],
  ["/referral", "Refer and earn"],
  ["/business", "Business English"],
  ["/league", "Weekly league"],
  ["/progress", "My Progress"],
];

function browserTitleForPath(pathname: string, translate: (label: string) => string) {
  const match = browserPageTitles.find(
    ([path]) => pathname === path || (path.endsWith("/") && pathname.startsWith(path)),
  );
  return match ? translate(match[1]) : "Evoluir+ English AI";
}

// Translation and notification controls moved here from the dashboard reflection
// block: one home in the sidebar (desktop) and the sheet menu (mobile).
function UtilityButtons({ compact = false }: { compact?: boolean }) {
  const { lang, setLang } = useUiLang();
  const t = (label: string) => (lang === "pt" ? (uiPt[label] ?? label) : label);

  function toggleLang() {
    setLang(lang === "pt" ? "en" : "pt");
  }

  // Push settings live inside Profile; this is the clearly labelled language control.
  return (
    <Button
      variant="ghost"
      aria-label={`${t("Change language")}: ${lang === "pt" ? "Português" : "English"}`}
      title={lang === "pt" ? "Português" : "English"}
      className={cn(
        "w-full min-w-0 justify-center px-1 text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-foreground",
        compact ? "h-6 rounded-md py-0" : "h-9 rounded-lg",
      )}
      onClick={toggleLang}
      data-testid="ui-lang-toggle"
    >
      <span className="flex min-w-0 items-center justify-center gap-2 text-[11px] font-semibold tracking-tight">
        <span
          aria-hidden="true"
          className={cn(
            "rounded px-1 py-0.5",
            lang === "pt" ? "bg-sidebar-accent text-sidebar-foreground" : "opacity-50",
          )}
        >
          🇧🇷 PT
        </span>
        <span className="text-sidebar-foreground/35">·</span>
        <span
          aria-hidden="true"
          className={cn(
            "rounded px-1 py-0.5",
            lang === "en" ? "bg-sidebar-accent text-sidebar-foreground" : "opacity-50",
          )}
        >
          🇺🇸 EN
        </span>
      </span>
    </Button>
  );
}

type MobileNavigationMenuProps = {
  translate: (label: string) => string;
  studentLevel?: string | null | undefined;
  className?: string;
  presentation?: "menu" | "bottom-tab";
  bottomLabel?: string;
};

export function MobileNavigationMenu({
  translate,
  studentLevel,
  className,
  presentation = "menu",
  bottomLabel = "More",
}: MobileNavigationMenuProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const pathname = useLocation().pathname;
  const [open, setOpen] = useState(false);
  const normalizedLevel = studentLevel?.trim().toUpperCase();
  const isA1A2 = normalizedLevel === "A1" || normalizedLevel === "A2";
  const isB1ToC2 = ["B1", "B2", "C1", "C2"].includes(normalizedLevel ?? "");
  const visibleMobileSheetNav = mobileSheetNav.filter((item) => {
    const hideBusinessForA1A2 = item.to === "/business" && isA1A2;
    const hideAdventuresForB1ToC2 = item.to === "/adventures" && isB1ToC2;
    return !hideBusinessForA1A2 && !hideAdventuresForB1ToC2;
  });
  // The More button lights up when the current route belongs to one of its
  // own sections (the four bottom tabs stay responsible for themselves).
  const moreActive =
    pathname.startsWith("/premium") ||
    pathname.startsWith("/goals") ||
    visibleMobileSheetNav.some((item) => pathname.startsWith(item.to));
  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    // Only this device (user report, 2026-10-17): Supabase's default "global"
    // scope also ended the student's sessions on every other phone or computer,
    // and made the signed-in CI tests of parallel runs log each other out.
    await supabase.auth.signOut({ scope: "local" });
    navigate({ to: "/auth", replace: true });
  }

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        {presentation === "bottom-tab" ? (
          <Button
            variant="ghost"
            aria-label={translate("Open menu")}
            className={cn(
              "h-full min-w-0 flex-col items-center justify-start gap-0.5 rounded-none px-0 pt-2.5 [&_svg]:size-6",
              moreActive ? "text-brand-green" : "text-muted-foreground",
              className,
            )}
          >
            <Menu strokeWidth={2.25} />
            <span className="pb-0.5 text-[10px] font-medium leading-none">{bottomLabel}</span>
          </Button>
        ) : (
          <Button
            variant="ghost"
            size="icon"
            aria-label={translate("Open menu")}
            className={cn("size-10 shrink-0", className)}
          >
            <Menu className="size-5" />
          </Button>
        )}
      </SheetTrigger>
      <SheetContent
        side="left"
        // Translucent graphite like Weather talk and the bell (user request), over
        // a lighter dim so the page shows through.
        overlayClassName="bg-black/30"
        className={cn(
          "dashboard-shell dark flex w-[min(15.5rem,78vw)] flex-col gap-0 px-4 py-3 text-sidebar-foreground",
          graphitePanelClass,
          "rounded-none border-y-0 border-l-0",
        )}
      >
        {/* No divider or extra gap under the logo (user request, 2026-10-23: the
            empty band pushed the items down). */}
        <SheetHeader className="pb-0.5 text-left">
          <SheetTitle className="flex items-center gap-2 text-sidebar-foreground">
            <Logo className="size-[3.32rem] shrink-0" />
            <span className="font-display text-base font-semibold">English AI</span>
          </SheetTitle>
        </SheetHeader>
        <nav className="grid gap-0.5 overflow-y-auto pb-1.5 pt-0.5">
          {visibleMobileSheetNav.map((item) => {
            return (
              <div key={item.to}>
                {"group" in item && item.group ? (
                  <p className="px-2.5 pb-1 pt-3 text-[10px] font-semibold uppercase tracking-wider text-sidebar-foreground/45">
                    {translate(item.group)}
                  </p>
                ) : null}
                <SheetClose asChild>
                  <Link
                    to={item.to}
                    activeOptions={navActiveOptions(item.to)}
                    className="grid min-h-10 grid-cols-[2rem_minmax(0,1fr)] items-center gap-2 rounded-lg px-2.5 text-sm font-medium transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground"
                    activeProps={{ className: "bg-sidebar-accent text-brand-green" }}
                    inactiveProps={{
                      className: lifeTabOpen(pathname, item.to)
                        ? "bg-sidebar-accent text-brand-green"
                        : "text-sidebar-foreground/75",
                    }}
                  >
                    <item.icon className="size-5 shrink-0" />
                    <span className="min-w-0 break-words leading-tight [overflow-wrap:anywhere]">
                      {translate(item.label)}
                    </span>
                  </Link>
                </SheetClose>
              </div>
            );
          })}
        </nav>
        <div className="mt-auto border-t border-sidebar-border pt-2">
          <SheetClose asChild>
            <Link
              to="/help"
              className="flex h-10 w-full min-w-0 items-center gap-2 rounded-lg px-2 text-sm transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground"
              activeProps={{ className: "bg-sidebar-accent text-brand-green" }}
              inactiveProps={{
                className:
                  pathname === "/guide"
                    ? "bg-sidebar-accent text-brand-green"
                    : "text-sidebar-foreground/70",
              }}
            >
              <LifeBuoy className="size-5 shrink-0 text-sky-400" />
              <span className="min-w-0 break-words text-left leading-tight [overflow-wrap:anywhere]">
                {translate("Help & Support")}
              </span>
            </Link>
          </SheetClose>
          <SheetClose asChild>
            <Link
              to="/premium"
              className="flex h-10 w-full min-w-0 items-center gap-2 rounded-lg px-2 text-sm transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground"
              activeProps={{ className: "text-brand-green" }}
              inactiveProps={{ className: "text-sidebar-foreground/70" }}
            >
              <Crown className="size-5 shrink-0 text-amber-400" />
              <span className="min-w-0 break-words text-left leading-tight [overflow-wrap:anywhere]">
                {translate("My Subscription")}
              </span>
            </Link>
          </SheetClose>
          <SheetClose asChild>
            <Link
              to="/referral"
              className="flex h-10 w-full min-w-0 items-center gap-2 rounded-lg px-2 text-sm transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground"
              activeProps={{ className: "text-brand-green" }}
              inactiveProps={{ className: "text-sidebar-foreground/70" }}
            >
              <Gift className="size-5 shrink-0 text-pink-400" />
              <span className="min-w-0 break-words text-left leading-tight [overflow-wrap:anywhere]">
                {translate("Refer and earn")}
              </span>
            </Link>
          </SheetClose>
          <SheetClose asChild>
            <Button
              variant="ghost"
              className="h-10 w-full justify-start gap-2 rounded-lg px-2 text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-foreground"
              onClick={signOut}
            >
              <LogOut className="size-5 text-rose-400" />
              {translate("Sign out")}
            </Button>
          </SheetClose>
          {/* The same profile card as the desktop sidebar (user request); the
              menu stays open behind the profile dialog. */}
          <ProfileMenu
            presentation="mobile-menu"
            toolbar={<UtilityButtons compact />}
            onAdminNavigate={() => setOpen(false)}
          />
        </div>
      </SheetContent>
    </Sheet>
  );
}

type ShellOptions = {
  dashboardLayout: boolean;
  mobileOneScreen: boolean;
  desktopOneScreen: boolean;
};
type ShellHost = { register: (options: ShellOptions) => () => void };
const ShellHostContext = createContext<ShellHost | null>(null);

/**
 * One shell for every signed-in page (product review, 2026-11-13: each page
 * used to mount its own menu, bars and footer, so they were redrawn on every
 * page change). The authenticated layout renders this once around <Outlet />;
 * a page's <AppShell> only tells it which layout options to use. Pages with
 * no <AppShell> (onboarding, redirects) get no menu or bars.
 */
/** The pages of the menu, whose code is loaded ahead once the app is idle. */
const PRELOAD_PAGES = [
  "/dashboard",
  "/learning",
  "/vocabulary",
  "/listening",
  "/reading",
  "/writing",
  "/mistakes",
  "/coach",
  "/teacher",
  "/shorts",
  "/life",
  "/league",
  "/progress",
  "/study-plan",
  "/premium",
] as const;

/**
 * Loads the code of the menu's pages in the background, one at a time, a
 * moment after the app opens (owner report, 2026-12-13: on a page change the
 * previous page stayed up, then a loader, while the next page's code came).
 * Only code: each page still reads its own data when opened. Skipped on a
 * data-saver connection.
 */
function usePreloadMenuPages() {
  const router = useRouter();
  useEffect(() => {
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } })
      .connection;
    if (connection?.saveData) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      for (const to of PRELOAD_PAGES) {
        if (cancelled) return;
        await router.preloadRoute({ to }).catch(() => undefined);
        await new Promise((resolve) => window.setTimeout(resolve, 150));
      }
    }, 2500);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [router]);
}

export function AppShellHost({ children }: { children: ReactNode }) {
  const [entries, setEntries] = useState<Array<{ id: number; options: ShellOptions }>>([]);
  const nextId = useRef(0);
  const host = useRef<ShellHost>({
    register: (options) => {
      const id = ++nextId.current;
      setEntries((list) => [...list, { id, options }]);
      return () => setEntries((list) => list.filter((entry) => entry.id !== id));
    },
  }).current;
  const active = entries[entries.length - 1]?.options;
  usePreloadMenuPages();
  return (
    <ShellHostContext.Provider value={host}>
      <AppShellContent
        bare={!active}
        dashboardLayout={active?.dashboardLayout ?? false}
        mobileOneScreen={active?.mobileOneScreen ?? false}
        desktopOneScreen={active?.desktopOneScreen ?? false}
      >
        {children}
      </AppShellContent>
    </ShellHostContext.Provider>
  );
}

export function AppShell({
  children,
  dashboardLayout = false,
  mobileOneScreen = false,
  desktopOneScreen = false,
}: {
  children: ReactNode;
  dashboardLayout?: boolean;
  /** Opt-in: drops the page footer on mobile so the screen fits one viewport. */
  mobileOneScreen?: boolean;
  /** Opt-in: from xl the shell is one screen tall (footer included) and main
   *  hands its height to the page, which fills it (xl:flex-1 xl:min-h-0). */
  desktopOneScreen?: boolean;
}) {
  const host = useContext(ShellHostContext);
  useLayoutEffect(() => {
    if (!host) return;
    return host.register({ dashboardLayout, mobileOneScreen, desktopOneScreen });
  }, [host, dashboardLayout, mobileOneScreen, desktopOneScreen]);
  if (host) return <>{children}</>;
  return (
    <AppShellContent
      bare={false}
      dashboardLayout={dashboardLayout}
      mobileOneScreen={mobileOneScreen}
      desktopOneScreen={desktopOneScreen}
    >
      {children}
    </AppShellContent>
  );
}

function AppShellContent({
  children,
  bare,
  dashboardLayout,
  mobileOneScreen,
  desktopOneScreen,
}: {
  children: ReactNode;
  bare: boolean;
  dashboardLayout: boolean;
  mobileOneScreen: boolean;
  desktopOneScreen: boolean;
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const { lang } = useUiLang();
  const { data: profile } = useProfile();
  const pushPreference = useQuery({
    queryKey: ["push-notifications-enabled", profile?.id],
    enabled: !!profile?.id,
    queryFn: () => getPushNotificationsEnabled(profile!.id),
    staleTime: 60_000,
  });
  const activityIndicators = useActivityIndicators();
  const translate = (label: string) => (lang === "pt" ? (uiPt[label] ?? label) : label);

  // Keep the browser tab synchronized with the current page and sidebar naming.
  useEffect(() => {
    const pageTitle = browserTitleForPath(location.pathname, translate);
    const title =
      pageTitle === "Evoluir+ English AI" ? pageTitle : `${pageTitle} | Evoluir+ English AI`;
    const apply = () => {
      if (document.title !== title) document.title = title;
    };
    apply();
    // A page's own English title arrives after this effect when its code loads
    // late, and used to replace the translated one (test report, 2026-12-11:
    // "My Study Plan", "Learning Center", "Lesson" on a Portuguese screen).
    const observer = new MutationObserver(apply);
    observer.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => observer.disconnect();
  }, [location.pathname, lang]);

  // Mobile swipe between the four destinations already shown in the bottom bar.
  // Keep navigation route-driven so the bottom bar stays in sync.
  const mainSwipeTabs = ["/dashboard", "/teacher", "/coach", "/call"] as const;
  const touchStart = useRef<{ x: number; y: number; target: EventTarget | null } | null>(null);

  function handleMainTouchStart(event: TouchEvent<HTMLElement>) {
    if (window.matchMedia("(min-width: 1024px)").matches || event.touches.length !== 1) {
      touchStart.current = null;
      return;
    }
    const touch = event.touches[0];
    if (!touch) {
      touchStart.current = null;
      return;
    }
    touchStart.current = {
      x: touch.clientX,
      y: touch.clientY,
      target: event.target,
    };
  }

  function handleMainTouchEnd(event: TouchEvent<HTMLElement>) {
    const start = touchStart.current;
    touchStart.current = null;
    if (!start || window.matchMedia("(min-width: 1024px)").matches) return;

    const target = start.target instanceof Element ? start.target : null;
    if (
      target?.closest(
        'a, button, input, textarea, select, [role="button"], [role="slider"], video, audio, [data-no-swipe]',
      )
    ) {
      return;
    }

    const touch = event.changedTouches[0];
    if (!touch) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) < 72 || Math.abs(dx) < Math.abs(dy) * 1.35) return;

    const currentIndex = mainSwipeTabs.indexOf(location.pathname as (typeof mainSwipeTabs)[number]);
    if (currentIndex < 0) return;
    const nextIndex = currentIndex + (dx < 0 ? 1 : -1);
    const nextTab = mainSwipeTabs[nextIndex];
    if (!nextTab) return;
    void navigate({ to: nextTab });
  }

  // Stop any playing audio (flashcards, listening, vocabulary, AI voice) on page change.
  useEffect(() => {
    stopSpeaking();
  }, [location.pathname]);

  // Offline support: the service worker keeps the app and saved words available
  // without a connection. Installed after the first screen, never blocking it.
  useEffect(() => {
    const timer = window.setTimeout(registerAppServiceWorker, 3000);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    const retryKey = "pedagogical-retry-checked";
    if (window.sessionStorage.getItem(retryKey)) return;
    window.sessionStorage.setItem(retryKey, "1");
    void retryPendingPedagogicalWrites({ data: { limit: 3 } }).catch(() => undefined);
  }, []);

  // Push warning for new activities: at most once per day, only when the
  // device is registered and something new (lesson, writing or vocabulary)
  // is waiting for the student.
  const hasNewActivity =
    activityIndicators.listening || activityIndicators.writing || activityIndicators.vocabulary;
  useEffect(() => {
    if (!hasNewActivity || pushPreference.data !== true) return;
    const today = studyToday();
    try {
      if (localStorage.getItem("push-token") === null) return;
      if (localStorage.getItem("push-activity-notified") === today) return;
      localStorage.setItem("push-activity-notified", today);
    } catch {
      return; // storage unavailable (private mode): skip the reminder
    }
    void sendActivityPush({
      data: {
        title: translate("New activities available"),
        body: translate("Small consistent actions create meaningful progress."),
        path: "/dashboard",
      },
    }).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasNewActivity, pushPreference.data]);

  // A finished lesson's vocabulary batch gets its own push, once per lesson
  // round: the daily push above is usually spent earlier by the day's new
  // Writing and Listening tasks, so new words were never announced.
  const { data: lessonRound } = useLessonRound();
  useEffect(() => {
    if (
      !activityIndicators.vocabulary ||
      lessonRound === undefined ||
      pushPreference.data !== true
    ) {
      return;
    }
    const round = String(lessonRound);
    if (readStorage("push-token") === null) return;
    if (readStorage("push-vocabulary-notified") === round) return;
    writeStorage("push-vocabulary-notified", round);
    void sendActivityPush({
      data: {
        title: translate("New vocabulary words"),
        body: translate("New words from your last lesson are ready to practise."),
        path: "/vocabulary",
      },
    }).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activityIndicators.vocabulary, lessonRound, pushPreference.data]);

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    // Only this device (user report, 2026-10-17): Supabase's default "global"
    // scope also ended the student's sessions on every other phone or computer,
    // and made the signed-in CI tests of parallel runs log each other out.
    await supabase.auth.signOut({ scope: "local" });
    navigate({ to: "/auth", replace: true });
  }

  const dashboardMobileNav = [
    { to: "/dashboard", label: lang === "pt" ? "Início" : "Home", icon: House },
    { to: "/teacher", label: "AI Teacher", icon: Sparkles },
    // My Progress opens from the Today's Progress card, as on desktop.
    { to: "/coach", label: "AI Speaking", icon: Mic },
    { to: "/call", label: lang === "pt" ? "Videochamada" : "Video call", icon: Video },
  ] as const;

  return (
    <TooltipProvider delayDuration={200}>
      <div
        className={cn(
          "dashboard-shell dark relative flex min-h-screen flex-col overflow-x-clip bg-background",
          bare && "contents",
          desktopOneScreen && "desktop-one-screen",
          dashboardLayout
            ? // Home back to its pre-mission shell (owner report,
              // 2026-12-14): one page, bottom navigation on phones, footer
              // on desktop only, blocks at their original heights.
              "h-dvh overflow-hidden lg:h-auto lg:overflow-visible lg:pb-0"
            : "pb-[calc(4.275rem+_env(safe-area-inset-bottom))] lg:pb-0",
          "lg:pl-[13.2rem]",
          desktopOneScreen && "xl:h-dvh",
        )}
      >
        {bare ? null : (
          <aside className="fixed inset-y-0 left-0 z-30 hidden h-dvh w-[13.2rem] flex-col items-stretch overflow-hidden border-r border-sidebar-border bg-sidebar px-3 pt-3 pb-4 text-sidebar-foreground lg:flex">
            <Link
              to="/dashboard"
              aria-label={translate("Home")}
              className="flex h-14 min-w-0 items-center gap-2 rounded-lg px-1 hover:bg-sidebar-accent"
            >
              {/* One line, the same lockup as the public home header. */}
              <Logo className="size-[3.32rem] shrink-0" />
              <span className="min-w-0 whitespace-nowrap font-display text-base font-semibold">
                English AI
              </span>
            </Link>

            <nav className="mt-3 flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto overscroll-contain">
              {dashboardSidebarNav.map((item) => (
                <Fragment key={item.to}>
                  {"group" in item ? (
                    item.group ? (
                      <p className="px-2 pb-1 pt-3 text-[10px] font-semibold uppercase tracking-wider text-sidebar-foreground/45">
                        {translate(item.group)}
                      </p>
                    ) : (
                      <span
                        className="mx-2 my-2 border-t border-sidebar-border"
                        aria-hidden="true"
                      />
                    )
                  ) : null}
                  <Link
                    to={item.to}
                    activeOptions={navActiveOptions(item.to)}
                    aria-label={translate(item.label)}
                    className="grid min-h-10 grid-cols-[2.4rem_minmax(0,1fr)] items-center rounded-lg px-2 py-1 text-sm font-medium transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground"
                    // Just a soft background and green text: no border or side bar.
                    activeProps={{ className: "bg-sidebar-accent text-brand-green" }}
                    inactiveProps={{
                      className: lifeTabOpen(location.pathname, item.to)
                        ? "bg-sidebar-accent text-brand-green"
                        : "text-sidebar-foreground/70",
                    }}
                  >
                    <item.icon className="size-5" />
                    <span className="min-w-0 break-words text-left leading-tight [overflow-wrap:anywhere]">
                      {translate(item.label)}
                    </span>
                  </Link>
                </Fragment>
              ))}
            </nav>

            <div className="flex shrink-0 flex-col items-stretch gap-1">
              <div className="flex flex-col items-stretch gap-0.5 border-t border-sidebar-border pb-1 pt-2">
                <Link
                  to="/help"
                  className="flex h-11 min-w-0 items-center gap-2 rounded-lg px-2 text-sm font-medium transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground"
                  activeProps={{ className: "bg-sidebar-accent text-brand-green" }}
                  inactiveProps={{
                    className:
                      location.pathname === "/guide"
                        ? "bg-sidebar-accent text-brand-green"
                        : "text-sidebar-foreground/70",
                  }}
                >
                  <LifeBuoy className="size-5 shrink-0 text-sky-400" />
                  <span className="min-w-0 break-words text-left leading-tight [overflow-wrap:anywhere]">
                    {translate("Help & Support")}
                  </span>
                </Link>
                <Link
                  to="/premium"
                  className="flex h-11 min-w-0 items-center gap-2 rounded-lg px-2 text-sm font-medium transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground"
                  activeProps={{ className: "text-brand-green" }}
                  inactiveProps={{ className: "text-sidebar-foreground/70" }}
                >
                  <Crown className="size-5 shrink-0 text-amber-400" />
                  <span className="min-w-0 break-words text-left leading-tight [overflow-wrap:anywhere]">
                    {translate("My Subscription")}
                  </span>
                </Link>
                <Link
                  to="/referral"
                  className="flex h-11 w-full min-w-0 items-center gap-2 rounded-lg px-2 text-sm transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground"
                  activeProps={{ className: "text-brand-green" }}
                  inactiveProps={{ className: "text-sidebar-foreground/70" }}
                >
                  <Gift className="size-5 shrink-0 text-pink-400" />
                  <span className="min-w-0 break-words text-left leading-tight [overflow-wrap:anywhere]">
                    {translate("Refer and earn")}
                  </span>
                </Link>
                <Button
                  variant="ghost"
                  aria-label={translate("Sign out")}
                  className="h-11 min-w-0 justify-start gap-2 rounded-lg px-2 text-sm text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-foreground"
                  onClick={signOut}
                >
                  <LogOut className="size-5 shrink-0 text-rose-400" />
                  <span className="min-w-0 break-words text-left leading-tight [overflow-wrap:anywhere]">
                    {translate("Sign out")}
                  </span>
                </Button>
              </div>
              {/* The profile: icons on top (gear, language, notifications), the
                photo, name and plan below (user request). */}
              <ProfileMenu
                presentation="dashboard-sidebar"
                className="hover:bg-sidebar-accent hover:text-sidebar-foreground"
                toolbar={<UtilityButtons />}
              />
            </div>
          </aside>
        )}

        <main
          onTouchStart={handleMainTouchStart}
          onTouchEnd={handleMainTouchEnd}
          className={cn(
            bare && "contents",
            "animate-page-in w-full max-w-none px-4 py-6 sm:px-6 lg:px-8 lg:py-6 xl:px-10",
            !dashboardLayout && "flex-1",
            desktopOneScreen && "xl:flex xl:min-h-0 xl:flex-col",
            dashboardLayout &&
              "h-[calc(100dvh-4.275rem)] overflow-hidden py-3 pb-[5px] lg:h-auto lg:overflow-visible lg:py-6 lg:pb-6 xl:flex xl:flex-1 xl:flex-col xl:px-5 xl:py-2",
          )}
        >
          {children}
        </main>

        {/* The Focus timer ends its phases and floats over every page. */}
        {bare ? null : <FocusController />}

        {bare ? null : (
          <nav
            className={cn(
              "mobile-bottom-nav fixed inset-x-0 bottom-0 z-40 grid h-[4.275rem] grid-cols-5 border-t border-white/10 bg-sidebar/80 px-0.5 pb-[calc(env(safe-area-inset-bottom)_+_2px)] text-sidebar-foreground shadow-[0_-10px_28px_oklch(0.04_0.02_240/0.42)] backdrop-blur-xl lg:hidden",
              // Keep the tab bar anchored to the viewport on every route.
              // The shell's bottom padding already reserves its height and the
              // safe-area inset; lifting Life+ separately left a floating gap.
            )}
            aria-label={lang === "pt" ? "Navegação principal" : "Main navigation"}
          >
            {dashboardMobileNav.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                activeOptions={{ exact: true }}
                className="group flex min-w-0 flex-col items-center pt-1.5 transition-colors"
                activeProps={{ className: "text-brand-green" }}
                inactiveProps={{ className: "text-muted-foreground" }}
              >
                <span className="grid justify-items-center gap-0.5">
                  {/* The active tab sits in a soft pill (user request: a
                    sophisticated app), like native tab bars. */}
                  <span className="grid h-7 w-14 place-items-center rounded-full transition-colors group-data-[status=active]:bg-brand-green/15">
                    <item.icon className="size-6" />
                  </span>
                  {/* Two short lines instead of a cut label on 360 px phones
                    ("Professor de IA", "Videochamada"). */}
                  <span className="line-clamp-2 max-w-full pb-0.5 text-center text-[10px] font-medium leading-[1.1] tracking-tight">
                    {item.label}
                  </span>
                </span>
              </Link>
            ))}
            <MobileNavigationMenu
              translate={translate}
              studentLevel={profile?.level ?? profile?.max_level}
              presentation="bottom-tab"
              bottomLabel={lang === "pt" ? "Mais" : "More"}
              className="w-full hover:bg-transparent hover:text-brand-green"
            />
          </nav>
        )}

        {bare ? null : (
          <div
            className={cn(
              "mb-0 shrink-0",
              // No footer on the mobile Home (owner report, 2026-12-14);
              // desktop keeps it inside the one page.
              dashboardLayout && "dashboard-home-footer hidden lg:block",
              mobileOneScreen && "hidden sm:block",
            )}
          >
            <Footer
              minimal
              lang={lang}
              containerClassName="w-full max-w-none px-4 sm:px-6 lg:px-8 xl:px-10"
            />
          </div>
        )}
      </div>
    </TooltipProvider>
  );
}
