import { describe, expect, it } from "vitest";

import { LEARNING_COMPLETION_KEYS } from "./learningCompletionCache";
import { ACTIVITY_REFRESH_KEYS } from "./refreshKeys";

// The unit test, the Final Test, the Writing correction and the AI Speaking
// report refresh ACTIVITY_REFRESH_KEYS; the lesson quiz refreshes
// LEARNING_COMPLETION_KEYS. They must update the same checklist, XP and
// Dashboard reads, without a reload.
describe("what a finished activity refreshes", () => {
  const activity = new Set<string>(ACTIVITY_REFRESH_KEYS.map((key) => key[0]));

  it("covers everything the lesson quiz refreshes", () => {
    for (const key of LEARNING_COMPLETION_KEYS) expect(activity.has(key)).toBe(true);
  });

  it("covers the checklist, the XP and the Dashboard reads", () => {
    for (const key of [
      "user-lessons",
      "quiz-results",
      "weekly-league",
      "week-xp-history",
      "today-study-metrics",
      "minutes-today",
      "next-step",
      "study-snapshot",
      "qualified-study-days",
      "profile",
    ]) {
      expect(activity.has(key)).toBe(true);
    }
  });
});
