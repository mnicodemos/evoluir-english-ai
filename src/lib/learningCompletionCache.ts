import type { QueryClient } from "@tanstack/react-query";

/** Refresh all consumers of a graded/completed lesson, including inactive pages. */
export async function refreshLearningCompletion(queryClient: QueryClient) {
  await Promise.all(
    [
      "today-study-metrics",
      "next-step",
      "weekly-league",
      "weekly-league-history",
      "week-xp-history",
      "qualified-study-days",
    ].map((key) => queryClient.invalidateQueries({ queryKey: [key] })),
  );
}