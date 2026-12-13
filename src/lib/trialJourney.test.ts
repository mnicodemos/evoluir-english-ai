import { describe, expect, it } from "vitest";

import {
  fillTrial,
  trialJourneyTexts,
  trialMessage,
  trialPosition,
  type TrialJourneyState,
} from "./trialJourney";
import { uiPt } from "./uiDictionary";

const start = "2026-12-14T15:00:00Z";
const end = "2026-12-21T15:00:00Z";
const at = (iso: string) => new Date(iso);
const state = (patch: Partial<TrialJourneyState>): TrialJourneyState => ({
  day: 1,
  total: 7,
  canceled: false,
  interval: "monthly",
  endsAt: end,
  conversations: 4,
  lessons: 2,
  studyDays: 5,
  ...patch,
});

describe("trialPosition", () => {
  it("counts the day from the start and keeps the last day until the end", () => {
    expect(trialPosition(start, end, at("2026-12-14T15:00:01Z"))).toEqual({ day: 1, total: 7 });
    expect(trialPosition(start, end, at("2026-12-19T16:00:00Z"))).toEqual({ day: 6, total: 7 });
    expect(trialPosition(start, end, at("2026-12-21T14:59:00Z"))).toEqual({ day: 7, total: 7 });
  });

  it("gives one recovery day after the end, then nothing", () => {
    expect(trialPosition(start, end, at("2026-12-22T14:00:00Z"))).toEqual({ day: 8, total: 7 });
    expect(trialPosition(start, end, at("2026-12-22T15:00:00Z"))).toBeNull();
  });

  it("ignores a paid period (a month or a year) and a time before the start", () => {
    expect(trialPosition(start, "2027-01-14T15:00:00Z", at("2026-12-15T00:00:00Z"))).toBeNull();
    expect(trialPosition(start, end, at("2026-12-13T00:00:00Z"))).toBeNull();
  });
});

describe("trialMessage", () => {
  it("gives a mission on each of the first days", () => {
    const routes = [1, 2, 3, 4, 5].map((day) => trialMessage(state({ day })).to);
    expect(routes).toEqual(["/coach", "/call", "/writing", "/mistakes", "/progress"]);
  });

  it("shows progress and what is at stake on day 6, with the price and the date", () => {
    const message = trialMessage(state({ day: 6 }));
    expect(fillTrial(message.title, state({ day: 6 }), "en")).toBe(
      "Your trial so far: 4 conversations, 2 lessons, 5 study days",
    );
    expect(fillTrial(message.body, state({ day: 6 }), "en")).toContain(
      "From 21/12 it is R$ 79,90/month",
    );
    const canceled = trialMessage(state({ day: 6, canceled: true }));
    expect(fillTrial(canceled.body, state({ day: 6, canceled: true }), "en")).toContain(
      "you would lose",
    );
  });

  it("states the yearly price for a yearly trial and never promises a charge after a cancel", () => {
    const yearly = state({ day: 7, interval: "yearly" });
    expect(fillTrial(trialMessage(yearly).body, yearly, "pt")).toContain("R$ 799,90/ano");
    expect(trialMessage(state({ day: 7, canceled: true })).body).toContain(
      "Nothing will be charged",
    );
  });

  it("invites the student back on the day after the trial ended", () => {
    const message = trialMessage(state({ day: 8 }));
    expect(message.to).toBe("/premium");
    expect(fillTrial(message.body, state({ day: 8 }), "en")).toContain("R$ 79,90/month");
  });

  it("has every text translated to Portuguese", () => {
    for (const text of trialJourneyTexts()) expect(uiPt[text], text).toBeTruthy();
  });
});
