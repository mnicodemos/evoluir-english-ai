import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Check, Zap } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useWeeklyLeagueStanding } from "@/components/WeeklyLeagueSummary";
import { supabase } from "@/integrations/supabase/client";
import { firstWinState, showFirstWin } from "@/lib/firstWin";
import { cn } from "@/lib/utils";

type FirstWinProfile = {
  id: string;
  level: string | null;
  max_level?: string | null;
  created_at?: string | null;
};

const dismissedKey = (userId: string) => `evoluir-first-win-closed:${userId}`;
const shownKey = (userId: string) => `evoluir-first-win-shown:${userId}`;

/**
 * "First win" on the Home of a new account (owner request, 2026-12-13): the
 * level, a first short lesson, a first conversation with EVO and this week's
 * XP, each ticked from what the student really did. The counts are read under
 * activity refresh keys, so coming back from the lesson or the conversation
 * shows the tick and the XP without a reload. Shown for three days after
 * signing up, or until closed.
 *
 * It is a chip in the Dashboard header that opens a popover (owner report,
 * 2026-12-13: as a band above the cards it pushed the Home off its one
 * screen, on desktop and phones). It takes no height of its own, and opens by
 * itself once per device, so a new student still sees it on arrival. On phones
 * it stands in the First week guide's slot until the first win is done.
 */
export function FirstWinChip({
  profile,
  translate,
  placement,
  fallback = null,
}: {
  profile: FirstWinProfile;
  translate: (label: string) => string;
  placement: "mobile" | "desktop";
  /** Phones: what the header shows in this slot when the chip does not. */
  fallback?: ReactNode;
}) {
  // Read after mount (localStorage), so the first render matches the server's.
  const [dismissed, setDismissed] = useState<boolean | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    try {
      setDismissed(window.localStorage.getItem(dismissedKey(profile.id)) === "1");
    } catch {
      setDismissed(false);
    }
  }, [profile.id]);
  const eligible = dismissed !== null && showFirstWin(profile.created_at, dismissed);
  const { data: counts } = useQuery({
    // Under "user-lessons", which every finished activity refreshes.
    queryKey: ["user-lessons", "first-win", profile.id],
    enabled: eligible,
    queryFn: async () => {
      const count = { count: "exact" as const, head: true };
      const [lessons, conversations] = await Promise.all([
        supabase
          .from("user_lessons")
          .select("id", count)
          .eq("user_id", profile.id)
          .not("completed_at", "is", null),
        supabase
          .from("activities")
          .select("id", count)
          .eq("user_id", profile.id)
          .eq("activity_type", "conversation"),
      ]);
      return { lessons: lessons.count ?? 0, conversations: conversations.count ?? 0 };
    },
  });
  const league = useWeeklyLeagueStanding(eligible ? profile : null);
  const ready = eligible && !!counts;
  const state = firstWinState({
    level: profile.level,
    lessonsCompleted: counts?.lessons ?? 0,
    conversations: counts?.conversations ?? 0,
    weekXp: league.xp,
  });
  // Opens by itself once per device, on the header that is on screen (both
  // placements are mounted; the hidden one must not anchor a popover).
  const pending = ready && !state.complete;
  useEffect(() => {
    if (!pending) return;
    const desktop = window.matchMedia("(min-width: 64rem)").matches;
    if (desktop !== (placement === "desktop")) return;
    try {
      if (window.localStorage.getItem(shownKey(profile.id)) === "1") return;
      window.localStorage.setItem(shownKey(profile.id), "1");
    } catch {
      return;
    }
    setOpen(true);
  }, [pending, placement, profile.id]);
  const close = () => {
    setOpen(false);
    setDismissed(true);
    try {
      window.localStorage.setItem(dismissedKey(profile.id), "1");
    } catch {
      /* closed for this visit only */
    }
  };

  // The phone header has no spare width (the greeting was cut), so there the
  // chip takes the First week guide's slot until the first win is done.
  if (dismissed === null || (eligible && !counts)) return null;
  if (!ready || (placement === "mobile" && state.complete)) return <>{fallback}</>;

  const doneCount = state.steps.filter((step) => step.done).length;
  const label = `${translate("Your first win")}: ${doneCount}/${state.steps.length}`;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        {placement === "desktop" ? (
          <button
            type="button"
            data-testid="first-win"
            data-complete={state.complete ? "true" : "false"}
            aria-label={label}
            className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full border border-brand-green/50 bg-brand-green/10 px-2.5 text-[11px] font-semibold text-brand-green transition-colors hover:bg-brand-green/20"
          >
            <Zap className="size-3.5 shrink-0" aria-hidden="true" />
            <span>{translate("First win")}</span>
            <span className="tabular-nums">
              {doneCount}/{state.steps.length}
            </span>
          </button>
        ) : (
          <button
            type="button"
            data-testid="first-win"
            data-complete={state.complete ? "true" : "false"}
            aria-label={label}
            className="inline-flex h-7 shrink-0 items-center gap-0.5 rounded-full border border-brand-green/50 bg-brand-green/10 px-1.5 text-[10px] font-bold tabular-nums text-brand-green"
          >
            <Zap className="size-3 shrink-0" aria-hidden="true" />
            {doneCount}/{state.steps.length}
          </button>
        )}
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={8}
        className="dashboard-shell dark w-[min(20rem,calc(100vw-1.5rem))] p-4"
      >
        <div className="flex items-center justify-between gap-3">
          <p className="font-display text-base font-semibold">
            {state.complete ? translate("First win done!") : translate("Your first win · 2 min")}
          </p>
          <p
            className="flex shrink-0 items-center gap-1 text-xs font-semibold tabular-nums text-brand-green"
            data-testid="first-win-xp"
          >
            <Zap className="size-3.5" aria-hidden="true" />
            <span>{league.loaded ? state.xp : "—"}</span> <span>XP</span>
          </p>
        </div>
        <ol className="mt-3 space-y-2 text-sm">
          {state.steps.map((step, index) => (
            <li key={step.id} className="flex items-center gap-2">
              <span
                className={cn(
                  "grid size-5 shrink-0 place-items-center rounded-full text-[10px] font-bold",
                  step.done ? "bg-brand-green text-primary-foreground" : "bg-white/10",
                )}
              >
                {step.done ? <Check className="size-3" strokeWidth={3} /> : index + 1}
              </span>
              <span className={cn(step.done ? "text-muted-foreground" : "font-medium")}>
                {translate(step.label)}
                {step.id === "level" && profile.level ? (
                  <span translate="no"> {profile.level.toUpperCase()}</span>
                ) : null}
              </span>
            </li>
          ))}
        </ol>
        {state.next?.to ? (
          <Button asChild size="sm" className="mt-3 w-full">
            <Link to={state.next.to}>
              {translate(state.next.id === "lesson" ? "Start the lesson" : "Talk to EVO")}
              <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        ) : null}
        <button
          type="button"
          onClick={close}
          className="mt-2 w-full text-center text-xs text-muted-foreground hover:text-foreground"
        >
          {translate("Don't show this again")}
        </button>
      </PopoverContent>
    </Popover>
  );
}
