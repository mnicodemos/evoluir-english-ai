// The signed-in student's Premium trial, read with the service role: the
// newest subscription while its free days run (or in the day after they
// ended without a paid one) and what the student did since it started.

import { trialPosition, type TrialJourneyState } from "@/lib/trialJourney";

type SupabaseAdmin = typeof import("@/integrations/supabase/client.server").supabaseAdmin;

export async function loadTrialJourney(
  supabaseAdmin: SupabaseAdmin,
  userId: string,
  now = new Date(),
): Promise<TrialJourneyState | null> {
  const { data: subscriptions, error } = await supabaseAdmin
    .from("subscriptions")
    .select("status, started_at, current_period_start, current_period_end, created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(5);
  if (error || !subscriptions?.length) return null;
  // A paid subscription ends the journey.
  if (subscriptions.some((row) => row.status === "active")) return null;
  const trial = subscriptions[0]!;
  if (trial.status !== "trial" && trial.status !== "canceled") return null;
  const startedAt = trial.current_period_start ?? trial.started_at ?? trial.created_at;
  if (!startedAt || !trial.current_period_end) return null;
  const position = trialPosition(startedAt, trial.current_period_end, now);
  if (!position) return null;
  // An ended trial that Stripe has not yet moved to "active" is not a lost one.
  if (position.day > position.total && trial.status === "trial") return null;

  const count = (value: { count: number | null }) => value.count ?? 0;
  const [profile, conversations, lessons, studyDays] = await Promise.all([
    supabaseAdmin.from("profiles").select("plan_interval").eq("id", userId).maybeSingle(),
    supabaseAdmin
      .from("activities")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("activity_type", "conversation")
      .gte("created_at", startedAt),
    supabaseAdmin
      .from("user_lessons")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .gte("completed_at", startedAt),
    supabaseAdmin
      .from("study_days")
      .select("day", { count: "exact", head: true })
      .eq("user_id", userId)
      .gte("created_at", startedAt),
  ]);
  return {
    ...position,
    canceled: trial.status === "canceled",
    interval: profile.data?.plan_interval === "yearly" ? "yearly" : "monthly",
    endsAt: trial.current_period_end,
    conversations: count(conversations),
    lessons: count(lessons),
    studyDays: count(studyDays),
  };
}
