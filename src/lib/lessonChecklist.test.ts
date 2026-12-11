import { describe, expect, it } from "vitest";

import { flashcardsDone, lessonChecklist } from "@/lib/lessonChecklist";

const base = {
  hasVideo: true,
  videoWatched: false,
  cardsTotal: 10,
  cardsReviewed: 0,
  quizPassed: false,
};

describe("lesson checklist", () => {
  it("lists the three steps of a lesson", () => {
    expect(lessonChecklist(base).items.map((item) => item.id)).toEqual([
      "video",
      "flashcards",
      "quiz",
    ]);
  });

  it("points out when only the video confirmation is missing", () => {
    const state = lessonChecklist({
      ...base,
      cardsReviewed: 10,
      quizPassed: true,
    });
    expect(state.onlyVideoPending).toBe(true);
    expect(state.allDone).toBe(false);
    expect(state.pending).toEqual(["video"]);
  });

  it("is complete when everything is done", () => {
    const state = lessonChecklist({
      ...base,
      videoWatched: true,
      cardsReviewed: 10,
      quizPassed: true,
    });
    expect(state.allDone).toBe(true);
    expect(state.onlyVideoPending).toBe(false);
  });

  it("does not ask for a video the lesson does not have", () => {
    const state = lessonChecklist({ ...base, hasVideo: false });
    expect(state.pending).not.toContain("video");
  });

  it("is done only once every card was rated", () => {
    expect(flashcardsDone(3, 2)).toBe(false);
    expect(flashcardsDone(10, 7)).toBe(false);
    expect(flashcardsDone(10, 10)).toBe(true);
    expect(flashcardsDone(0, 0)).toBe(true);
  });

  it("still reports the quiz as pending when the score is low", () => {
    const state = lessonChecklist({ ...base, videoWatched: true, cardsReviewed: 10 });
    expect(state.pending).toEqual(["quiz"]);
    expect(state.onlyVideoPending).toBe(false);
  });
});

describe("lesson audio step", () => {
  it("asks to listen to the podcast until it was heard to the end", () => {
    const base = { hasVideo: false, cardsTotal: 0, cardsReviewed: 0, quizPassed: false };
    const pending = lessonChecklist({ ...base, podcast: true, videoWatched: false });
    expect(pending.items[0]).toEqual({
      id: "video",
      label: "Listen to the lesson audio",
      done: false,
    });
    const heard = lessonChecklist({ ...base, podcast: true, videoWatched: true });
    expect(heard.items[0]?.done).toBe(true);
  });
  it("keeps only the quiz for the review lessons", () => {
    const pending = lessonChecklist({
      hasVideo: true,
      podcast: true,
      videoWatched: false,
      cardsTotal: 8,
      cardsReviewed: 0,
      quizPassed: false,
      quizOnly: true,
    });
    expect(pending.items.map((item) => item.id)).toEqual(["quiz"]);
    expect(pending.onlyVideoPending).toBe(false);
    const done = lessonChecklist({
      hasVideo: true,
      podcast: true,
      videoWatched: false,
      cardsTotal: 8,
      cardsReviewed: 0,
      quizPassed: true,
      quizOnly: true,
    });
    expect(done.allDone).toBe(true);
  });
});
