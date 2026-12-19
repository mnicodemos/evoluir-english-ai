import { describe, expect, it } from "vitest";

import { lessonContentCoherent } from "./lessonCoherence";

describe("lessonContentCoherent (owner test, 2026-12-18)", () => {
  it("refuses a lesson written about another topic", () => {
    expect(
      lessonContentCoherent(
        {
          title: "Conditionals for Work Decisions",
          objective: "Talk about hypothetical situations and regrets.",
        },
        {
          summary: "Scan proposals and reports for key commitments.",
          transcript:
            "EVO: Today we read business documents. Leo: Look for dates, prices and signatures in every proposal and report.",
        },
      ),
    ).toBe(false);
  });

  it("accepts the same lesson written on topic, by stem", () => {
    expect(
      lessonContentCoherent(
        {
          title: "Conditionals for Work Decisions",
          objective: "Talk about hypothetical situations and regrets.",
        },
        {
          summary: "Second and third conditional forms for decisions at work.",
          transcript: "EVO: If we had more time, we would decide differently.",
        },
      ),
    ).toBe(true);
  });

  it("accepts an everyday title whose words appear in the dialogue", () => {
    expect(
      lessonContentCoherent(
        {
          title: "Talking About Your Family",
          objective: "Describe your family with have/has and simple adjectives.",
        },
        {
          summary: "Say who is in your family.",
          transcript: "Leo: Tell me about your family. EVO: I have one brother.",
        },
      ),
    ).toBe(true);
  });

  it("never accepts empty content", () => {
    expect(
      lessonContentCoherent(
        { title: "Reading Business Documents", objective: "Scan proposals." },
        { summary: "", transcript: "" },
      ),
    ).toBe(false);
  });
});

import { podcastCoherent } from "./lessonCoherence";

describe("podcastCoherent (owner test, 2026-12-18 afternoon)", () => {
  const plan = {
    title: "Vocabulary for Meetings at Work",
    objective: "Use meeting vocabulary",
  };
  it("refuses audio about another lesson", () => {
    expect(
      podcastCoherent(plan, {
        title: "Presenting Your Work",
        lines: [{ text: "Today we present slides and charts to the audience." }],
      }),
    ).toBe(false);
  });
  it("refuses the B2 episodes from the owner test of 2026-12-19", () => {
    // An incidental mention of the topic inside another lesson's episode
    // must not pass: the episode title itself is about something else.
    expect(
      podcastCoherent(
        { title: "Travel Vocabulary", objective: "Words for trips and hotels." },
        {
          title: "Writing a Persuasive Proposal",
          lines: [
            { text: "A strong proposal opens with the problem it solves." },
            { text: "Mention the travel budget once, then return to the price." },
            { text: "Close by asking for a decision this week." },
          ],
        },
      ),
    ).toBe(false);
    expect(
      podcastCoherent(
        {
          title: "Conditionals for Work Decisions",
          objective: "Talk about hypothetical situations and regrets.",
        },
        {
          title: "Reading Business Documents",
          lines: [
            { text: "Scan the report for dates and signatures." },
            { text: "If a clause is unclear, ask before you sign." },
          ],
        },
      ),
    ).toBe(false);
  });
  it("accepts audio about the lesson", () => {
    expect(
      podcastCoherent(plan, {
        title: "Meetings at Work",
        lines: [{ text: "In a meeting, the agenda lists the topics for work." }],
      }),
    ).toBe(true);
  });
});
