import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Check, X, Zap } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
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

/**
 * "First win" on the Home of a new account (owner request, 2026-12-13): the
 * level, a first short lesson, a first conversation with EVO and this week's
 * XP on one line, each ticked from what the student really did. The counts
 * are read under activity refresh keys, so coming back from the lesson or the
 * conversation shows the tick and the XP without a reload. Shown for three
 * days after signing up, or until closed.
 */
export function FirstWinBanner({
  profile,
  translate,
  compact = false,
}: {
  profile: FirstWinProfile;
  translate: (label: string) => string;
  compact?: boolean;
}) {
  // Read after mount (localStorage), so the first render matches the server's.
  const [dismissed, setDismissed] = useState(true);
  useEffect(() => {
    try {
      setDismissed(window.localStorage.getItem(dismissedKey(profile.id)) === "1");
    } catch {
      setDismissed(false);
    }
  }, [profile.id]);
  const eligible = showFirstWin(profile.created_at, dismissed);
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
  if (!eligible || !counts) return null;

  const state = firstWinState({
    level: profile.level,
    lessonsCompleted: counts.lessons,
    conversations: counts.conversations,
    weekXp: league.xp,
  });
  const close = () => {
    setDismissed(true);
    try {
      window.localStorage.setItem(dismissedKey(profile.id), "1");
    } catch {
      /* closed for this visit only */
    }
  };

  if (compact) {
    const completed = state.steps.filter((step) => step.done).length;
    return (
      <section
        data-testid="first-win"
        data-complete={state.complete ? "true" : "false"}
        aria-label={translate("Your first win")}
        title={translate("Your first win")}
        className="inline-flex h-7 min-w-0 shrink-0 items-center gap-1.5 rounded-full border border-brand-green/30 bg-brand-green/[0.06] px-2 text-[10px] font-semibold leading-none text-foreground sm:h-8 sm:px-2.5 sm:text-[11px]"
      >
        {state.complete ? (
          <Check className="size-3.5 shrink-0 text-brand-green" aria-hidden="true" />
        ) : (
          <Zap className="size-3.5 shrink-0 text-brand-green" aria-hidden="true" />
        )}
        <span className="whitespace-nowrap">
          {completed}/{state.steps.length}
        </span>
        <button
          type="button"
          onClick={close}
          aria-label={translate("Close")}
          className="ml-0.5 grid size-4 shrink-0 place-items-center rounded-full text-muted-foreground hover:text-foreground"
        >
          <X className="size-3" aria-hidden="true" />
        </button>
      </section>
    );
  }

  return (
    <section
      data-testid="first-win"
      data-complete={state.complete ? "true" : "false"}
      aria-label={translate("Your first win")}
      className="card-soft mb-[7px] flex flex-wrap items-center gap-x-4 gap-y-2 border border-brand-green/35 bg-brand-green/[0.06] px-3 py-2 sm:px-4"
    >
      <p className="order-1 min-w-0 flex-1 font-display text-sm font-semibold sm:flex-none">
        {state.complete ? translate("First win done!") : translate("Your first win · 2 min")}
      </p>
      <ol className="order-4 flex min-w-0 basis-full flex-wrap items-center gap-x-3 gap-y-1 text-[11px] sm:order-2 sm:flex-1 sm:basis-auto sm:text-xs">
        {state.steps.map((step, index) => (
          <li key={step.id} className="flex items-center gap-1.5">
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
      <p
        className="order-2 flex items-center gap-1 text-xs font-semibold tabular-nums text-brand-green sm:order-3"
        data-testid="first-win-xp"
      >
        <Zap className="size-3.5" aria-hidden="true" />
        <span>{league.loaded ? state.xp : "—"}</span> <span>XP</span>
      </p>
      {state.next?.to ? (
        <Button asChild size="sm" className="order-5 h-8 basis-full sm:order-4 sm:basis-auto">
          <Link to={state.next.to}>
            {translate(state.next.id === "lesson" ? "Start the lesson" : "Talk to EVO")}
            <ArrowRight aria-hidden="true" />
          </Link>
        </Button>
      ) : null}
      <button
        type="button"
        onClick={close}
        aria-label={translate("Close")}
        className="order-3 grid size-8 place-items-center rounded-full text-muted-foreground hover:text-foreground sm:order-5"
      >
        <X className="size-4" aria-hidden="true" />
      </button>
    </section>
  );
}
