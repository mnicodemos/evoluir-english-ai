import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  Bell,
  ArrowRight,
  ArrowUpRight,
  BookA,
  BookOpen,
  BookOpenText,
  CalendarCheck2,
  CalendarDays,
  ChartLine,
  Check,
  Clapperboard,
  ChevronRight,
  Compass,
  ClipboardCheck,
  Clock,
  Crown,
  Flame,
  Flower2,
  Gem,
  GraduationCap,
  Headphones,
  Layers,
  ListChecks,
  MessageCircle,
  Mic,
  PenLine,
  RotateCcw,
  Sparkles,
  SpellCheck,
  Repeat,
  Tag,
  Target,
  Trophy,
  Zap,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";

import { FocusHeaderButton } from "@/components/focus/FocusHeaderButton";
import { AdminEmailHomeNotification } from "@/components/AdminEmailHomeNotification";
import { ShortsHeaderButton } from "@/components/shorts/ShortsHeaderButton";
import { CelebrationBurst } from "@/components/CelebrationBurst";
import { AppShell } from "@/components/AppShell";
import { AppLoadingScreen, isAppBooted } from "@/components/AppLoadingScreen";
import { studyDayStartIso, studyToday } from "@/lib/today";
import { habitsDueToday } from "@/lib/life";
import { getLevelState } from "@/lib/level";
import { useLearningPath } from "@/hooks/useCurriculum";
import { useCelebrate } from "@/hooks/useCelebrate";
import { useLife } from "@/hooks/useLife";
import { usePlus } from "@/hooks/usePlus";
import { useMinutesToday, useTodayActivities } from "@/components/DailyGoalCard";
import { EvoDailyReflection } from "@/components/EvoDailyReflection";
import { LevelCard } from "@/components/LevelCard";
import { JewelsPopover } from "@/components/JewelsCard";
import { DiamondCelebration } from "@/components/DiamondCelebration";
import { useDiamondLevel } from "@/hooks/useDiamondCycles";
import { useExtraVideosNews } from "@/hooks/useExtraVideosNews";
import { daysToNextDiamond, diamondName } from "@/lib/diamondCycles";
import { getLeague } from "@/components/LeagueBadge";
import { BusinessDashboardCard } from "@/components/BusinessDashboardCard";
import { EnglishAdventuresDashboardCard } from "@/components/EnglishAdventuresDashboardCard";
import { businessLevelAllowed } from "@/lib/businessCourse";
import { GoalsTodayCard } from "@/components/GoalsTodayCard";
import { profileIsPremium } from "@/lib/billing/subscriptionView";
import { BLACK_FRIDAY, blackFridayPhase, daysUntilBlackFriday } from "@/lib/billing/blackFriday";
import { PathProgressCard } from "@/components/PathProgressCard";
import { NextStepCard } from "@/components/NextStepCard";
import { TodayMission } from "@/components/TodayMission";
import { todayMission } from "@/lib/todayMission";
import { SmartReviewCard } from "@/components/SmartReviewCard";
import { useDailyReadingDone } from "@/hooks/useDailyReadingDone";
import { useFlashcardsDue } from "@/hooks/useFlashcardsDue";
import { wordReviewTarget } from "@/lib/wordReview";
import { useMistakesDue } from "@/hooks/useMistakesDue";
import { skillMeterRows, PROGRESS_SKILLS, SKILL_STRONG_AT } from "@/lib/pedagogy/skillMeter";

import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ClockHands, DoneSeal } from "@/components/DoneSeal";
import { GaugeRing } from "@/components/GaugeRing";
import { WeeklyFrequency } from "@/components/WeeklyFrequency";

import { BlackFridayChip } from "@/components/BlackFridayChip";
import { CampaignJourneyChip } from "@/components/CampaignJourney";
import { useActivityIndicators } from "@/hooks/useActivityIndicators";
import { useCampaignJourney } from "@/hooks/useCampaignJourney";
import { useDueReviewCount } from "@/hooks/useDueReviewCount";
import { useNextStep } from "@/hooks/useNextStep";
import { dailyChallengeGoal, pronunciationQuickWinDone } from "@/lib/dailyChallenge";
import { dashboardActionAvailable } from "@/lib/activityIndicators";
import { loadStudyPlan } from "@/lib/studyPlan.functions";
import type { StudyPlanDay } from "@/lib/studyPlan";
import { effectiveStreak, useProfile } from "@/hooks/useProfile";
import { useTodayStudyMetrics } from "@/hooks/useTodayStudyMetrics";
import { TodayProgressText } from "@/components/TodayProgressText";
import { WeatherTalk } from "@/components/WeatherTalk";
import { FirstWeekGuide } from "@/components/FirstWeekGuide";
import { FirstWinChip } from "@/components/FirstWinChip";
import { WeeklyLeagueSummary } from "@/components/WeeklyLeagueSummary";
import { DashboardHeaderStat } from "@/components/DashboardHeaderStat";
import { supabase } from "@/integrations/supabase/client";
import { graphitePanelClass } from "@/lib/surfaces";
import { todayProgressLines, type TodayLineIcon } from "@/lib/todayProgressLines";
import { uiPt } from "@/lib/uiDictionary";
import { useUiLang } from "@/lib/uiLang";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Home - Evoluir+ English AI" },
      {
        name: "description",
        content: "Your daily English plan, jewel achievements and skill scores in one place.",
      },
      { property: "og:title", content: "Home - Evoluir+ English AI" },
      {
        property: "og:description",
        content: "Your daily English plan, jewel achievements and skill scores.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Dashboard,
});

/** Icons of the Today's Progress lines (todayProgressLines). */
const TODAY_LINE_ICONS: Record<TodayLineIcon, typeof BookOpen> = {
  lesson: BookOpen,
  words: BookA,
  accuracy: Target,
  conversation: MessageCircle,
  writing: PenLine,
  listening: Headphones,
  mistakes: RotateCcw,
  teacher: Sparkles,
  flashcards: Layers,
  pronunciation: Mic,
  test: ClipboardCheck,
  meditation: Flower2,
  reading: BookOpenText,
  time: Clock,
  adventures: Compass,
};

type DashboardNotificationsProps = {
  indicators: ReturnType<typeof useActivityIndicators>;
  /** Vocabulary reviews due today (already capped at the daily review limit). */
  reviewCount: number;
  /** Lesson flashcards whose review date has arrived. */
  cardsDue: number;
  /** The study plan's day to do now (today or a missed day), if any. */
  planTask: StudyPlanDay | null | undefined;
  /** "My mistakes" corrections whose review date has arrived. */
  mistakesDue: number;
  /** Minutes still missing for today's goal (0 when reached). */
  goalMinutesLeft: number;
  translate: (label: string) => string;
  placement: "mobile" | "desktop";
};

function DashboardNotifications({
  indicators,
  reviewCount,
  cardsDue,
  planTask,
  mistakesDue,
  goalMinutesLeft,
  translate,
  placement,
}: DashboardNotificationsProps) {
  const wordReview = wordReviewTarget(reviewCount, cardsDue);
  const [open, setOpen] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const resetCloseTimer = useCallback(() => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => setOpen(false), 13_000);
  }, []);
  useEffect(() => {
    if (!open) {
      if (closeTimer.current) clearTimeout(closeTimer.current);
      closeTimer.current = null;
      return;
    }
    resetCloseTimer();
    return () => {
      if (closeTimer.current) clearTimeout(closeTimer.current);
      closeTimer.current = null;
    };
  }, [open, resetCloseTimer]);
  // Everything the student still has to do, most immediate first: the launch
  // campaign's mission of the day, the plan's day, today's goal, due reviews,
  // then new content in each area.
  const journey = useCampaignJourney();
  // Life+ AI's tasks of the day still open (user request: notify them).
  const { data: life } = useLife();
  const openLifeTasks = life
    ? life.tasks.filter((task) => task.day === life.today && !task.doneAt).length
    : 0;
  // Today's daily reading not finished yet (user request, 2026-10-23: remind
  // it). Finishing the reading refreshes every query, this one included.
  const { data: profile } = useProfile();
  const { data: readingDone } = useDailyReadingDone(profile?.id);
  const extraVideos = useExtraVideosNews(profile?.id);
  // Reuse EVO’s server-side decision; the bell does not derive new pedagogy.
  const { data: nextStep } = useNextStep({ enabled: !!profile?.id });
  const { data: todayActivities = [] } = useTodayActivities(profile?.id);
  const quickWin = nextStep?.quickWin;
  const quickWinVisible =
    !!quickWin &&
    (!indicators.ready || dashboardActionAvailable(quickWin.activity.to, indicators)) &&
    !(quickWin.cta === "Say 5 words out loud" && pronunciationQuickWinDone(todayActivities));
  const challenge = nextStep?.quest;
  const challengeGoal = challenge
    ? dailyChallengeGoal(challenge.resource.to, todayActivities)
    : null;
  const challengeVisible =
    !!challenge &&
    (!indicators.ready || dashboardActionAvailable(challenge.resource.to, indicators)) &&
    !challengeGoal?.reached;
  // Today's goal steps still open: finishing every one also closes the study
  // day (user request, 2026-10-23: activities without a reminder). Only steps
  // already written for today; the bell never asks the AI to write them.
  const { data: openGoalSteps = 0 } = useQuery({
    queryKey: ["plus", "steps-open", profile?.id],
    enabled: !!profile?.id,
    staleTime: 60 * 1000,
    queryFn: async () => {
      const { count } = await (
        supabase.from as unknown as (name: string) => {
          select: (
            columns: string,
            options: { count: "exact"; head: true },
          ) => {
            eq: (
              column: string,
              value: string,
            ) => {
              eq: (
                column: string,
                value: string,
              ) => { is: (column: string, value: null) => Promise<{ count: number | null }> };
            };
          };
        }
      )("plus_goal_steps")
        .select("id", { count: "exact", head: true })
        .eq("user_id", profile!.id)
        .eq("day", studyToday())
        .is("done_at", null);
      return count ?? 0;
    },
  });
  // Habits due today not ticked yet (Premium); a habit linked to the study
  // day ticks itself, so it is left out.
  const habitsOpen =
    life && life.premium
      ? habitsDueToday(
          life.habits.filter((habit) => habit.linked !== "study_day"),
          life.logs,
          life.today,
        ).filter(
          (habit) => !life.logs.some((log) => log.habitId === habit.id && log.day === life.today),
        ).length
      : 0;
  // The Final Test opens with 21 of the 30 core lessons; until it is passed,
  // the bell says the student can move up.
  const path = useLearningPath();
  const finalTestReady = path.finalTest.unlocked && !path.finalTest.passed;
  const nextLevel = finalTestReady ? getLevelState(path.level).next?.value.toUpperCase() : null;
  // Black Friday (owner decision, 2026-10-24): free students see it coming
  // during the 21-day warm-up (from 02/11, owner decision, 2026-10-31) and then the live offer, both opening /premium.
  const blackFriday = profile && !profileIsPremium(profile) ? blackFridayPhase() : null;
  const items = [
    {
      id: "black-friday",
      to: "/premium",
      label:
        blackFriday === "live"
          ? `Black Friday: ${BLACK_FRIDAY.monthlyPercentOff}% ${translate("off Premium monthly for")} ${BLACK_FRIDAY.discountMonths} ${translate("months")}`
          : `${translate("Black Friday in")} ${daysUntilBlackFriday()} ${translate(daysUntilBlackFriday() === 1 ? "day" : "days")}: ${BLACK_FRIDAY.monthlyPercentOff}% ${translate("off Premium")}`,
      icon: Tag,
      visible: blackFriday !== null,
    },
    {
      id: "final-test",
      to: "/learning",
      label: nextLevel
        ? `${translate("Final Test unlocked: move up to")} ${nextLevel}`
        : translate("Final Test unlocked"),
      icon: Trophy,
      visible: finalTestReady,
    },
    {
      id: "journey",
      to: journey?.message.to ?? "/coach",
      label: journey ? journey.fill(translate(journey.message.title)) : "",
      icon: Crown,
      visible: !!journey,
    },
    {
      id: "plan",
      to: "/study-plan",
      label: planTask
        ? `${translate(planTask.status === "missed" ? "Catch up" : "Today in your plan")}: ${planTask.title}`
        : "",
      icon: CalendarCheck2,
      visible: !!planTask && (planTask.status === "today" || planTask.status === "missed"),
    },
    {
      id: "life-tasks",
      to: "/life",
      label: `${translate("Life+ AI tasks for today")}: ${openLifeTasks}`,
      icon: ListChecks,
      visible: openLifeTasks > 0,
    },
    {
      id: "goal-steps",
      to: "/life",
      label: `${translate("Goal steps for today")}: ${openGoalSteps}`,
      icon: Target,
      visible: openGoalSteps > 0,
    },
    {
      id: "habits",
      to: "/life",
      label: `${translate("Habits to check in today")}: ${habitsOpen}`,
      icon: Repeat,
      visible: habitsOpen > 0,
    },
    {
      id: "goal",
      to: "/study-plan",
      label: `${translate("Minutes left for today's goal")}: ${goalMinutesLeft}`,
      icon: Clock,
      visible: goalMinutesLeft > 0,
    },
    {
      id: "mistakes",
      to: "/mistakes",
      label: `${translate("Mistakes to review")}: ${mistakesDue}`,
      icon: SpellCheck,
      visible: mistakesDue > 0,
    },
    // One word review: Vocabulary's words and the lessons' cards in one count
    // and one door (owner request, 2026-10-30; wordReviewTarget).
    {
      id: "review",
      to: wordReview.to,
      label: `${translate("Cards&Words to review")}: ${wordReview.total}`,
      icon: RotateCcw,
      visible: wordReview.total > 0,
    },
    // Premium extra videos just added (owner request, 2026-10-31), until the
    // student opens the page on this device.
    {
      id: "extra-videos",
      to: "/learning/videos",
      label: "New: extra lesson videos",
      icon: Clapperboard,
      visible: extraVideos.hasNew,
    },
    {
      id: "reading",
      to: "/reading",
      label: "Today's reading is waiting",
      icon: BookOpenText,
      visible: readingDone === false,
    },
    {
      id: "listening",
      to: "/listening",
      label: "New listening activity",
      icon: Headphones,
      visible: indicators.listening,
    },
    {
      id: "writing",
      to: "/writing",
      label: "New writing activity",
      icon: PenLine,
      visible: indicators.writing,
    },
    {
      id: "vocabulary",
      to: "/vocabulary",
      label: "New vocabulary activity",
      icon: BookOpen,
      visible: indicators.vocabulary,
    },
  ] as const;
  const activeItems = items.filter((item) => item.visible);
  // Actionable extras use the same availability rules as NextStepCard.
  const recommendationItems = [
    ...(quickWinVisible && quickWin
      ? [
          {
            id: "quick-win",
            to: quickWin.activity.to,
            params: quickWin.activity.params,
            label: `${translate("Quick Win")}: ${translate(quickWin.cta)}`,
            icon: Zap,
          },
        ]
      : []),
    ...(challengeVisible && challenge
      ? [
          {
            id: "take-challenge",
            to: challenge.resource.to,
            params: challenge.resource.params,
            label: `${translate("Take the challenge")}: ${translate(challenge.resource.title)}`,
            icon: Trophy,
          },
        ]
      : []),
  ];
  const hasNotifications = activeItems.length > 0 || recommendationItems.length > 0;
  const lifeNotificationIds = ["life-tasks", "goal-steps", "habits"];
  const hasLifeNotifications = activeItems.some((item) => lifeNotificationIds.includes(item.id));
  const hasNonLifeNotifications = activeItems.some(
    (item) => !lifeNotificationIds.includes(item.id),
  );
  // Green takes priority for any non-Life+ activity. Use the Life+ diamond
  // only when Life+ is the sole source of pending notifications.
  const notificationDotColor =
    hasLifeNotifications && !hasNonLifeNotifications
      ? "bg-[oklch(0.72_0.10_220)]"
      : "bg-brand-green";
  // Every English activity of the day is done but the minutes goal is not
  // (user request, 2026-10-23): the bell says where to start something new.
  const englishPending = activeItems.some((item) =>
    [
      "final-test",
      "plan",
      "mistakes",
      "review",
      "reading",
      "listening",
      "writing",
      "vocabulary",
      "quick-win",
      "take-challenge",
    ].includes(item.id),
  );
  const needsNewActivity = goalMinutesLeft > 0 && indicators.ready && !englishPending;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={translate("Open notifications")}
          className={
            placement === "mobile"
              ? // Borderless like the other icons of the phone header capsule (user request).
                "relative h-8 w-7 shrink-0 rounded-full text-slate-100 hover:bg-white/10 hover:text-white"
              : // A grey circle closing the Weather talk capsule (user request).
                "relative size-9 shrink-0 rounded-full bg-white/10 text-muted-foreground hover:bg-white/15 hover:text-foreground"
          }
        >
          <Bell className={placement === "mobile" ? "size-[1.15rem]" : "size-4"} />
          {hasNotifications && (
            <span
              className={`absolute size-2 rounded-full ${notificationDotColor} ring-2 ring-background ${placement === "mobile" ? "right-0.5 top-1" : "right-2 top-2"}`}
            >
              <span className="sr-only">{translate("New activities available")}</span>
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={8}
        onPointerMove={resetCloseTimer}
        onKeyDown={resetCloseTimer}
        onClick={resetCloseTimer}
        className={`dashboard-shell dark w-[min(20rem,calc(100vw-1.5rem))] p-2 ${graphitePanelClass}`}
      >
        <p className="px-2 py-1.5 font-display text-sm font-semibold">
          {translate("Notifications")}
        </p>
        {hasNotifications ? (
          <div className="grid gap-1">
            {activeItems.map((item) => {
              const isLifeActivity = ["life-tasks", "goal-steps", "habits"].includes(item.id);
              return (
                <Link
                  key={item.id}
                  to={item.to}
                  className="grid min-h-11 grid-cols-[2rem_minmax(0,1fr)] items-center gap-2 rounded-md px-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
                >
                  <span
                    className="grid size-8 place-items-center rounded-full bg-brand-green/15 text-brand-green"
                    style={
                      isLifeActivity
                        ? {
                            color: "oklch(0.72 0.10 220)",
                            backgroundColor:
                              "color-mix(in oklab, oklch(0.72 0.10 220) 15%, transparent)",
                          }
                        : undefined
                    }
                  >
                    <item.icon className="size-4" aria-hidden="true" />
                  </span>
                  <span>{translate(item.label)}</span>
                </Link>
              );
            })}
            {recommendationItems.map((item) => {
              const content = (
                <>
                  <span className="grid size-8 place-items-center rounded-full bg-brand-green/15 text-brand-green">
                    <item.icon className="size-4" aria-hidden="true" />
                  </span>
                  <span>{item.label}</span>
                </>
              );
              const className =
                "grid min-h-11 grid-cols-[2rem_minmax(0,1fr)] items-center gap-2 rounded-md px-2 text-sm font-medium text-foreground transition-colors hover:bg-accent";
              return item.params ? (
                <Link
                  key={item.id}
                  to="/learning/$lessonId"
                  params={item.params}
                  className={className}
                >
                  {content}
                </Link>
              ) : (
                <Link key={item.id} to={item.to} className={className}>
                  {content}
                </Link>
              );
            })}
            {needsNewActivity ? (
              <div className="mt-1 rounded-md border border-brand-green/25 bg-brand-green/[0.06] p-2.5">
                <p className="flex gap-2 text-xs leading-snug text-muted-foreground">
                  <Sparkles
                    className="mt-0.5 size-3.5 shrink-0 text-brand-green"
                    aria-hidden="true"
                  />
                  <span>
                    {translate("Today's activities are done. To reach your goal, start a new one:")}
                  </span>
                </p>
                <div className="mt-2 grid grid-cols-2 gap-1.5">
                  {NEW_ACTIVITY_LINKS.map((link) => (
                    <Link
                      key={link.to}
                      to={link.to}
                      className="flex min-h-9 items-center gap-1.5 rounded-md bg-white/[0.05] px-2 py-1.5 text-xs leading-tight font-medium text-foreground transition-colors hover:bg-accent"
                    >
                      <link.icon
                        className="size-3.5 shrink-0 text-brand-green"
                        aria-hidden="true"
                      />
                      <span className="min-w-0 text-balance">{translate(link.label)}</span>
                    </Link>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        ) : (
          <p className="px-2 py-3 text-sm text-muted-foreground">
            {translate("No new activities right now")}
          </p>
        )}
      </PopoverContent>
    </Popover>
  );
}

/**
 * Where a new activity can always be started once the day's ones are done:
 * each of these makes fresh practice on demand and counts toward the minutes.
 */
const NEW_ACTIVITY_LINKS = [
  { to: "/coach", label: "Talk to EVO", icon: Mic },
  { to: "/listening", label: "New Listening session", icon: Headphones },
  { to: "/reading", label: "Read another text", icon: BookOpenText },
  { to: "/learning", label: "Next lesson", icon: GraduationCap },
] as const;

const PLAN_SKILL_LABELS: Record<string, string> = {
  grammar: "Grammar",
  listening: "Listening",
  speaking: "Speaking",
  vocabulary: "Vocabulary",
  writing: "Writing",
  reading: "Reading",
};

/** Header cell: the study plan's day to do now (today, catch up or next). */
function PlanTodaySummary({
  next,
  weekDone,
  translate,
}: {
  next: StudyPlanDay | null | undefined;
  weekDone: boolean;
  translate: (label: string) => string;
}) {
  // A completed week gets the green checked calendar; a pending week stays pink.
  // Completing today alone never changes the week status.
  const tone = weekDone ? "green" : "pink";
  const label = weekDone
    ? translate("Week plan complete")
    : !next
      ? translate("Your study plan")
      : next.status === "today"
        ? translate("Today in your plan")
        : next.status === "missed"
          ? translate("Catch up")
          : translate("Next in your plan");
  const detail = weekDone
    ? translate("Next plan on Monday")
    : next
      ? `${translate(PLAN_SKILL_LABELS[next.skill] ?? next.title)} - ${translate(next.day)}`
      : translate("Your week");
  return (
    <DashboardHeaderStat
      icon={
        weekDone ? (
          <CalendarCheck2 className="size-6" strokeWidth={2.2} />
        ) : (
          <CalendarDays className="size-6" strokeWidth={2.2} />
        )
      }
      tone={tone}
      label={label}
      value={weekDone ? translate("All days done") : translate("Your week")}
      // Always three lines, like the other header cells (user request).
      detail={detail}
      to="/study-plan"
    />
  );
}

function Dashboard() {
  const { data: profile, isLoading } = useProfile();
  // Start Life+ AI alongside the profile, not after GoalsTodayCard and the
  // notifications mount. Their shared query keys deduplicate these reads.
  usePlus();
  useLife();
  const navigate = useNavigate();
  const { data: todayMetrics } = useTodayStudyMetrics(profile?.id);
  const { lang } = useUiLang();
  const t = (label: string) => (lang === "pt" ? (uiPt[label] ?? label) : label);
  const indicators = useActivityIndicators();
  const reviewCount = useDueReviewCount(profile?.id);
  const { data: cardsDue = 0 } = useFlashcardsDue(profile?.id, { reviewedOnly: true });
  const {
    data: mistakesDue = 0,
    isSuccess: mistakesKnown,
    isError: mistakesFailed,
  } = useMistakesDue(profile?.id);
  // Same query as the Study Plan page, so opening the plan reuses it.
  const { data: studyPlan } = useQuery({
    queryKey: ["study-plan", profile?.id],
    queryFn: () => loadStudyPlan(),
    enabled: !!profile?.id,
    staleTime: 5 * 60 * 1000,
  });
  const planNext =
    studyPlan?.plan.nextIndex != null ? studyPlan.plan.days[studyPlan.plan.nextIndex] : null;
  // Keep Business English for B1+; Adventures occupies the same slot only for A1–A2.
  const adventureLevel = (profile?.max_level || profile?.level || "").toLowerCase();
  const showAdventureCard = !!profile && (adventureLevel === "a1" || adventureLevel === "a2");
  const showBusinessCard = !!profile && businessLevelAllowed(profile.max_level || profile.level);
  const showSideCard = showAdventureCard || showBusinessCard;
  const streakDays = profile ? effectiveStreak(profile) : 0;
  const { data: progressNextStep } = useNextStep({ enabled: !!profile?.id });
  const progressSkillRows = skillMeterRows(progressNextStep?.skills, null, PROGRESS_SKILLS);
  const progressToImprove = progressSkillRows
    .filter((skill) => skill.value !== null && skill.value < SKILL_STRONG_AT)
    .sort((a, b) => (a.value ?? 100) - (b.value ?? 100))
    .slice(0, 2);
  const { data: permanentJewelIndex = null } = useQuery({
    queryKey: ["permanent-jewels", profile?.id],
    enabled: !!profile?.id,
    queryFn: async (): Promise<number | null> => {
      const { data, error } = await (
        supabase.from as unknown as (name: string) => {
          select: (columns: string) => {
            eq: (
              column: string,
              value: string,
            ) => {
              order: (
                column: string,
                options: { ascending: boolean },
              ) => {
                limit: (count: number) => Promise<{
                  data: { jewel_index: number }[] | null;
                  error: Error | null;
                }>;
              };
            };
          };
        }
      )("permanent_jewel_awards")
        .select("jewel_index")
        .eq("user_id", profile!.id)
        .order("jewel_index", { ascending: false })
        .limit(1);
      if (error) throw error;
      return data?.[0]?.jewel_index ?? null;
    },
    staleTime: 60 * 1000,
  });
  const jewelNames =
    lang === "pt"
      ? [
          "Bronze",
          "Prata",
          "Ouro",
          "Safira",
          "Rubi",
          "Esmeralda",
          "Ametista",
          "Pérola",
          "Obsidiana",
          "Diamante",
        ]
      : [
          "Bronze",
          "Silver",
          "Gold",
          "Sapphire",
          "Ruby",
          "Emerald",
          "Amethyst",
          "Pearl",
          "Obsidian",
          "Diamond",
        ];
  // After the Diamond, Diamond cycles (owner decision, 2026-10-31).
  const diamondLvl = useDiamondLevel(profile?.id, permanentJewelIndex === jewelNames.length - 1);
  const permanentJewelName =
    permanentJewelIndex == null
      ? null
      : diamondLvl >= 1
        ? diamondName(diamondLvl, lang === "pt" ? "pt" : "en")
        : (jewelNames[permanentJewelIndex] ?? null);
  // The cell keeps the jewel's own name on one line; the cycle is a chip.
  const permanentJewelBaseName =
    permanentJewelIndex == null ? null : (jewelNames[permanentJewelIndex] ?? null);
  const jewelThresholds = [1, 7, 14, 21, 28, 35, 42, 49, 56, 63];
  const nextJewelIndex = permanentJewelIndex == null ? 0 : permanentJewelIndex + 1;
  const nextJewelName = nextJewelIndex < jewelNames.length ? jewelNames[nextJewelIndex] : null;
  const nextJewelThreshold =
    nextJewelIndex < jewelThresholds.length ? jewelThresholds[nextJewelIndex] : null;
  const nextJewelDetail =
    nextJewelName && nextJewelThreshold != null
      ? (() => {
          const daysRemaining = nextJewelThreshold - streakDays;
          if (daysRemaining <= 0) {
            return lang === "pt" ? `${nextJewelName} disponível` : `${nextJewelName} ready`;
          }
          const daysLabel = String(daysRemaining).padStart(2, "0");
          if (lang === "pt") {
            return `${nextJewelName} em ${daysLabel} ${daysRemaining === 1 ? "dia" : "dias"}`;
          }
          return `${nextJewelName} in ${daysLabel} ${daysRemaining === 1 ? "day" : "days"}`;
        })()
      : diamondLvl >= 1
        ? (() => {
            // Short: the value already names the Diamond.
            const next = `${diamondLvl >= 2 ? `×${diamondLvl} · ` : ""}×${diamondLvl + 1}`;
            const days = daysToNextDiamond(diamondLvl, streakDays);
            return lang === "pt"
              ? `${next} em ${days} ${days === 1 ? "dia" : "dias"}`
              : `${next} in ${days} ${days === 1 ? "day" : "days"}`;
          })()
        : lang === "pt"
          ? "Todas as 10 joias conquistadas"
          : "All 10 jewels earned";
  const { data: loadedMinutes } = useMinutesToday(profile?.id);
  const { data: loadedActivities } = useTodayActivities(profile?.id);
  // Publish complete inputs together; retain the previous view during a failed/background read.
  const completeProgress = useRef<{
    owner: string;
    day: string;
    minutes: number;
    metrics: NonNullable<typeof todayMetrics>;
    activities: NonNullable<typeof loadedActivities>;
  } | null>(null);
  const localDay = new Date().toDateString();
  if (
    completeProgress.current?.owner !== profile?.id ||
    completeProgress.current?.day !== localDay
  ) {
    completeProgress.current = null;
  }
  if (profile && todayMetrics && loadedMinutes !== undefined && loadedActivities !== undefined) {
    completeProgress.current = {
      owner: profile.id,
      day: localDay,
      minutes: loadedMinutes,
      metrics: todayMetrics,
      activities: loadedActivities,
    };
  }
  const progress = completeProgress.current;
  const minutesToday = progress?.minutes ?? 0;
  const todayActivities = progress?.activities ?? [];

  useEffect(() => {
    if (profile && !profile.onboarding_completed) navigate({ to: "/onboarding", replace: true });
  }, [profile, navigate]);

  // The three lines follow what the student did today (todayProgressLines).
  const learningCards = todayProgressLines({
    lessonsCompleted: progress?.metrics.lessonsCompleted ?? 0,
    wordsMastered: progress?.metrics.vocabularyMastered ?? 0,
    accuracy: progress?.metrics.quizAverage ?? 0,
    activities: todayActivities,
  });
  // Minutes in the ring always come with at least one line beside them.
  const hasProgressToday = minutesToday > 0 || learningCards.some((card) => card.state !== "empty");
  // Do not briefly show the empty-state message while the three sources are loading.
  const isTodayProgressLoading = !progress;
  const minutesToGoal = Math.max(profile?.daily_minutes ?? 0, 0) - minutesToday;
  // The first time today the student sees the daily goal reached (user request).
  const celebrateGoal = useCelebrate(
    "daily-goal",
    !!profile && profile.daily_minutes > 0 && minutesToday >= profile.daily_minutes,
  );

  // Keep the logo screen until Today's Progress and Keep improving have their
  // answers, so every block appears together (owner request, 2026-11-12),
  // never longer than 2.5 s after the profile arrives.
  const [splashWaited, setSplashWaited] = useState(() => isAppBooted());
  const profileReady = !!profile;
  useEffect(() => {
    if (!profileReady) return;
    const timer = window.setTimeout(() => setSplashWaited(true), 2500);
    return () => window.clearTimeout(timer);
  }, [profileReady]);
  const blocksReady = !!progress && indicators.ready && (mistakesKnown || mistakesFailed);
  const showSplash = isLoading || !profile || (!splashWaited && !blocksReady);

  return (
    <AppShell dashboardLayout desktopOneScreen>
      {showSplash || !profile ? (
        <AppLoadingScreen />
      ) : (
        <>
          <DiamondCelebration
            userId={profile.id}
            level={diamondLvl}
            streakDays={streakDays}
            englishLevel={profile.level ?? null}
            lang={lang === "pt" ? "pt" : "en"}
            translate={t}
          />
          <div className="dashboard-one-screen dashboard-home-layout grid h-full min-h-0 grid-rows-[auto_auto_auto_auto] content-start lg:content-stretch gap-[7px] lg:grid-rows-[3.5rem_auto_5.75rem_minmax(0,1.2fr)_minmax(0,1fr)_minmax(5.5rem,auto)] lg:gap-3 xl:grid-rows-[4rem_auto_6.2rem_minmax(0,1.2fr)_minmax(0,1fr)_minmax(5.5rem,auto)]">
            <header className="animate-rise min-w-0 xl:h-16">
              <EvoDailyReflection
                userId={profile.id}
                name={profile.name}
                placement="dashboard-header"
                desktopSubtitleTrailing={
                  <div className="flex items-center gap-1.5">
                    <FirstWinChip profile={profile} translate={t} placement="desktop" />
                    <CampaignJourneyChip translate={t} placement="desktop" />
                    <BlackFridayChip translate={t} placement="desktop" />
                    {/* One capsule for Weather talk, the Focus timer and the bell, the
                      bell in its own grey circle at the end (user request). */}
                    <div className="flex h-11 items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] p-1">
                      <WeatherTalk translate={t} placement="desktop" />
                      <FocusHeaderButton translate={t} placement="desktop" />
                      <AdminEmailHomeNotification />
                      <DashboardNotifications
                        indicators={indicators}
                        reviewCount={reviewCount}
                        cardsDue={cardsDue}
                        planTask={planNext}
                        mistakesDue={mistakesDue}
                        goalMinutesLeft={Math.max(0, (profile.daily_minutes ?? 0) - minutesToday)}
                        translate={t}
                        placement="desktop"
                      />
                    </div>
                    <FirstWeekGuide profile={profile} placement="desktop" />
                  </div>
                }
                mobileTrailing={
                  <div className="flex items-center justify-end gap-2 whitespace-nowrap">
                    <CampaignJourneyChip translate={t} placement="mobile" />
                    <BlackFridayChip translate={t} placement="mobile" />
                    <FirstWinChip
                      profile={profile}
                      translate={t}
                      placement="mobile"
                      fallback={<FirstWeekGuide profile={profile} placement="mobile" />}
                    />
                    {/* The gem alone, in the colour of the highest jewel (owner request,
                      2026-10-31: a number beside it read as days and clashed with the
                      popup's "days left"); it opens the jewels popover. */}
                    {/* One glass capsule holds the streak, Weather talk and the bell,
                      like the desktop one (user request); the bell closes it in
                      its own grey circle. */}
                    <div className="flex h-10 items-center gap-0 rounded-full bg-transparent p-1">
                      <span className="shrink-0">
                        <JewelsPopover
                          translate={t}
                          label={lang === "pt" ? "Ver as joias" : "See the jewels"}
                        >
                          <span
                            className="grid h-8 w-7 place-items-center"
                            role="img"
                            title={`${lang === "pt" ? "Suas Joias" : "Your Jewels"}: ${permanentJewelName ?? "-"}`}
                            aria-label={`${lang === "pt" ? "Suas Joias" : "Your Jewels"}: ${permanentJewelName ?? "-"}`}
                          >
                            <Gem
                              className="size-5 shrink-0"
                              style={{
                                color:
                                  permanentJewelIndex == null
                                    ? "hsl(var(--muted-foreground))"
                                    : getLeague(permanentJewelIndex * 7).from,
                              }}
                              strokeWidth={2.4}
                              aria-hidden="true"
                            />
                          </span>
                        </JewelsPopover>
                      </span>
                      {/* Shorts right after the jewel (owner request, 2026-10-31). */}
                      <ShortsHeaderButton userId={profile.id} level={profile.level} translate={t} />
                      {/* Tomato before the weather on phones (user request; the swap
                        of 2026-10-31 was reverted by the owner). */}
                      <FocusHeaderButton translate={t} placement="mobile" />
                      <WeatherTalk translate={t} placement="mobile" />
                      <DashboardNotifications
                        indicators={indicators}
                        reviewCount={reviewCount}
                        cardsDue={cardsDue}
                        planTask={planNext}
                        mistakesDue={mistakesDue}
                        goalMinutesLeft={Math.max(0, (profile.daily_minutes ?? 0) - minutesToday)}
                        translate={t}
                        placement="mobile"
                      />
                    </div>
                  </div>
                }
              />
            </header>

            {/* Today's mission: 3 numbered steps, one primary CTA, readable
              tiles. On phones every block keeps its original height (owner
              report, 2026-12-14): natural grid rows, no footer, and the EVO
              block is never squeezed into the remaining space. */}
            <TodayMission
              translate={t}
              steps={todayMission({
                priorityLabel: progressNextStep?.activity.title ?? null,
                priorityTo: progressNextStep?.activity.to ?? null,
                priorityDone: minutesToday >= profile.daily_minutes && profile.daily_minutes > 0,
                reviewDue: mistakesDue + cardsDue,
                trackDone: (progress?.metrics.lessonsCompleted ?? 0) > 0,
              })}
            />

            {/* The level selector has its own card, apart from the three
              indicators (user request), with the same gap as the cards below. */}
            {/* From 2xl Your week sits in the right column, over Today's
              Progress and the Rhythm card, and Business under them (owner request,
              2026-11-01: one column edge from top to bottom). The 16 and 11 column
              grids inside the 8 columns keep the same gap, so their edges land on
              the page's 12 columns: jewels and league share 5, your week takes 3. */}
            <div className="order-1 hidden min-w-0 gap-3 lg:order-none lg:grid lg:grid-cols-12 xl:h-[7.59rem]">
              {/* As wide as the Business English card (4 of 12 columns; user request). */}
              <div className="card-soft min-w-0 overflow-hidden lg:col-span-4">
                <LevelCard level={profile.level} maxLevel={profile.max_level} compact />
              </div>

              <div className="grid min-w-0 grid-cols-[10fr_6fr] gap-3 lg:col-span-8 2xl:grid-cols-16">
                <div className="grid h-full min-w-0 grid-cols-2 items-stretch gap-3 2xl:col-span-10 2xl:grid-cols-10">
                  <div className="card-soft h-full min-w-0 overflow-hidden rounded-2xl 2xl:col-span-5">
                    {/* Opens the ten jewels in a popover (owner request, 2026-10-31). */}
                    <JewelsPopover
                      translate={t}
                      label={lang === "pt" ? "Ver as joias" : "See the jewels"}
                    >
                      <DashboardHeaderStat
                        opens
                        singleLine
                        icon={<Gem className="size-6" strokeWidth={2.2} />}
                        tone="coral"
                        iconColor={
                          permanentJewelIndex == null
                            ? "hsl(var(--muted-foreground))"
                            : getLeague(permanentJewelIndex * 7).from
                        }
                        label={lang === "pt" ? "Suas Joias" : "Your Jewels"}
                        value={permanentJewelBaseName ?? "-"}
                        detail={nextJewelDetail}
                        detailIcon={
                          <ArrowUpRight
                            className="size-3 shrink-0"
                            style={{
                              color:
                                nextJewelIndex < jewelNames.length
                                  ? getLeague(nextJewelThreshold ?? 0).from
                                  : undefined,
                            }}
                            aria-hidden="true"
                          />
                        }
                        hint={
                          lang === "pt"
                            ? "As joias são conquistas permanentes registradas no banco. A sequência de estudos continua seguindo as regras atuais."
                            : "Jewels are permanent achievements stored in your account. Your study-streak rules remain unchanged."
                        }
                      />
                    </JewelsPopover>
                  </div>
                  <div className="card-soft h-full min-w-0 overflow-hidden rounded-2xl 2xl:col-span-5">
                    <WeeklyLeagueSummary profile={profile} translate={t} />
                  </div>
                </div>
                <div className="card-soft min-w-0 overflow-hidden rounded-2xl 2xl:col-span-6">
                  {/* Your week comes last, in the right column from 2xl (owner request,
                    2026-11-01: level, jewels, weekly league, your week). */}
                  <PlanTodaySummary
                    next={planNext}
                    weekDone={!!studyPlan && studyPlan.plan.nextIndex === null}
                    translate={t}
                  />
                </div>
              </div>
            </div>

            <div className="order-2 flex min-h-0 min-w-0 flex-none flex-col gap-[5px] lg:order-none lg:grid lg:grid-cols-12 lg:gap-3">
              <section className="flex min-h-0 min-w-0 flex-none flex-col lg:col-span-9 lg:flex lg:h-full lg:flex-col">
                <NextStepCard compact />
              </section>
              <section
                className="card-soft flex min-w-0 flex-col p-3 lg:col-span-3 xl:h-full xl:px-4 xl:py-3 2xl:p-4"
                aria-labelledby="today-progress-title"
              >
                <div className="flex items-center gap-2">
                  <Flame
                    className="size-[1.375rem] shrink-0 text-dashboard-cyan"
                    strokeWidth={2.5}
                  />
                  <h2 id="today-progress-title" className="font-display text-sm font-semibold">
                    {t("Today's Progress")}
                  </h2>
                  {/* Mobile: My Progress left the bottom navigation; it opens from the
                    title line, so the card keeps its height. Desktop has its button below. */}
                  <Link
                    to="/progress"
                    className="ml-auto inline-flex items-center gap-1 rounded-md text-[11px] font-semibold leading-none text-brand-green focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-green/60 lg:hidden"
                  >
                    <ChartLine className="size-3.5 shrink-0" aria-hidden="true" />
                    {t("My progress")}
                    <ArrowRight
                      className="size-3.5 shrink-0 transition-transform group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </Link>
                </div>
                <div className="mt-3 grid h-[7.1rem] w-full flex-none -translate-y-2 grid-cols-[6rem_minmax(0,1fr)] items-center justify-center gap-x-1 gap-y-1.5 lg:mb-0 lg:mt-2 lg:h-auto lg:translate-y-0 lg:justify-normal lg:gap-x-2 lg:pl-0 lg:grid-cols-1 lg:items-center lg:gap-2 xl:min-h-0 xl:mt-1 xl:grid-cols-[5.5rem_minmax(0,1fr)] xl:gap-4 xl:gap-x-4 2xl:mt-2 2xl:grid-cols-[7rem_minmax(0,1fr)]">
                  <div className="flex translate-x-[calc(2rem+6px)] flex-col items-center lg:mx-auto lg:translate-x-[6px] xl:mx-0">
                    <div
                      className={cn(
                        "relative grid size-[6.52rem] place-items-center justify-self-center text-brand-green lg:translate-y-2 lg:size-24 lg:justify-self-start 2xl:size-30",
                        celebrateGoal && "animate-celebrate",
                      )}
                    >
                      <CelebrationBurst active={celebrateGoal} />
                      {/* An open-bottom gauge (user request, 2026-10-24): the minutes
                        sit in its gap, the centre shows the check once the goal is
                        met and the share before. */}
                      <GaugeRing
                        progress={minutesToday / Math.max(profile.daily_minutes, 1)}
                        value={minutesToday}
                        goal={profile.daily_minutes}
                        unit="min"
                        loading={isTodayProgressLoading}
                      >
                        {isTodayProgressLoading ? (
                          <Skeleton className="h-5 w-10" />
                        ) : minutesToday >= profile.daily_minutes ? (
                          <Check
                            className="size-8 text-brand-green lg:size-9"
                            strokeWidth={3.25}
                            aria-label={`${minutesToday} of ${profile.daily_minutes} minutes, goal reached`}
                          />
                        ) : (
                          <span className="font-display text-lg font-bold leading-none text-foreground lg:text-xl">
                            {Math.round((minutesToday / Math.max(profile.daily_minutes, 1)) * 100)}%
                          </span>
                        )}
                      </GaugeRing>
                    </div>
                  </div>
                  <div className="flex min-w-0 translate-x-12 flex-col items-start justify-center gap-1 self-stretch lg:h-auto lg:translate-x-0 lg:flex-row lg:gap-2 lg:self-start xl:gap-1 2xl:gap-2">
                    {!hasProgressToday && !isTodayProgressLoading && (
                      <div className="flex min-h-[5.75rem] translate-x-5 translate-y-[11px] flex-col items-center justify-center gap-1 text-center text-muted-foreground lg:translate-x-0 lg:translate-y-6">
                        <DoneSeal icon={ClockHands} />
                        <p className="text-[11px] font-bold leading-tight">
                          {t("Nothing yet today")}
                        </p>
                        <p className="text-[11px] font-medium leading-tight">
                          {t("{minutes} min to hit your goal").replace(
                            "{minutes}",
                            String(Math.max(minutesToGoal, 0)),
                          )}
                        </p>
                      </div>
                    )}
                    <div
                      className={cn(
                        hasProgressToday || isTodayProgressLoading ? "flex" : "hidden",
                        "min-w-0 max-w-full -translate-x-12 flex-col justify-center gap-1 self-center lg:translate-x-0 lg:translate-y-[30px] xl:gap-1 2xl:gap-2",
                        isTodayProgressLoading && "w-full",
                      )}
                      aria-busy={isTodayProgressLoading}
                    >
                      {isTodayProgressLoading
                        ? [0, 1, 2].map((row) => (
                            <div
                              key={row}
                              className="grid w-full min-w-0 grid-cols-[2.5rem_minmax(0,1fr)] items-center gap-2 lg:grid-cols-[1.75rem_minmax(0,1fr)] lg:gap-2.5"
                              aria-hidden="true"
                            >
                              <Skeleton className="size-4 justify-self-center rounded-full lg:justify-self-auto" />
                              <div className="flex h-5 min-w-0 items-center">
                                <Skeleton className="h-3 w-full" />
                              </div>
                            </div>
                          ))
                        : learningCards.map((card) => {
                            // Each line has its own activity icon: grey until done today,
                            // then lit in the ring's colour (accuracy from 70%).
                            const Icon = TODAY_LINE_ICONS[card.icon];
                            const iconClass =
                              card.state === "done"
                                ? "text-brand-green/75"
                                : "text-muted-foreground/50";
                            const sr =
                              card.state === "done"
                                ? t("Done today.")
                                : card.state === "attention"
                                  ? t("Needs attention.")
                                  : t("Nothing yet.");
                            const valueClass =
                              card.state === "attention"
                                ? "text-warning"
                                : card.state === "empty"
                                  ? "text-muted-foreground/60"
                                  : "text-foreground";
                            return (
                              // Phones: the icon sits centred in its column, as far from the
                              // ring as from the number (user request, 2026-10-24).
                              <div
                                key={card.key}
                                className="grid min-w-0 grid-cols-[2.5rem_minmax(0,1fr)] items-center gap-2 lg:grid-cols-[1.75rem_minmax(0,1fr)] lg:gap-2.5"
                              >
                                <Icon
                                  className={`size-4 shrink-0 justify-self-center lg:justify-self-auto ${iconClass}`}
                                  strokeWidth={2.4}
                                  aria-hidden="true"
                                />
                                <TodayProgressText
                                  value={card.value}
                                  label={t(card.label)}
                                  valueClass={valueClass}
                                />
                                <span className="sr-only">{sr}</span>
                              </div>
                            );
                          })}
                    </div>
                  </div>
                </div>
                {/* My Progress uses the supplied growth artwork and the same skill
                  snapshots as the dedicated Progress page; no duplicated level/streak. */}
                <div className="mt-auto hidden pt-2 lg:block">
                  <Link
                    to="/progress"
                    aria-label={t("My progress")}
                    className="group relative grid min-h-[4.677rem] min-w-0 grid-cols-[4.42rem_minmax(0,1fr)_auto] items-center gap-[0.35rem] overflow-hidden rounded-xl border border-dashboard-cyan/35 bg-dashboard-cyan/[0.06] p-[0.33rem] pr-[0.55rem] transition-colors hover:border-dashboard-cyan/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dashboard-cyan/60 xl:min-h-[4.856rem]"
                  >
                    <span className="grid h-full min-h-[3.379rem] place-items-center overflow-hidden rounded-lg bg-[#06272a]">
                      <img
                        src="/my-progress-growth.webp"
                        alt=""
                        aria-hidden="true"
                        className="h-full w-full object-cover"
                        loading="lazy"
                      />
                    </span>
                    <span className="min-w-0 self-center">
                      <span className="flex min-w-0 items-center">
                        <span className="inline-flex min-w-0 items-center gap-1 rounded-full border border-dashboard-cyan/45 bg-dashboard-cyan/10 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-dashboard-cyan">
                          <ChartLine
                            className="size-3 shrink-0"
                            strokeWidth={2.4}
                            aria-hidden="true"
                          />
                          {t("My progress")}
                        </span>
                      </span>
                      <span className="mt-[0.42rem] block text-[12px] font-semibold normal-case tracking-normal text-white">
                        {t("To improve")}
                      </span>
                      {progressToImprove.length > 0 ? (
                        <span className="mt-[0.22rem] grid gap-[0.22rem] sm:grid-cols-2">
                          {progressToImprove.map((skill) => (
                            <span
                              key={skill.skill}
                              className="flex min-w-0 items-center justify-start gap-[0.25rem] text-[9px] leading-tight"
                            >
                              <span className="truncate text-muted-foreground">
                                {t(skill.skill.charAt(0).toUpperCase() + skill.skill.slice(1))}
                                {":"}{" "}
                              </span>
                              <span className="shrink-0 font-semibold tabular-nums text-foreground">
                                {skill.value}%
                              </span>
                            </span>
                          ))}
                        </span>
                      ) : (
                        <span className="mt-1 block text-[11px] leading-tight text-muted-foreground">
                          {t("Keep going to find your weak spots.")}
                        </span>
                      )}
                    </span>
                    <ArrowRight
                      className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                      strokeWidth={2.25}
                      aria-hidden="true"
                    />
                  </Link>
                </div>
                <WeeklyFrequency
                  userId={profile.id}
                  daysPerWeek={profile.study_days_per_week ?? 7}
                  presentation="mobile-strip"
                />
              </section>
            </div>

            <div className="order-3 grid min-w-0 gap-[5px] lg:order-none lg:grid-cols-12 lg:gap-3 xl:min-h-0">
              {/* Practise by skill stays on phones too (owner report,
                2026-12-14: no graphic element leaves the Home); its compact
                presentation fits the one page. */}
              <div className="min-w-0 lg:col-span-5 xl:h-full">
                <PathProgressCard compact />
              </div>
              <div className="hidden min-w-0 lg:col-span-4 lg:block xl:h-full">
                <SmartReviewCard
                  streakDays={streakDays}
                  compact
                  mistakesDue={mistakesDue}
                  extrasReady={mistakesKnown || mistakesFailed}
                />
              </div>
              <div className="hidden min-w-0 lg:col-span-3 lg:block xl:h-full">
                <WeeklyFrequency
                  userId={profile.id}
                  daysPerWeek={profile.study_days_per_week ?? 7}
                  presentation="dashboard-panel"
                />
              </div>
            </div>

            {/* Desktop: the Quick Access row repeated the sidebar; today's goal
              steps took its place. */}
            {/* A1–A2: English Adventures. B1+: restore Business English in the same slot. */}
            <div
              className={`order-4 hidden min-w-0 gap-3 lg:order-none lg:items-stretch xl:h-full xl:min-h-0 ${
                showSideCard ? "lg:grid lg:grid-cols-12" : "lg:block"
              }`}
            >
              <div className="h-full min-w-0 lg:col-span-8 xl:col-span-9 xl:min-h-0">
                <GoalsTodayCard />
              </div>
              {showAdventureCard && (
                <div className="h-full min-w-0 lg:col-span-4 xl:col-span-3 xl:min-h-0">
                  <EnglishAdventuresDashboardCard />
                </div>
              )}
              {showBusinessCard && (
                <div className="h-full min-w-0 lg:col-span-4 xl:col-span-3 xl:min-h-0">
                  <BusinessDashboardCard />
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </AppShell>
  );
}
