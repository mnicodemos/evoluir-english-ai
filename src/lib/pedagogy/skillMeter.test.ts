import { describe, expect, it } from "vitest";

import { buildNextStep } from "./nextStep";
import { onCardSkills, priorityCandidates, skillMeterRows } from "./skillMeter";

describe("skill meter", () => {
  it("shows the five card skills in order, unmeasured when there is no evidence", () => {
    const rows = skillMeterRows([], null);
    expect(rows.map((row) => row.skill)).toEqual([
      "listening",
      "speaking",
      "reading",
      "writing",
      "grammar",
    ]);
    expect(rows.every((row) => row.value === null && row.status === "not_measured")).toBe(true);
  });

  it("treats insufficient evidence as not measured, not as a low score", () => {
    const [listening] = skillMeterRows(
      [{ skill: "listening", score: 40, cefrLevel: "insufficient_evidence", evidenceCount: 1 }],
      null,
    );
    expect(listening).toMatchObject({ value: null, status: "not_measured", evidenceCount: 1 });
  });

  it("labels measured skills by score and keeps Priority only for EVO's choice", () => {
    const rows = skillMeterRows(
      [
        { skill: "listening", score: 91.4, cefrLevel: "B2", evidenceCount: 12 },
        { skill: "speaking", score: 58, cefrLevel: "B1", evidenceCount: 3 },
        { skill: "reading", score: 67, cefrLevel: "B1", evidenceCount: 3 },
        { skill: "writing", score: 70, cefrLevel: "B2", evidenceCount: 4 },
        { skill: "grammar", score: 40, cefrLevel: "A2", evidenceCount: 6 },
      ],
      "speaking",
    );
    expect(rows.map((row) => [row.skill, row.value, row.status])).toEqual([
      ["listening", 91, "strong"],
      ["speaking", 58, "priority"],
      ["reading", 67, "on_track"],
      ["writing", 70, "on_track"],
      ["grammar", 40, "needs_work"],
    ]);
  });

  it("marks the priority skill even before it is measured", () => {
    const rows = skillMeterRows([], "writing");
    expect(rows.find((row) => row.skill === "writing")).toMatchObject({
      value: null,
      status: "priority",
    });
  });
});

describe("skillMeterRows after a level change", () => {
  it("counts only the measurements of the current level", () => {
    const rows = skillMeterRows(
      [
        { skill: "listening", score: 82, cefrLevel: "b2", evidenceCount: 6 },
        { skill: "writing", score: 81, cefrLevel: "c1", evidenceCount: 3 },
        { skill: "speaking", score: 45, cefrLevel: "b2", evidenceCount: 2 },
      ],
      "listening",
      undefined,
      "c1",
    );
    const pick = (skill: string) => rows.find((row) => row.skill === skill);
    const [listening, speaking, writing] = [pick("listening"), pick("speaking"), pick("writing")];
    expect(listening).toMatchObject({ value: null, status: "priority", evidenceCount: 0 });
    expect(speaking).toMatchObject({ value: null, status: "not_measured" });
    expect(writing).toMatchObject({ value: 81, status: "on_track", evidenceCount: 3 });
  });
});

describe("priority candidates", () => {
  it("keeps only the skills shown on the card", () => {
    const skills = ["listening", "vocabulary", "pronunciation", "reading", "grammar"].map(
      (skill) => ({ skill }),
    );
    expect(onCardSkills(skills).map((item) => item.skill)).toEqual([
      "listening",
      "reading",
      "grammar",
    ]);
  });

  it("adds the card skills never measured once something is measured", () => {
    const measured = [
      { skill: "grammar", score: 99, confidence: 0.92, cefrLevel: "A2" },
      { skill: "vocabulary", score: 100, confidence: 0.8, cefrLevel: "A2" },
    ];
    const candidates = priorityCandidates(measured);
    expect(candidates.map((item) => item.skill).sort()).toEqual([
      "grammar",
      "listening",
      "reading",
      "speaking",
      "writing",
    ]);
    // Grammar at 99% is never the priority while other skills have no data.
    const step = buildNextStep({
      skills: candidates,
      currentLevel: "A2",
      recurringErrors: [],
      recentlyPractised: ["grammar"],
      lessonBySkill: {},
    });
    expect(step.prioritySkill).not.toBe("grammar");
    expect(step.reason).toBe("not_measured_yet");
  });

  it("stays empty for a student with nothing measured", () => {
    expect(priorityCandidates([])).toEqual([]);
  });
});
