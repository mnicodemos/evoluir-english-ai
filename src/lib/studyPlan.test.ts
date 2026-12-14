import { describe, expect, it } from "vitest";

import {
  buildStudyPlan,
  planReasonText,
  normalizeStudyDays,
  skillSequence,
  type PlanLesson,
  type StudyPlanInput,
} from "./studyPlan";

const lessons: PlanLesson[] = [
  { id: "l1", title: "Listening to a Debate", skill: "listening", level: "b2", completed: true },
  { id: "l2", title: "Defending Your Position", skill: "talking", level: "b2", completed: false },
  { id: "l3", title: "Argument Vocabulary", skill: "vocabulary", level: "b2", completed: false },
];

function input(overrides: Partial<StudyPlanInput> = {}): StudyPlanInput {
  return {
    goal: "conversation",
    dailyMinutes: 30,
    daysPerWeek: 3,
    focus: "balanced",
    level: "b2",
    lessons,
    minutesThisWeek: 45,
    ...overrides,
  };
}

describe("custom study weekdays", () => {
  it("uses any explicitly selected weekdays in Monday-first order", () => {
    expect(normalizeStudyDays(["Saturday", "Monday", "Thursday"], 3)).toEqual([
      "Monday",
      "Thursday",
      "Saturday",
    ]);
  });

  it("restores all seven weekdays when the legacy frequency says seven but the saved list is stale", () => {
    expect(normalizeStudyDays(["Monday", "Wednesday", "Friday"], 7)).toEqual([
      "Monday",
      "Tuesday",
      "Wednesday",
      "Thursday",
      "Friday",
      "Saturday",
      "Sunday",
    ]);
  });

  it("preserves a matching custom weekday selection", () => {
    expect(normalizeStudyDays(["Saturday", "Monday", "Thursday"], 3)).toEqual([
      "Monday",
      "Thursday",
      "Saturday",
    ]);
  });

  it("preserves legacy frequency defaults when no weekday list exists", () => {
    expect(normalizeStudyDays(null, 2)).toEqual(["Tuesday", "Thursday"]);
  });

  it("uses a consistent legacy weekday pattern for every supported weekly frequency", () => {
    expect(normalizeStudyDays(null, 1)).toEqual(["Wednesday"]);
    expect(normalizeStudyDays(null, 2)).toEqual(["Tuesday", "Thursday"]);
    expect(normalizeStudyDays(null, 3)).toEqual(["Monday", "Wednesday", "Friday"]);
    expect(normalizeStudyDays(null, 4)).toEqual(["Monday", "Tuesday", "Thursday", "Friday"]);
    expect(normalizeStudyDays(null, 5)).toEqual([
      "Monday",
      "Tuesday",
      "Wednesday",
      "Thursday",
      "Friday",
    ]);
    expect(normalizeStudyDays(null, 6)).toEqual([
      "Monday",
      "Tuesday",
      "Wednesday",
      "Thursday",
      "Friday",
      "Saturday",
    ]);
    expect(normalizeStudyDays(null, 7)).toHaveLength(7);
    expect(normalizeStudyDays([], 4)).toEqual(["Monday", "Tuesday", "Thursday", "Friday"]);
  });
});

describe("studyPlan", () => {
  it("uses the fixed week days for legacy frequency inputs", () => {
    expect(buildStudyPlan(input({ daysPerWeek: 2 })).days.map((d) => d.day)).toEqual([
      "Tuesday",
      "Thursday",
    ]);
    expect(buildStudyPlan(input({ daysPerWeek: 3 })).days.map((d) => d.day)).toEqual([
      "Monday",
      "Wednesday",
      "Friday",
    ]);
    expect(buildStudyPlan(input({ daysPerWeek: 7 })).days).toHaveLength(7);
  });

  it("puts the focus area on every other day", () => {
    expect(skillSequence("conversation", "writing", 4)).toEqual([
      "writing",
      "speaking",
      "writing",
      "listening",
    ]);
  });

  it("rotates goal skills when the focus is balanced", () => {
    expect(skillSequence("work", "balanced", 3)).toEqual(["vocabulary", "writing", "speaking"]);
  });

  it("reuses existing lessons and never repeats one in the same week", () => {
    const plan = buildStudyPlan(input({ daysPerWeek: 7, focus: "balanced" }));
    const ids = plan.days.map((d) => d.lessonId).filter(Boolean);
    expect(new Set(ids).size).toBe(ids.length);
    expect(plan.days.find((d) => d.skill === "speaking")?.title).toBe("Defending Your Position");
  });

  it("falls back to existing practice surfaces when no lesson matches", () => {
    const plan = buildStudyPlan(input({ lessons: [], focus: "listening", daysPerWeek: 2 }));
    expect(plan.days[0]).toMatchObject({
      title: "Listening Lab",
      to: "/listening",
      lessonId: null,
    });
  });

  it("tracks weekly progress from this week's practice, not lessons done in the past", () => {
    // l1 (listening) was completed some earlier week: it does not count now.
    const plan = buildStudyPlan(
      input({ daysPerWeek: 3, focus: "listening", minutesThisWeek: 60, today: "2026-10-06" }),
    );
    expect(plan.weeklyMinutesTarget).toBe(90);
    expect(plan.minutesThisWeek).toBe(60);
    expect(plan.completedCount).toBe(0);
    expect(plan.totalCount).toBe(3);
    expect(plan.progressPercent).toBe(0);
  });
});

describe("studyPlan week with real dates", () => {
  // Tuesday 2026-10-06: the week runs Monday 10/05 to Sunday 10/11.
  const today = "2026-10-06";

  it("puts every plan day on its real date and marks today, missed and upcoming", () => {
    const plan = buildStudyPlan(input({ daysPerWeek: 5, today }));
    expect(plan.weekStart).toBe("2026-10-05");
    expect(plan.weekEnd).toBe("2026-10-11");
    expect(plan.days.map((d) => [d.day, d.date, d.status])).toEqual([
      ["Monday", "2026-10-05", "missed"],
      ["Tuesday", "2026-10-06", "today"],
      ["Wednesday", "2026-10-07", "upcoming"],
      ["Thursday", "2026-10-08", "upcoming"],
      ["Friday", "2026-10-09", "upcoming"],
    ]);
    expect(plan.nextIndex).toBe(1);
  });

  it("marks a day done when its skill was practised this week and shows that lesson", () => {
    const plan = buildStudyPlan(
      input({
        daysPerWeek: 3,
        focus: "speaking",
        today,
        practice: [
          { skill: "speaking", date: "2026-10-05", lessonId: "l9", title: "Small Talk at Work" },
          // Last week's practice never counts.
          { skill: "speaking", date: "2026-10-01" },
        ],
      }),
    );
    expect(plan.days[0]).toMatchObject({
      skill: "speaking",
      status: "done",
      completed: true,
      title: "Small Talk at Work",
      lessonId: "l9",
    });
    // The second speaking day is still open, with a lesson not yet completed.
    expect(plan.days[2]).toMatchObject({ skill: "speaking", status: "upcoming" });
    expect(plan.completedCount).toBe(1);
  });

  it("never plans a lesson the student already completed", () => {
    const plan = buildStudyPlan(input({ daysPerWeek: 7, focus: "listening", today }));
    expect(plan.days.some((d) => d.lessonId === "l1")).toBe(false);
    expect(plan.days.find((d) => d.skill === "listening")).toMatchObject({
      title: "Listening Lab",
      to: "/listening",
    });
  });

  it("on a day off, points to the earliest missed day to catch up", () => {
    // 3 days a week = Monday, Wednesday, Friday; Tuesday is a day off.
    const plan = buildStudyPlan(input({ daysPerWeek: 3, today }));
    expect(plan.days.some((d) => d.status === "today")).toBe(false);
    expect(plan.nextIndex).toBe(0);
  });

  it("does not let Monday practice complete future days of the same skill", () => {
    const plan = buildStudyPlan(
      input({
        daysPerWeek: 5,
        focus: "listening",
        today: "2026-10-05", // Monday
        practice: [
          { skill: "listening", date: "2026-10-05" },
          { skill: "speaking", date: "2026-10-05" },
          { skill: "vocabulary", date: "2026-10-05" },
          { skill: "grammar", date: "2026-10-05" },
          { skill: "writing", date: "2026-10-05" },
        ],
      }),
    );

    expect(plan.completedCount).toBe(1);
    expect(plan.progressPercent).toBe(20);
    expect(plan.days[0]).toMatchObject({ day: "Monday", status: "done" });
    expect(plan.days.slice(1).every((day) => !day.completed)).toBe(true);
  });

  it("completes today's slot with any practice, not only its own skill", () => {
    // Test report, 2026-12-14: a finished lesson left the plan at 0/3
    // because Monday's planned skill was Vocabulary.
    const plan = buildStudyPlan(
      input({
        daysPerWeek: 3,
        today: "2026-12-14", // Monday
        practice: [{ skill: "reading", date: "2026-12-14" }],
      }),
    );
    expect(plan.days[0]).toMatchObject({ day: "Monday", completed: true });
    expect(plan.completedCount).toBe(1);
    expect(plan.days.slice(1).every((day) => !day.completed)).toBe(true);
  });

  it("allows a later practice day to catch up a missed slot without completing future slots", () => {
    const plan = buildStudyPlan(
      input({
        daysPerWeek: 5,
        focus: "listening",
        today: "2026-10-06", // Tuesday
        practice: [
          { skill: "listening", date: "2026-10-06" },
          { skill: "speaking", date: "2026-10-06" },
        ],
      }),
    );

    expect(plan.days[0]).toMatchObject({ day: "Monday", completed: true });
    expect(plan.days[1]).toMatchObject({ day: "Tuesday", completed: true });
    expect(plan.days[2]).toMatchObject({ day: "Wednesday", completed: false });
  });

  it("counts repeated practice of one skill on the same date as one practice day", () => {
    const plan = buildStudyPlan(
      input({
        daysPerWeek: 5,
        focus: "listening",
        today: "2026-10-08", // Thursday
        practice: [
          { skill: "listening", date: "2026-10-08" },
          { skill: "listening", date: "2026-10-08" },
        ],
      }),
    );

    // Thursday's two listening activities can catch up only one missed
    // listening slot; the other missed slot and Friday remain incomplete.
    expect(plan.days[0]).toMatchObject({ day: "Monday", skill: "listening", completed: true });
    expect(plan.days[2]).toMatchObject({ day: "Wednesday", skill: "listening", completed: false });
    expect(plan.days[4]).toMatchObject({ day: "Friday", skill: "listening", completed: false });
    expect(plan.completedCount).toBe(1);
  });

  it("has nothing next when the whole week is done", () => {
    const plan = buildStudyPlan(
      input({
        daysPerWeek: 2,
        focus: "balanced",
        today: "2026-10-08",
        practice: [
          { skill: "speaking", date: "2026-10-06" },
          { skill: "listening", date: "2026-10-08" },
        ],
      }),
    );
    expect(plan.days.every((d) => d.status === "done")).toBe(true);
    expect(plan.nextIndex).toBeNull();
  });
});

describe("studyPlan adaptive layer", () => {
  const needs = [
    { skill: "speaking", score: 80, confidence: 0.9, recentlyPractised: true },
    { skill: "listening", score: 40, confidence: 0.8, recentlyPractised: false },
    { skill: "vocabulary", score: null, confidence: null, recentlyPractised: false },
    { skill: "grammar", score: 70, confidence: 0.3, recentlyPractised: true },
  ];

  it("keeps the goal skills but orders them by existing evidence", () => {
    expect(skillSequence("conversation", "balanced", 4, needs)).toEqual([
      "vocabulary",
      "grammar",
      "listening",
      "speaking",
    ]);
  });

  it("keeps the chosen focus area on every other day even with needs", () => {
    const sequence = skillSequence("conversation", "writing", 4, needs);
    expect(sequence[0]).toBe("writing");
    expect(sequence[2]).toBe("writing");
  });

  it("explains the plan from the existing evidence only", () => {
    const plan = buildStudyPlan(input({ daysPerWeek: 7, focus: "balanced", needs }));
    const texts = plan.reasons.map(planReasonText);
    expect(texts).toContain("Vocabulary has not been measured yet");
    expect(texts).toContain("Activities match your level");
    expect(texts).toContain("Your main goal stays the priority");
  });

  it("does not invent evidence when the student has none", () => {
    const plan = buildStudyPlan(input({ needs: [] }));
    expect(plan.reasons.map(planReasonText)).toContain(
      "Complete an activity to personalise your plan further",
    );
  });

  it("keeps working for plans built without evidence (Phase 22A behaviour)", () => {
    expect(skillSequence("work", "balanced", 3)).toEqual(["vocabulary", "writing", "speaking"]);
  });
});
