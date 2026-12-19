import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { validSignupPassword } from "./signupPassword";
import { vocabularySourcePrompt } from "./vocabularyPrompt";
import { finalTestDescription, lessonSkillLabel } from "./lessonPresentation";
import { refreshLearningCompletion } from "./learningCompletionCache";
import { cardMeaning, cardTranslationLine } from "./flashcards";
import { buildStudyPlan } from "./studyPlan";
import { coachReplyMessages } from "./ai-prompts";
import { fallbackOpenersFor, rolePlaysForGoal } from "@/components/coach/coachScenarios";

describe("signup password requirements", () => {
  it("requires at least six characters", () => {
    expect(validSignupPassword("abc12")).toBe(false);
    expect(validSignupPassword("abc123")).toBe(true);
  });
  it("requires both letters and numbers", () => {
    expect(validSignupPassword("abcdef")).toBe(false);
    expect(validSignupPassword("123456")).toBe(false);
    expect(validSignupPassword("abc123")).toBe(true);
  });
});

describe("vocabulary source for a new student", () => {
  it("does not require opened lessons when none exist", () => {
    expect(vocabularySourcePrompt(16, false)).toContain("No opened lessons are required");
    expect(vocabularySourcePrompt(16, false)).not.toContain("come from the lessons listed");
  });
  it("keeps lesson-based vocabulary when lessons exist", () => {
    expect(vocabularySourcePrompt(16, true)).toContain("come from the lessons listed");
  });
});

describe("lesson completion cache", () => {
  const keys = [
    ["today-study-metrics", "student"],
    ["next-step", "a1", "student"],
    ["next-step", "a1", "student", "history"],
    ["weekly-league", "student", "a1"],
    ["weekly-league-history", "student"],
    ["week-xp-history", "student"],
    ["qualified-study-days", "student", "month"],
    ["progress-latest", "student", "a1"],
    ["study-snapshot", "student"],
    ["user-lessons"],
  ];

  it("drops the earlier reading of screens that are not open, so they load fresh", async () => {
    const client = new QueryClient();
    keys.forEach((key) => client.setQueryData(key, { count: 1 }));
    client.setQueryData(["unrelated"], 1);
    await refreshLearningCompletion(client);
    keys.forEach((key) => expect(client.getQueryData(key)).toBeUndefined());
    expect(client.getQueryData(["unrelated"])).toBe(1);
    client.clear();
  });

  it("refetches the reads of the screen that is open", async () => {
    const client = new QueryClient();
    let reads = 0;
    const observer = new QueryObserver(client, {
      queryKey: ["user-lessons"],
      queryFn: () => ++reads,
      staleTime: Infinity,
    });
    const stop = observer.subscribe(() => undefined);
    await vi.waitFor(() => expect(client.getQueryData(["user-lessons"])).toBe(1));
    await refreshLearningCompletion(client);
    expect(reads).toBe(2);
    expect(client.getQueryData(["user-lessons"])).toBe(2);
    stop();
    client.clear();
  });
});

describe("individual lesson skill", () => {
  it("a listening lesson in a speaking unit is listening", () => {
    expect(lessonSkillLabel("listening", "speaking")).toBe("Listening");
  });
  it("keeps the speaking label for talking lessons", () => {
    expect(lessonSkillLabel("talking", "grammar")).toBe("Speaking");
  });
});

describe("top CEFR level", () => {
  it("C2 completes the level instead of promising another level", () => {
    expect(finalTestDescription("c2")).not.toContain("next level");
    expect(finalTestDescription("c2")).toContain("complete C2");
    expect(finalTestDescription("c1")).toContain("next level");
  });
});
describe("flashcard texts", () => {
  it("names the word a translation belongs to when the back shows a whole sentence", () => {
    const card = { word: "Good morning", translation: "Bom dia" };
    expect(cardTranslationLine(card, "Good morning. My name is Ana.")).toBe(
      "Good morning = Bom dia",
    );
    expect(cardTranslationLine(card, "Good morning.")).toBe("Bom dia");
    expect(cardTranslationLine({ word: "proxy", translation: "" }, "Proxy")).toBe("");
  });

  it("never explains a word with the word itself", () => {
    expect(
      cardMeaning({
        word: "proxy",
        answer: "Proxy",
        definition: "A measure standing in for something else.",
      }),
    ).toBe("A measure standing in for something else.");
    expect(cardMeaning({ word: "proxy", answer: "Proxy", definition: null })).toBe("");
  });
});

describe("weekly plan for a new account", () => {
  const base = {
    goal: "conversation",
    dailyMinutes: 15,
    daysPerWeek: 3,
    focus: "balanced" as const,
    level: "a1",
    lessons: [],
    minutesThisWeek: 0,
    // Friday of a Monday-Wednesday-Friday plan.
    today: "2026-12-11",
  };

  it("does not mark days before the account existed as missed", () => {
    const plan = buildStudyPlan({ ...base, startDate: "2026-12-11" });
    expect(plan.days.map((day) => day.status)).toEqual(["before_start", "before_start", "today"]);
  });

  it("still marks days missed after the account was created", () => {
    const plan = buildStudyPlan({ ...base, startDate: "2026-12-01" });
    expect(plan.days.map((day) => day.status)).toEqual(["missed", "missed", "today"]);
  });
});

describe("EVO at the student's level", () => {
  const system = (level: string, scenario = "travel") =>
    coachReplyMessages(scenario, level, "conversation", undefined, [])[0]?.content ?? "";

  it("keeps C1 and C2 conversations at their level, with no service encounters", () => {
    for (const level of ["c1", "c2"]) {
      const text = system(level);
      expect(text).toContain("never simplify to B1-B2");
      expect(text).toContain("Academic English");
      expect(text).not.toMatch(/airport|hotel|restaurant/i);
      expect(text).not.toContain("maximum 2 sentences");
    }
  });

  it("keeps simple situations and short turns for the first levels", () => {
    const text = system("a2");
    expect(text).toContain("Travel English");
    expect(text).toContain("maximum 2 sentences");
  });

  it("honours a request to be challenged or refined at every level", () => {
    for (const level of ["a1", "b1", "c2"]) {
      expect(system(level)).toContain("challenge their reasoning");
    }
  });

  it("offers debate and academic situations from C1, never hotel or restaurant", () => {
    const advanced = rolePlaysForGoal("travel", "c1").map((play) => play.id);
    expect(advanced).toContain("formal-debate");
    expect(advanced).not.toContain("restaurant");
    expect(advanced).not.toContain("hotel-check-in");
    expect(["hotel-check-in", "restaurant", "airport"]).toContain(
      rolePlaysForGoal("travel", "a2")[0]?.id,
    );
    for (const id of ["everyday", "professional", "travel"] as const) {
      for (const line of fallbackOpenersFor(id, "c2")) {
        expect(line).not.toMatch(/airport|hotel|restaurant/i);
      }
    }
  });
});

describe("lessons of a level not reached yet", () => {
  it("tells a higher level from the student's own and earlier ones", async () => {
    const { isLevelAbove } = await import("./level");
    expect(isLevelAbove("b1", "a1")).toBe(true);
    expect(isLevelAbove("a1", "a1")).toBe(false);
    expect(isLevelAbove("a1", "b2")).toBe(false);
    expect(isLevelAbove("b1", null)).toBe(false);
  });
});
