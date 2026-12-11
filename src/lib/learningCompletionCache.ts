import type { QueryClient } from "@tanstack/react-query";

/** Every read that changes when a lesson is graded or completed. */
export const LEARNING_COMPLETION_KEYS = [
  "today-study-metrics",
  "next-step",
  "weekly-league",
  "weekly-league-history",
  "week-xp-history",
  "qualified-study-days",
  "progress-latest",
  "study-plan",
  "study-snapshot",
  "user-lessons",
  "minutes-today",
] as const;

const NEXT_STEP_STORE_PREFIX = "evoluir-next-step:";

/** The Dashboard's kept copy of EVO's next step, which predates this completion. */
export function forgetStoredNextStep() {
  try {
    const stale: string[] = [];
    for (let index = 0; index < window.localStorage.length; index += 1) {
      const key = window.localStorage.key(index);
      if (key?.startsWith(NEXT_STEP_STORE_PREFIX)) stale.push(key);
    }
    stale.forEach((key) => window.localStorage.removeItem(key));
  } catch {
    // storage unavailable: the query refresh below still applies
  }
}

/**
 * Refresh all consumers of a graded/completed lesson (owner report,
 * 2026-12-11: XP, completed lessons and skills showed the earlier reading on
 * the way back from a lesson). Screens that are open refetch in place; reads
 * of screens that are not open are dropped, so those screens load what the
 * database holds now instead of showing the old numbers first.
 */
export async function refreshLearningCompletion(queryClient: QueryClient) {
  forgetStoredNextStep();
  for (const key of LEARNING_COMPLETION_KEYS) {
    queryClient.removeQueries({ queryKey: [key], type: "inactive" });
  }
  await Promise.all(
    LEARNING_COMPLETION_KEYS.map((key) => queryClient.invalidateQueries({ queryKey: [key] })),
  );
}
