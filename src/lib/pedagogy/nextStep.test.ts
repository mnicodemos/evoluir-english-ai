import { describe, expect, it } from "vitest";

import {
  buildQuickWin,
  buildNextStep,
  practisedSkills,
  lessonSkillToProfileSkill,
  NEXT_STEP_EVIDENCE_TEXT,
  NEXT_STEP_PRIORITY_TEXT,
  NEXT_STEP_PROGRESS_TEXT,
  NEXT_STEP_REASON_TEXT,
  NEXT_STEP_SITUATION_TEXT,
  NEXT_STEP_WHY_NOW_TEXT,
  type NextStepInput,
  type NextStepReason,
} from "./nextStep";

const base: NextStepInput = {
  skills: [],
  recurringErrors: [],
  recentlyPractised: [],
  lessonBySkill: {},
};

const skill = (
  name: string,
  score: number | null,
  confidence: number | null = 0.8,
): NextStepInput["skills"][number] => ({
  skill: name,
  score,
  confidence,
  cefrLevel: "B1",
});

describe("next step priority", () => {
  it("prioritises a skill with recent mistakes", () => {
    const step = buildNextStep({
      ...base,
      skills: [skill("grammar", 80), skill("listening", 40)],
      recurringErrors: ["grammar: misses third person -s"],
      recentlyPractised: ["grammar", "listening"],
    });
    expect(step.prioritySkill).toBe("grammar");
    expect(step.reason).toBe("recent_errors");
    expect(step.insight).toEqual({
      cefrLevel: "B1",
      confidence: 0.8,
      score: 80,
      hasEvidence: true,
      matchesCurrentLevel: true,
      recentlyPractised: true,
      situation: "needs_practice",
      strongestSkill: null,
    });
  });

  it("falls back to low confidence, then to not practised, then to lowest score", () => {
    expect(
      buildNextStep({
        ...base,
        skills: [skill("writing", 70, 0.3), skill("reading", 60, 0.9)],
        recentlyPractised: ["writing", "reading"],
      }).reason,
    ).toBe("low_confidence");

    expect(
      buildNextStep({
        ...base,
        skills: [skill("listening", 70), skill("reading", 60)],
        recentlyPractised: ["reading"],
      }).prioritySkill,
    ).toBe("listening");

    const allPractised = buildNextStep({
      ...base,
      skills: [skill("reading", 70), skill("writing", 45)],
      recentlyPractised: ["reading", "writing"],
    });
    expect(allPractised.prioritySkill).toBe("writing");
    expect(allPractised.reason).toBe("lowest_score");
  });

  it("treats a never measured skill as a priority", () => {
    const step = buildNextStep({
      ...base,
      skills: [skill("speaking", null), skill("reading", 50)],
      recentlyPractised: ["reading"],
    });
    expect(step.prioritySkill).toBe("speaking");
    expect(step.reason).toBe("not_measured_yet");
  });

  it("never says a recently practised skill was not practised (2026-12-17)", () => {
    const step = buildNextStep({
      ...base,
      skills: [skill("listening", null, null), skill("grammar", 90)],
      recentlyPractised: ["listening", "grammar"],
    });
    expect(step.reason).not.toBe("not_measured_yet");
    expect(step.insight?.situation).not.toBe("no_evidence_at_level");
  });

  it("breaks ties deterministically", () => {
    const input: NextStepInput = {
      ...base,
      skills: [skill("writing", 50), skill("reading", 50)],
      recentlyPractised: ["writing", "reading"],
    };
    expect(buildNextStep(input).prioritySkill).toBe("reading");
    expect(buildNextStep(input)).toEqual(buildNextStep(input));
  });

  it("guides a new student to the first conversation with EVO", () => {
    const step = buildNextStep(base);
    expect(step.prioritySkill).toBeNull();
    expect(step.reason).toBe("no_data");
    expect(step.action).toBe("practise_speaking");
    expect(step.activity.to).toBe("/coach");
  });
});

describe("next step content", () => {
  it("uses an existing lesson for the priority skill", () => {
    const step = buildNextStep({
      ...base,
      skills: [skill("listening", 40)],
      lessonBySkill: {
        listening: { id: "11111111-1111-1111-1111-111111111111", title: "Airport talk" },
      },
    });
    expect(step.action).toBe("review_lesson");
    expect(step.activity).toEqual({
      type: "lesson",
      title: "Airport talk",
      to: "/learning/$lessonId",
      params: { lessonId: "11111111-1111-1111-1111-111111111111" },
    });
    expect(step.insight?.cefrLevel).toBe("B1");
    expect(step.insight?.confidence).toBe(0.8);
  });

  it("exposes missing evidence without inventing a value", () => {
    const step = buildNextStep({
      ...base,
      skills: [
        { skill: "writing", score: null, confidence: null, cefrLevel: "insufficient_evidence" },
      ],
    });
    expect(step.insight).toEqual({
      cefrLevel: null,
      confidence: null,
      score: null,
      hasEvidence: false,
      matchesCurrentLevel: true,
      recentlyPractised: false,
      situation: "no_evidence_at_level",
      strongestSkill: null,
    });
  });

  it("keeps a previous level's measurement: learning is continuous", () => {
    const step = buildNextStep({
      ...base,
      currentLevel: "b2",
      skills: [skill("grammar", 72)],
    });
    expect(step.insight?.cefrLevel).toBe("b2");
    expect(step.insight?.confidence).toBe(0.8);
    expect(step.insight?.hasEvidence).toBe(true);
    expect(step.insight?.matchesCurrentLevel).toBe(false);
    expect(step.insight?.situation).not.toBe("no_evidence_at_level");
  });

  it("keeps current confidence when the CEFR level has not changed", () => {
    const step = buildNextStep({
      ...base,
      currentLevel: "B1",
      skills: [skill("grammar", 72)],
    });
    expect(step.insight?.confidence).toBe(0.8);
    expect(step.insight?.hasEvidence).toBe(true);
    expect(step.insight?.matchesCurrentLevel).toBe(true);
  });

  it("never uses a lesson from another skill", () => {
    const step = buildNextStep({
      ...base,
      skills: [skill("writing", 40)],
      lessonBySkill: { listening: { id: "abc", title: "Airport talk" } },
    });
    expect(step.activity.title).toBe("Writing");
    expect(step.activity.to).toBe("/writing");
  });

  it("offers an existing practice surface when no lesson matches", () => {
    expect(buildNextStep({ ...base, skills: [skill("listening", 30)] }).activity.to).toBe(
      "/listening",
    );
    expect(buildNextStep({ ...base, skills: [skill("speaking", 30)] }).activity.to).toBe("/coach");
    expect(buildNextStep({ ...base, skills: [skill("pronunciation", 30)] }).activity.to).toBe(
      "/coach",
    );
    expect(buildNextStep({ ...base, skills: [skill("vocabulary", 30)] }).activity.to).toBe(
      "/vocabulary",
    );
    // grammar and reading have no dedicated surface: the teacher is the real fallback.
    expect(buildNextStep({ ...base, skills: [skill("grammar", 30)] }).activity.to).toBe("/teacher");
  });
});

describe("quick win", () => {
  it("uses vocabulary focus without keeping vocabulary fixed for every student", () => {
    const step = buildNextStep({ ...base, skills: [skill("vocabulary", 30)] });
    expect(step.quickWin).toMatchObject({
      skill: "vocabulary",
      title: "Strengthen your vocabulary",
      cta: "Practice vocabulary",
      activity: { to: "/learning/review" },
    });
    // The main action stays on the daily words; the quick win is a different activity.
    expect(step.activity.to).toBe("/vocabulary");
  });

  it("keeps the main action and quick practice as separate existing activities", () => {
    const step = buildNextStep({
      ...base,
      skills: [skill("vocabulary", 30)],
      lessonBySkill: { vocabulary: { id: "vocabulary-lesson", title: "Words in context" } },
    });
    expect(step.activity).toMatchObject({
      to: "/learning/$lessonId",
      params: { lessonId: "vocabulary-lesson" },
    });
    expect(step.quickWin?.activity).toEqual({
      type: "learning",
      title: "Smart review",
      to: "/learning/review",
    });
  });

  it("opens a different screen than Practice now for every skill", () => {
    for (const name of ["grammar", "speaking", "writing", "listening", "reading", "vocabulary"]) {
      const step = buildNextStep({ ...base, skills: [skill(name, 30)] });
      expect(step.quickWin?.activity.to, name).not.toBe(step.activity.to);
    }
    expect(buildNextStep({ ...base, skills: [skill("speaking", 30)] }).quickWin).toMatchObject({
      skill: "speaking",
      cta: "Say 5 words out loud",
      activity: { to: "/vocabulary" },
    });
    expect(buildNextStep({ ...base, skills: [skill("writing", 30)] }).quickWin).toMatchObject({
      skill: "writing",
      activity: { to: "/mistakes" },
    });
    expect(buildNextStep({ ...base, skills: [skill("grammar", 30)] }).quickWin).toMatchObject({
      skill: "grammar",
      activity: { to: "/mistakes" },
    });
    // Listening recommendations belong in Keep Improving, not the Quick Win slot.
    expect(buildNextStep({ ...base, skills: [skill("listening", 30)] }).quickWin).toBeNull();
  });

  it("keeps a selected grammar lesson for Practice now; Reading always opens the daily reading", () => {
    const grammar = buildNextStep({
      ...base,
      skills: [skill("grammar", 30)],
      lessonBySkill: { grammar: { id: "lesson-grammar", title: "Past habits" } },
    });
    const reading = buildNextStep({
      ...base,
      skills: [skill("reading", 30)],
      lessonBySkill: { reading: { id: "lesson-reading", title: "A work email" } },
    });
    expect(grammar.activity).toMatchObject({ params: { lessonId: "lesson-grammar" } });
    expect(grammar.quickWin?.activity).toMatchObject({ to: "/teacher" });
    expect(reading.activity).toMatchObject({ to: "/reading" });
    expect(reading.quickWin?.activity).toMatchObject({ to: "/learning" });
  });

  it("returns no quick win when there is no suitable micropractice", () => {
    expect(buildNextStep(base).quickWin).toBeNull();
    expect(
      buildQuickWin("unknown-skill", { type: "teacher", title: "AI Teacher", to: "/teacher" }),
    ).toBeNull();
  });
});

describe("the insight follows the whole journey", () => {
  const b1 = { skill: "vocabulary", score: 62, confidence: 0.8, cefrLevel: "B1" };
  const b2 = { skill: "grammar", score: 88, confidence: 0.77, cefrLevel: "B2" };

  it("uses only B1 evidence when B1 is selected", () => {
    // Learning is continuous: grammar keeps its B2 score for the ranking, so
    // the weaker vocabulary (B1 evidence) is the priority at B1.
    const step = buildNextStep({ ...base, currentLevel: "B1", skills: [b1, b2] });
    expect(step.prioritySkill).toBe("vocabulary");
    expect(step.insight?.cefrLevel).toBe("B1");
    expect(step.insight?.score).toBe(62);

    // A skill measured at another level is still practised, never "new".
    const onlyB2 = buildNextStep({ ...base, currentLevel: "B1", skills: [b2] });
    expect(onlyB2.prioritySkill).toBe("grammar");
    expect(onlyB2.insight?.score).toBe(88);
    expect(onlyB2.insight?.situation).not.toBe("no_evidence_at_level");

    const onlyB1 = buildNextStep({ ...base, currentLevel: "B1", skills: [b1] });
    expect(onlyB1.prioritySkill).toBe("vocabulary");
    expect(onlyB1.insight?.hasEvidence).toBe(true);
    expect(onlyB1.insight?.score).toBe(62);
  });

  it("carries B1 evidence into the B2 insight, naming B2 as the level", () => {
    const step = buildNextStep({ ...base, currentLevel: "B2", skills: [b1] });
    expect(step.insight?.hasEvidence).toBe(true);
    expect(step.insight?.cefrLevel).toBe("B2");
    expect(step.insight?.score).toBe(62);
  });

  it("returns to the B1 context after B1 -> B2 -> B1 without changing the input", () => {
    const input = { ...base, skills: [b1, b2] };
    const first = buildNextStep({ ...input, currentLevel: "B1" });
    buildNextStep({ ...input, currentLevel: "B2" });
    const back = buildNextStep({ ...input, currentLevel: "B1" });
    expect(back).toEqual(first);
    expect(input.skills).toEqual([b1, b2]);
  });

  it("names the stronger skill at the same level", () => {
    const step = buildNextStep({
      ...base,
      currentLevel: "B2",
      skills: [
        { skill: "vocabulary", score: 55, confidence: 0.7, cefrLevel: "B2" },
        { skill: "grammar", score: 88, confidence: 0.8, cefrLevel: "B2" },
      ],
      recentlyPractised: ["vocabulary", "grammar"],
    });
    expect(step.prioritySkill).toBe("vocabulary");
    expect(step.insight?.situation).toBe("strong_elsewhere");
    expect(step.insight?.strongestSkill).toBe("grammar");
  });

  it("reacts to new evidence at the selected level", () => {
    const before = buildNextStep({
      ...base,
      currentLevel: "B2",
      skills: [{ skill: "writing", score: null, confidence: null, cefrLevel: "B2" }],
    });
    const after = buildNextStep({
      ...base,
      currentLevel: "B2",
      skills: [{ skill: "writing", score: 79, confidence: 0.6, cefrLevel: "B2" }],
      recentlyPractised: ["writing"],
    });
    expect(before.insight?.situation).toBe("no_evidence_at_level");
    expect(after.insight?.situation).toBe("needs_practice");
    expect(after.insight?.score).toBe(79);
  });

  it("keeps confidence internal and never exposes a display percentage", () => {
    const step = buildNextStep({ ...base, currentLevel: "B2", skills: [b2] });
    expect(step.insight?.confidence).toBe(0.77);
    expect(Object.keys(step.insight ?? {})).not.toContain("confidencePercent");
    for (const text of Object.values(NEXT_STEP_SITUATION_TEXT)) {
      expect(text).not.toMatch(/confidence|%/i);
    }
  });
});

describe("next step copy", () => {
  it("has factual, non-negative copy for every reason", () => {
    for (const text of Object.values(NEXT_STEP_REASON_TEXT)) {
      expect(text.length).toBeGreaterThan(10);
      expect(text).not.toMatch(/bad|weak|poor|terrible/i);
    }
  });
});

describe("why now justification", () => {
  const fill = (reason: NextStepReason) =>
    NEXT_STEP_WHY_NOW_TEXT[reason].replaceAll("{skill}", "Vocabulary").replaceAll("{level}", "B2");

  it("has one justification per reason, matching the priority hierarchy", () => {
    expect(Object.keys(NEXT_STEP_WHY_NOW_TEXT).sort()).toEqual(
      [
        "recent_errors",
        "not_measured_yet",
        "low_confidence",
        "not_practised_recently",
        "lowest_score",
        "no_data",
      ].sort(),
    );
  });

  it("explains the real reason that won the selection", () => {
    expect(fill("recent_errors")).toBe(
      "Your recent practice shows opportunities to improve in this area.",
    );
    expect(fill("not_measured_yet")).toBe(
      "More Vocabulary evidence will help EVO understand your current level.",
    );
    expect(fill("low_confidence")).toBe(
      "More evidence is needed to better understand your Vocabulary progress.",
    );
    expect(fill("not_practised_recently")).toBe("You haven't practised Vocabulary recently.");
    expect(fill("lowest_score")).toBe("This skill needs practice.");
    expect(fill("no_data")).toBe("Start and we will personalise your next step.");
  });

  it("never exposes score or confidence to justify the decision", () => {
    for (const text of Object.values(NEXT_STEP_WHY_NOW_TEXT)) {
      expect(text).not.toMatch(/score|confidence|%/i);
    }
  });

  it("changes the justification when the winning reason changes", () => {
    const errorsFirst = buildNextStep({
      ...base,
      skills: [skill("vocabulary", 40), skill("writing", 30)],
      recurringErrors: ["vocabulary: confuses false friends"],
      recentlyPractised: ["vocabulary", "writing"],
    });
    const noErrors = buildNextStep({
      ...base,
      skills: [skill("vocabulary", 40), skill("writing", 30)],
      recentlyPractised: ["vocabulary", "writing"],
    });
    expect(errorsFirst.reason).toBe("recent_errors");
    expect(noErrors.reason).toBe("lowest_score");
    expect(NEXT_STEP_WHY_NOW_TEXT[errorsFirst.reason]).not.toBe(
      NEXT_STEP_WHY_NOW_TEXT[noErrors.reason],
    );
  });

  it("never invents a comparison with other skills", () => {
    for (const text of Object.values(NEXT_STEP_WHY_NOW_TEXT)) {
      expect(text).not.toMatch(/doing well|better than|stronger/i);
    }
  });
});

describe("why this matters now", () => {
  it("states the priority with the skill and level already resolved", () => {
    expect(
      NEXT_STEP_PRIORITY_TEXT.replaceAll("{skill}", "Vocabulary").replaceAll("{level}", "B2"),
    ).toBe("Vocabulary needs practice.");
  });

  it("has one evidence line per reason with no placeholders, score or confidence", () => {
    expect(Object.keys(NEXT_STEP_EVIDENCE_TEXT).sort()).toEqual(
      [
        "recent_errors",
        "not_measured_yet",
        "low_confidence",
        "not_practised_recently",
        "lowest_score",
        "no_data",
      ].sort(),
    );
    expect(NEXT_STEP_EVIDENCE_TEXT.not_measured_yet).not.toMatch(
      /never|hasn't been|not been measured/i,
    );
    for (const text of Object.values(NEXT_STEP_EVIDENCE_TEXT)) {
      expect(text.replace(/\{(skill|level)\}/g, "")).not.toMatch(/\{|score|confidence|%/i);
    }
  });

  it("changes the evidence line when the winning reason changes", () => {
    expect(NEXT_STEP_EVIDENCE_TEXT.recent_errors).not.toBe(NEXT_STEP_EVIDENCE_TEXT.lowest_score);
    expect(NEXT_STEP_EVIDENCE_TEXT.recent_errors).not.toBe(NEXT_STEP_EVIDENCE_TEXT.low_confidence);
  });

  it("explains instead of repeating the action — the buttons execute", () => {
    for (const text of [...Object.values(NEXT_STEP_EVIDENCE_TEXT), NEXT_STEP_PRIORITY_TEXT]) {
      expect(text).not.toMatch(/practise |practice now|review lesson/i);
    }
  });

  it("keeps the evolution context factual and never invented", () => {
    expect(NEXT_STEP_PROGRESS_TEXT.withStrongSkill).toBe(
      "Your {strongest} has strong evidence at {level}.",
    );
    expect(NEXT_STEP_PROGRESS_TEXT.neutral).toBe(
      "Your learning evidence shows where to focus next.",
    );
  });
});

describe("lesson catalogue skill labels", () => {
  it("treats a 'talking' lesson as the speaking skill", () => {
    expect(lessonSkillToProfileSkill("talking")).toBe("speaking");
    expect(lessonSkillToProfileSkill("grammar")).toBe("grammar");
    expect(lessonSkillToProfileSkill("pronunciation")).toBe("pronunciation");
  });

  it("opens AI Speaking for the speaking skill even when a spoken lesson exists", () => {
    const step = buildNextStep({
      skills: [{ skill: "speaking", score: 40, confidence: 0.9, cefrLevel: "B2" }],
      recurringErrors: [],
      recentlyPractised: ["speaking"],
      lessonBySkill: {
        [lessonSkillToProfileSkill("talking")]: { id: "lesson-5", title: "Presenting Your Ideas" },
      },
    });
    expect(step.action).toBe("practise_speaking");
    expect(step.activity.to).toBe("/coach");
    expect(step.activity.params).toBeUndefined();
  });
});

describe("practisedSkills (activities → skills)", () => {
  const since = "2026-10-10T03:00:00.000Z";

  it("turns conversations and video calls into speaking, never the raw type", () => {
    const skills = practisedSkills(["conversation", "video_call", "teacher"], [], since);
    expect(skills).toEqual(["grammar", "speaking", "writing"]);
    expect(skills).not.toContain("conversation");
  });

  it("adds skills from evidence inside the window only", () => {
    const skills = practisedSkills(
      [],
      [
        { skill: "pronunciation", createdAt: "2026-10-16T12:00:00.000Z" },
        { skill: "reading", createdAt: "2026-10-01T12:00:00.000Z" },
      ],
      since,
    );
    expect(skills).toEqual(["pronunciation"]);
  });

  it("a speaking session yesterday stops the 'not practised recently' reason", () => {
    const step = buildNextStep({
      ...base,
      skills: [skill("speaking", 43), skill("grammar", 54)],
      recentlyPractised: practisedSkills(["conversation", "teacher"], [], since),
    });
    expect(step.prioritySkill).toBe("speaking");
    expect(step.insight?.recentlyPractised).toBe(true);
    expect(step.reason).toBe("lowest_score");
  });
});

describe("reading priority", () => {
  it("opens the daily reading when there is no reading lesson to open", () => {
    const step = buildNextStep({ ...base, skills: [skill("reading", 30)] });
    expect(step.prioritySkill).toBe("reading");
    expect(step.activity.to).toBe("/reading");
    expect(step.activity.to).not.toBe("/teacher");
  });
});

describe("daily activity already done today", () => {
  it("lets the next skill lead while today's reading is done", () => {
    const skills = [skill("reading", 55), skill("speaking", 43)];
    expect(buildNextStep({ ...base, skills }).prioritySkill).toBe("speaking");
    const lowEvidence = [{ ...skill("reading", 55), confidence: 0.2 }, skill("speaking", 43)];
    expect(buildNextStep({ ...base, skills: lowEvidence }).prioritySkill).toBe("reading");
    expect(
      buildNextStep({ ...base, skills: lowEvidence, doneForToday: ["reading"] }).prioritySkill,
    ).toBe("speaking");
  });
});

describe("the lesson suggested for a skill", () => {
  const row = (id: string, skill: string, sort_order: number, created_by: string | null) => ({
    id,
    title: `Lesson ${id}`,
    skill,
    sort_order,
    created_by,
  });

  it("never names another student's lesson", async () => {
    const { pickLessonBySkill } = await import("./nextStep");
    const picked = pickLessonBySkill(
      [row("other", "writing", 3, "someone-else"), row("mine", "writing", 9, "me")],
      new Set(),
      "me",
    );
    expect(picked["writing"]?.id).toBe("mine");
  });

  it("names the same lesson whatever order the rows arrive in", async () => {
    const { pickLessonBySkill } = await import("./nextStep");
    const rows = [row("b", "listening", 6, null), row("a", "listening", 6, "me")];
    expect(pickLessonBySkill(rows, new Set(), "me")["listening"]?.id).toBe("a");
    expect(pickLessonBySkill(rows.slice().reverse(), new Set(), "me")["listening"]?.id).toBe("a");
  });

  it("skips a completed lesson and has nothing when none is left", async () => {
    const { pickLessonBySkill } = await import("./nextStep");
    const rows = [row("a", "writing", 3, null), row("b", "writing", 9, null)];
    expect(pickLessonBySkill(rows, new Set(["a"]), "me")["writing"]?.id).toBe("b");
    expect(pickLessonBySkill(rows, new Set(["a", "b"]), "me")["writing"]).toBeUndefined();
  });
});
