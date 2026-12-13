import { describe, expect, it } from "vitest";

import { firstWinState, showFirstWin } from "./firstWin";

describe("firstWinState", () => {
  it("starts with the level done and the short lesson next", () => {
    const state = firstWinState({ level: "a1", lessonsCompleted: 0, conversations: 0, weekXp: 0 });
    expect(state.steps.map((step) => step.done)).toEqual([true, false, false]);
    expect(state.next?.to).toBe("/learning");
    expect(state.complete).toBe(false);
  });

  it("moves to EVO after the lesson and completes with the conversation", () => {
    const afterLesson = firstWinState({
      level: "a1",
      lessonsCompleted: 1,
      conversations: 0,
      weekXp: 20,
    });
    expect(afterLesson.next?.to).toBe("/coach");
    const done = firstWinState({ level: "a1", lessonsCompleted: 1, conversations: 1, weekXp: 60 });
    expect(done.complete).toBe(true);
    expect(done.next).toBeNull();
    expect(done.xp).toBe(60);
  });

  it("a student who talked to EVO first still gets the lesson as the next step", () => {
    const state = firstWinState({ level: "b1", lessonsCompleted: 0, conversations: 1, weekXp: 40 });
    expect(state.next?.id).toBe("lesson");
  });
});

describe("showFirstWin", () => {
  const now = new Date("2026-12-14T12:00:00Z");
  it("shows for three days after the signup, never once closed", () => {
    expect(showFirstWin("2026-12-14T11:58:00Z", false, now)).toBe(true);
    expect(showFirstWin("2026-12-11T13:00:00Z", false, now)).toBe(true);
    expect(showFirstWin("2026-12-11T11:00:00Z", false, now)).toBe(false);
    expect(showFirstWin("2026-12-14T11:58:00Z", true, now)).toBe(false);
    expect(showFirstWin(null, false, now)).toBe(false);
  });
});
