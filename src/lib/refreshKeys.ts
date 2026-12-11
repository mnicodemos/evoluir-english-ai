import type { QueryClient } from "@tanstack/react-query";

import { forgetStoredNextStep } from "./learningCompletionCache";

/**
 * Data that changes when the student finishes an activity (writing, talking,
 * quiz, unit/final test). Content catalogues (lessons, flashcards, vocabulary
 * catalogue, dictionary) are NOT listed here: they do not change, so refetching
 * them only delays the screen.
 */
export const ACTIVITY_REFRESH_KEYS = [
  ["profile"],
  ["study-snapshot"],
  ["today-study-metrics"],
  ["next-step"],
  ["proof-of-progress"],
  ["user-vocabulary-mastery"],
  ["quiz-results"],
  ["user-lessons"],
  ["lesson-round"],
  ["learning-profile"],
  ["activities-recent"],
  ["progress-latest"],
  ["progress-history"],
  ["skill-history"],
  ["overall-average"],
  ["minutes-today"],
  ["minutes-by-day"],
  ["weekly-frequency"],
  ["qualified-study-days"],
  ["total-credited-study-days"],
  ["study-frequency"],
  // The plan's day turns "done" (and leaves the notifications) as soon as
  // the activity is saved, not after the 5-minute cache.
  ["study-plan"],
  ["weekly-league"],
  ["weekly-league-history"],
  ["week-xp-history"],
] as const;

/** Data that depends on the CEFR level the student is studying. */
export const LEVEL_REFRESH_KEYS = [
  ["profile"],
  ["study-snapshot"],
  ["next-step"],
  ["proof-of-progress"],
  ["lesson-round"],
  ["user-lessons"],
  ["progress-latest"],
  ["progress-history"],
  ["skill-history"],
  ["overall-average"],
  ["daily-words"],
  ["vocabulary-progress"],
  ["vocabulary-batch-progress"],
  ["user-vocabulary-mastery"],
  ["study-plan"],
  ["minutes-by-day"],
] as const;

/**
 * Screens that are open refetch in place; the reads of screens that are not
 * open are dropped, so those screens load what the database holds now instead
 * of showing the earlier numbers first (owner report, 2026-12-11: XP, lessons
 * and skills showed the old reading on the way back from an activity). The
 * Dashboard's kept copy of EVO's next step predates the activity and goes too.
 */
function invalidateAll(queryClient: QueryClient, keys: ReadonlyArray<ReadonlyArray<string>>) {
  forgetStoredNextStep();
  for (const queryKey of keys) {
    queryClient.removeQueries({ queryKey: [...queryKey], type: "inactive" });
  }
  return Promise.all(
    keys.map((queryKey) => queryClient.invalidateQueries({ queryKey: [...queryKey] })),
  );
}

/** Refreshes exactly what a finished activity can change. */
export function refreshAfterActivity(queryClient: QueryClient) {
  return invalidateAll(queryClient, ACTIVITY_REFRESH_KEYS);
}

/** Refreshes exactly what a level change can change. */
export function refreshAfterLevelChange(queryClient: QueryClient) {
  return invalidateAll(queryClient, LEVEL_REFRESH_KEYS);
}
