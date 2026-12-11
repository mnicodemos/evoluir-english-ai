import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { validSignupPassword } from "./signupPassword";
import { vocabularySourcePrompt } from "./vocabularyPrompt";
import { finalTestDescription, lessonSkillLabel } from "./lessonPresentation";
import { refreshLearningCompletion } from "./learningCompletionCache";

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
  it("invalidates actual Dashboard, progress, week and calendar caches after completion", async () => {
    const client = new QueryClient();
    const keys = [
      ["today-study-metrics", "student"], ["next-step", "a1", "student"],
      ["next-step", "a1", "student", "history"], ["weekly-league", "student", "a1"],
      ["weekly-league-history", "student"], ["week-xp-history", "student"],
      ["qualified-study-days", "student", "month"],
    ];
    keys.forEach((key) => client.setQueryData(key, { count: 1 }));
    client.setQueryData(["unrelated"], 1);
    await refreshLearningCompletion(client);
    keys.forEach((key) => expect(client.getQueryState(key)?.isInvalidated).toBe(true));
    expect(client.getQueryState(["unrelated"])?.isInvalidated).toBe(false);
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