import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import {
  answerParagraph,
  READING_CATEGORIES,
  READING_SPECS,
  READING_STYLES,
  dailyReadingMessages,
  readingChoiceKey,
  readingReference,
  fallbackReading,
  gradeReading,
  readingOptionLabel,
  readingOptionOrders,
  lookupTerm,
  parseDailyReading,
  readingLevel,
  readingParagraphs,
  readingSpeechChunks,
  readingSpeechParts,
  readingWeekDays,
  readingPlanDays,
  readingThemeForDay,
  readingKindLabel,
  readingEstimate,
  sentenceWith,
  todaysPickForDay,
  readingTokens,
  wordCount,
} from "./dailyReading";

const words = (n: number) => Array.from({ length: n }, (_, i) => `word${i}`).join(" ");

const question = (answer = 1) => ({
  question: "What does she do?",
  options: ["She runs", "She reads", "She sleeps", "She cooks"],
  answer,
  explanation_pt: "Ela lê.",
});

const reply = (textWords: number, questions: number) =>
  JSON.stringify({
    title: "A Day",
    text: words(textWords),
    text_pt: "Um dia.",
    glossary: [{ word: "word1", pt: "palavra" }],
    questions: Array.from({ length: questions }, () => question()),
  });

describe("daily reading rules", () => {
  it("balances correct answers across displayed positions while preserving original indices", () => {
    const questions = Array.from({ length: 8 }, (_, index) => ({
      question: `Question ${index}`,
      options: ["A", "B", "C", "D"],
      answer: index % 4,
    }));
    const orders = readingOptionOrders(questions, () => 0.25);
    expect(orders).toHaveLength(8);
    expect(
      orders.every(
        (order, index) =>
          order[orders[index]!.indexOf(questions[index]!.answer)] === questions[index]!.answer,
      ),
    ).toBe(true);
    const correctPositions = orders.map((order, index) => order.indexOf(questions[index]!.answer));
    expect(
      [0, 1, 2, 3].map((position) => correctPositions.filter((value) => value === position).length),
    ).toEqual([2, 2, 2, 2]);
    expect(orders.every((order) => new Set(order).size === 4)).toBe(true);
  });

  it("grows in length and questions with the level", () => {
    expect(READING_SPECS.a1.maxWords).toBeLessThan(READING_SPECS.b1.minWords);
    expect(READING_SPECS.b1.maxWords).toBeLessThan(READING_SPECS.c1.minWords);
    expect(READING_SPECS.a1.questions).toBeLessThan(READING_SPECS.c1.questions);
  });

  it("reads any profile level, B1 when unknown", () => {
    expect(readingLevel("C1")).toBe("c1");
    expect(readingLevel("a2")).toBe("a2");
    expect(readingLevel(null)).toBe("b1");
    expect(readingLevel("intermediate")).toBe("b1");
  });

  it("rotates Today's pick through eight subjects, motivation once", () => {
    const days = Array.from({ length: 8 }, (_, index) =>
      new Date(Date.UTC(2026, 9, 30 + index)).toISOString().slice(0, 10),
    );
    const picks = days.map((day) => todaysPickForDay(day));
    expect(picks[0]).toBeNull();
    expect(readingThemeForDay("2026-10-30")).toBe("motivational");
    expect(picks.filter((pick) => pick === null)).toHaveLength(1);
    expect(new Set(picks.map((pick) => (pick ? `${pick.category}:${pick.style}` : "m"))).size).toBe(
      8,
    );
    expect(readingThemeForDay("2026-10-31")).toBe("story");
    expect(todaysPickForDay("2026-11-07")).toBeNull();
  });

  it("finds the sentence a marked word came from", () => {
    const text = "Ana gets up at seven. She drinks coffee!\n\nHer dog loves the park.";
    expect(sentenceWith(text, "coffee")).toBe("She drinks coffee!");
    expect(sentenceWith(text, "Dog")).toBe("Her dog loves the park.");
    expect(sentenceWith(text, "do")).toBe("");
    expect(sentenceWith(text, "gets up")).toBe("Ana gets up at seven.");
  });

  it("keeps a question's quote only when it is really in the text", () => {
    const raw = JSON.parse(reply(75, 3)) as { questions: Record<string, unknown>[] };
    raw.questions[0]!["evidence"] = "word3 word4 word5";
    raw.questions[1]!["evidence"] = "a sentence that is not there";
    const reading = parseDailyReading(JSON.stringify(raw), "a1");
    expect(reading?.questions[0]?.evidence).toBe("word3 word4 word5");
    expect(reading?.questions[1]?.evidence).toBeUndefined();
    expect(reading?.questions[2]?.evidence).toBeUndefined();
  });

  it("finds the paragraph that answers a question", () => {
    const text =
      "Ana wakes up early and drinks coffee in the kitchen.\n\nAt work, Ana answers emails and talks to customers about their orders.\n\nIn the evening she walks her dog in the park.";
    const base = {
      question: "Where does Ana walk her dog?",
      options: ["At the office", "In the park", "In the kitchen", "At the station"],
      answer: 1,
    };
    expect(answerParagraph(text, base)).toBe(2);
    expect(
      answerParagraph(text, { ...base, evidence: "Ana answers emails and talks to customers" }),
    ).toBe(1);
    expect(
      answerParagraph(text, {
        question: "Why is it nice?",
        options: ["Yes", "No", "Maybe", "Never"],
        answer: 0,
      }),
    ).toBeNull();
  });

  it("tags each spoken chunk with its paragraph", () => {
    const parts = readingSpeechParts("First one. Second one.\n\nThird paragraph here.");
    expect(parts).toEqual([
      { text: "First one. Second one.", paragraph: 0 },
      { text: "Third paragraph here.", paragraph: 1 },
    ]);
    expect(readingSpeechChunks("First one.\n\nSecond.")).toEqual(["First one.", "Second."]);
  });

  it("lists the last seven study days, oldest first", () => {
    expect(readingWeekDays("2026-11-02")).toEqual([
      "2026-10-27",
      "2026-10-28",
      "2026-10-29",
      "2026-10-30",
      "2026-10-31",
      "2026-11-01",
      "2026-11-02",
    ]);
  });

  it("estimates the size of the reading by level", () => {
    const text = Array.from({ length: 200 }, () => "word").join(" ");
    expect(readingEstimate(text, "b1", 5)).toEqual({ words: 200, minutes: 5 });
    expect(readingEstimate(text, "a1", 3).minutes).toBe(4);
    expect(readingEstimate("Hi.", "c2", 0).minutes).toBe(1);
  });

  it("labels Today's pick by its subject", () => {
    expect(readingKindLabel({ theme: "motivational", day: "2026-10-30" })).toBe("Motivation");
    expect(readingKindLabel({ theme: "story", day: "2026-10-31" })).toBe("Daily life · Story");
    expect(
      readingKindLabel({
        theme: "story",
        day: "2026-10-31",
        choice: { category: "travel", style: "article" },
      }),
    ).toBe("Travel · Article");
  });

  it("accepts a reply that fits the level", () => {
    const reading = parseDailyReading(reply(75, 3), "a1");
    expect(reading?.questions).toHaveLength(3);
    expect(reading?.textPt).toBe("Um dia.");
  });

  it("rejects a text far too long for A1 or with too few questions", () => {
    expect(parseDailyReading(reply(300, 3), "a1")).toBeNull();
    expect(parseDailyReading(reply(330, 2), "c1")).toBeNull();
    expect(parseDailyReading("not json", "a1")).toBeNull();
  });

  it("grades the answers, unanswered counting as wrong", () => {
    expect(gradeReading([question(1), question(2), question(0)], [1, 2, null])).toEqual({
      right: 2,
      total: 3,
      score: 67,
    });
  });

  it("splits paragraphs and voice chunks within the speech limit", () => {
    expect(readingParagraphs("One.\n\nTwo.")).toEqual(["One.", "Two."]);
    const long = Array.from({ length: 40 }, (_, i) => `This is sentence number ${i}.`).join(" ");
    const chunks = readingSpeechChunks(long);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((chunk) => chunk.length <= 400)).toBe(true);
    expect(chunks.join(" ")).toBe(long);
  });

  it("uses a topic-specific fallback when a selected category cannot be generated", () => {
    const choices = [
      { category: "daily_life", style: "story" },
      { category: "work", style: "article" },
      { category: "travel", style: "dialogue" },
      { category: "technology", style: "article" },
      { category: "wellbeing", style: "story" },
      { category: "culture", style: "dialogue" },
    ] as const;
    const readings = choices.map((choice) => fallbackReading("b1", choice));
    expect(new Set(readings.map((reading) => reading.title)).size).toBe(choices.length);
    expect(new Set(readings.map((reading) => reading.text)).size).toBe(choices.length);
    expect(readings.every((reading) => reading.questions.length === 4)).toBe(true);
    expect(readings[0]!.title).not.toBe("The Quiet Power of Small Habits");
  });

  it("uses the rotating daily pick when the default reading falls back", () => {
    const dailyPick = todaysPickForDay("2026-11-02");
    expect(dailyPick).toEqual({ category: "technology", style: "article" });
    expect(fallbackReading("b1", dailyPick).title).toBe("Choosing Technology with Care");
  });

  it("formats the selected-topic fallback as a dialogue when Dialogue is selected", () => {
    const reading = fallbackReading("b1", { category: "travel", style: "dialogue" });
    expect(reading.text).toContain("\n");
    expect(reading.text).toContain("Alex: What happened?");
    expect(reading.text).toContain("Sam:");
    expect(reading.textPt).toContain("Alex: O que aconteceu?");
    expect(reading.title).toBe("Finding the Local Way");
  });

  it("preserves the article format in a selected-topic fallback", () => {
    const reading = fallbackReading("b1", { category: "technology", style: "article" });
    expect(reading.text).toContain("This article explores");
    expect(reading.textPt).toContain("Este artigo explora");
  });

  it("keeps the chosen category and style visible when a fallback is shown", () => {
    expect(
      readingKindLabel({
        theme: "motivational",
        day: "2026-12-04",
        choice: { category: "technology", style: "dialogue" },
        fallback: true,
      }),
    ).toBe("Technology · Dialogue");
  });

  it("has a fallback for every level with the level's question count", () => {
    for (const level of ["a1", "a2", "b1", "b2", "c1", "c2"] as const) {
      const reading = fallbackReading(level);
      expect(reading.questions).toHaveLength(READING_SPECS[level].questions);
      expect(wordCount(reading.text)).toBeGreaterThanOrEqual(READING_SPECS[level].minWords);
      expect(wordCount(reading.text)).toBeLessThanOrEqual(READING_SPECS[level].maxWords * 1.25);
    }
  });

  it("keeps every provisional fallback at the student's level", () => {
    for (const level of ["a1", "a2", "b1", "b2", "c1", "c2"] as const) {
      for (const category of READING_CATEGORIES) {
        for (const style of READING_STYLES) {
          const reading = fallbackReading(level, { category, style });
          expect(reading.questions).toHaveLength(READING_SPECS[level].questions);
          expect(wordCount(reading.text)).toBeGreaterThanOrEqual(READING_SPECS[level].minWords);
          expect(wordCount(reading.text)).toBeLessThanOrEqual(READING_SPECS[level].maxWords * 1.25);
          expect(reading.textPt.length).toBeGreaterThan(reading.text.length / 2);
        }
      }
    }
  });

  it("shows the level-correct fixed text without a provisional banner", () => {
    // Regression, 2026-12-14: on the first opening the "EVO is still
    // writing" banner appeared over a complete C2 text, and loading again
    // kept the same text with the banner gone.
    const page = readFileSync("src/routes/_authenticated/reading.tsx", "utf8");
    expect(page).not.toContain("reading-preparing");
    expect(page).not.toContain("still writing today's text");
    // preparing still makes the query stale, so the next visit asks again.
    expect(page).toContain("query.state.data?.preparing ? 0");
  });

  it("capitalises every answer option, never a lower-case fragment beside the rest", () => {
    // Regression, 2026-12-14: the C2 culture fallback asked its first
    // question with "how films can connect people…" in lower case while the
    // other options were capitalised.
    expect(readingOptionLabel("how films can connect people")).toBe("How films can connect people");
    expect(readingOptionLabel('"quoted answer"')).toBe('"Quoted answer"');
    expect(readingOptionLabel("Already capitalised")).toBe("Already capitalised");
    for (const level of ["a1", "a2", "b1", "b2", "c1", "c2"] as const) {
      const readings = [
        fallbackReading(level),
        ...READING_CATEGORIES.flatMap((category) =>
          READING_STYLES.map((style) => fallbackReading(level, { category, style })),
        ),
      ];
      for (const reading of readings) {
        for (const item of reading.questions) {
          for (const option of item.options) {
            expect(option).toBe(readingOptionLabel(option));
            expect(option).not.toMatch(/^[a-z]/);
          }
        }
      }
    }
    const culture = fallbackReading("c2", { category: "culture", style: "story" });
    expect(culture.questions[0]!.options[0]).toBe(
      "How films can connect people from different generations",
    );
  });

  it("capitalises options the AI wrote in lower case", () => {
    const raw = JSON.parse(reply(75, 3)) as {
      questions: { options: string[] }[];
    };
    raw.questions[0]!.options = ["she runs", "she reads", "she sleeps", "she cooks"];
    const reading = parseDailyReading(JSON.stringify(raw), "a1");
    expect(reading?.questions[0]?.options).toEqual([
      "She runs",
      "She reads",
      "She sleeps",
      "She cooks",
    ]);
  });

  it("never shows a short lower-level provisional text to a C2 student", () => {
    // Regression, 2026-12-14: the C2 fixed text shown while today's text was
    // being written had 92 words, far below the C2 range of 350-450.
    for (const category of READING_CATEGORIES) {
      for (const style of READING_STYLES) {
        const reading = fallbackReading("c2", { category, style });
        expect(wordCount(reading.text)).toBeGreaterThanOrEqual(READING_SPECS.c2.minWords);
        expect(wordCount(reading.text)).toBeLessThanOrEqual(READING_SPECS.c2.maxWords);
        expect(reading.questions).toHaveLength(5);
        expect(reading.glossary.length).toBeGreaterThan(0);
      }
    }
    expect(wordCount(fallbackReading("c2").text)).toBeGreaterThanOrEqual(READING_SPECS.c2.minWords);
    expect(wordCount(fallbackReading("c2").text)).toBeLessThanOrEqual(READING_SPECS.c2.maxWords);
  });

  it("makes every word tappable and keeps the text between them", () => {
    const tokens = readingTokens("Maria's well-known café, don't stop!");
    expect(tokens.filter((token) => token.word).map((token) => token.text)).toEqual([
      "Maria's",
      "well-known",
      "café",
      "don't",
      "stop",
    ]);
    expect(tokens.map((token) => token.text).join("")).toBe("Maria's well-known café, don't stop!");
  });

  it("looks words up without capitals or a possessive", () => {
    expect(lookupTerm("Maria’s")).toBe("maria");
    expect(lookupTerm("Habits")).toBe("habits");
    expect(lookupTerm("don't")).toBe("don't");
  });
});

describe("readingPlanDays", () => {
  it("uses the selected weekdays in the current Monday-to-Sunday week", () => {
    expect(readingPlanDays("2026-11-11", ["Monday", "Thursday", "Saturday"])).toEqual([
      "2026-11-09",
      "2026-11-12",
      "2026-11-14",
    ]);
  });

  it("keeps the legacy three-day rhythm when no selection exists", () => {
    expect(readingPlanDays("2026-11-11", null)).toEqual(["2026-11-09", "2026-11-11", "2026-11-13"]);
  });
});

describe("reading choice", () => {
  it("keys the choice, with Today's pick as the default", () => {
    expect(readingChoiceKey(null)).toBe("today");
    expect(readingChoiceKey({ category: "travel", style: "dialogue" })).toBe("travel:dialogue");
  });

  it("briefs the AI on the chosen subject and style instead of the theme", () => {
    const [system, user] = dailyReadingMessages("b1", "motivational", "2026-10-22", {
      category: "work",
      style: "article",
    });
    expect(system!.content).toContain("Subject: work and career");
    expect(system!.content).toContain("magazine-style article");
    expect(system!.content).not.toContain("Theme:");
    expect(user!.content).toContain("article about work");
  });

  it("keeps the daily theme without a choice", () => {
    const [system] = dailyReadingMessages("b1", "motivational", "2026-10-22");
    expect(system!.content).toContain("Theme:");
    expect(system!.content).not.toContain("Subject:");
  });

  it("names the category and style in the source line", () => {
    const reference = readingReference(
      {
        level: "b1",
        theme: "story",
        day: "2026-10-22",
        choice: { category: "travel", style: "story" },
      },
      (label) => label,
    );
    expect(reference).toContain("Travel · Story");
  });
});

describe("monthly Reading rotation", () => {
  it("normalizes case, punctuation and whitespace before comparing", async () => {
    const { normalizeReadingText } = await import("./readingRotation");
    expect(normalizeReadingText("  The QUICK, brown fox! ")).toBe("the quick brown fox");
  });

  it("detects exact and same-title duplicates within the month", async () => {
    const { isMonthlyReadingDuplicate } = await import("./readingRotation");
    const original =
      "A young traveler arrived at the quiet station and waited for the evening train. She watched the people crossing the platform while the rain fell softly outside.";
    const history = [{ title: "The Evening Train", normalized_text: original.toLowerCase() }];
    expect(isMonthlyReadingDuplicate("Another title", original, history)).toBe(true);
    expect(
      isMonthlyReadingDuplicate(
        "The Evening Train",
        "A completely different passage about cooking dinner at home.",
        history,
      ),
    ).toBe(true);
  });

  it("keeps duplicate detection scoped to the supplied CEFR history", async () => {
    const { isMonthlyReadingDuplicate } = await import("./readingRotation");
    const excerpt =
      "A young traveler arrived at the quiet station and waited for the evening train.";
    const a1History = [{ title: "The Evening Train", normalized_text: excerpt.toLowerCase() }];
    const a2History: { title: string; normalized_text: string }[] = [];

    expect(isMonthlyReadingDuplicate("Another title", excerpt, a1History)).toBe(true);
    expect(isMonthlyReadingDuplicate("Another title", excerpt, a2History)).toBe(false);
  });

  it("uses the first day of the calendar month as the rotation bucket", async () => {
    const { readingMonthStart } = await import("./readingRotation");
    expect(readingMonthStart("2026-11-29")).toBe("2026-11-01");
    expect(readingMonthStart("2026-12-01")).toBe("2026-12-01");
  });
});

describe("public-domain Reading catalogue", () => {
  it("uses literary sources on a predictable hybrid cadence", async () => {
    const { publicDomainBookForDay, PUBLIC_DOMAIN_BOOKS } = await import("./readingLibrary");
    expect(PUBLIC_DOMAIN_BOOKS).toHaveLength(4);
    expect(publicDomainBookForDay("2026-11-04")).not.toBeNull();
    expect(publicDomainBookForDay("2026-11-05")).toBeNull();
  });
});
