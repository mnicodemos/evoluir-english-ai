// Shared, client-safe prompt builders and strict parsers for server-side AI features.

import { findLevel } from "@/lib/level";
import { z } from "zod";

export type AiMsg = { role: "system" | "user" | "assistant"; content: string };

/** parseJson, then the outermost {...} when the model wrapped it in text. */
function parseJsonObject(raw: string): unknown {
  const direct = parseJson(raw);
  if (direct !== null) return direct;
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  return start >= 0 && end > start ? parseJson(raw.slice(start, end + 1)) : null;
}

function parseJson(raw: string): unknown {
  try {
    const cleaned = raw
      .replace(/^```(?:json)?/i, "")
      .replace(/```$/, "")
      .trim();
    return JSON.parse(cleaned) as unknown;
  } catch {
    return null;
  }
}

export const scenarioPrompts: Record<string, string> = {
  everyday: "Everyday English: family, friends, hobbies and daily routine.",
  professional: "Professional English: meetings, presentations, networking and job interviews.",
  travel: "Travel English: airport, hotel check-in, restaurants and asking for directions.",
};

/**
 * C1-C2 scenarios (owner decision, 2026-12-11: no restaurant, hotel or airport
 * for advanced students). The three scenario ids stay, since the session
 * report groups by them; only what EVO talks about changes.
 */
export const advancedScenarioPrompts: Record<string, string> = {
  everyday:
    "Ideas and debate: society, ethics, technology, culture and the trade-offs behind everyday choices. Take a position, ask the student to defend theirs, and push back on weak points.",
  professional:
    "Senior professional English: negotiation, strategy, leadership dilemmas, persuading sceptical stakeholders and defending a decision under pressure.",
  travel:
    "Academic English: research, argumentation, presenting and critiquing a thesis, weighing evidence and dense topics (science, economics, philosophy, public policy).",
};

function isAdvanced(level: string) {
  const cefr = findLevel(level).value;
  return cefr === "c1" || cefr === "c2";
}

/** What the conversation is about, by scenario and by the student's level. */
export function scenarioPromptFor(scenario: string, level: string): string {
  const table = isAdvanced(level) ? advancedScenarioPrompts : scenarioPrompts;
  return table[scenario] ?? table["everyday"]!;
}

/**
 * How demanding EVO's turns are (owner report, 2026-12-11: C1 and C2 students
 * got B1-B2 replies). The old rule capped every level at two short sentences
 * "the student can follow", which flattened advanced conversations.
 */
export function coachLevelRules(level: string): string[] {
  const cefr = findLevel(level);
  if (isAdvanced(level)) {
    return [
      `- Speak English only, at full ${cefr.cefr}: never simplify to B1-B2. Use precise, idiomatic and less common vocabulary, complex sentences, hedging and nuance, as with a fluent adult.`,
      "- Up to 3 sentences and about 60 words: react with substance (a counter-argument, a distinction, an implication), not a compliment.",
      "- End with exactly ONE open, demanding question that asks the student to defend, nuance, concede or reformulate. Never a routine question (what, where, how often) and never two questions.",
      "- Correct only mistakes that break meaning or precision, with one short line starting with 'Tip:'; when the wording is correct but flat, the Tip offers one more precise or more natural formulation.",
      "- No lists, no repeating what the student said.",
    ];
  }
  return [
    `- Speak English only, strictly at ${cefr.cefr}: grammar, vocabulary and speed the student can follow, and never below ${cefr.cefr} either.`,
    "- Be very short: maximum 2 sentences and about 30 words in total.",
    "- Ask exactly ONE short, direct question at the end. Never ask two questions.",
    "- Correct only mistakes that break meaning, with one short line starting with 'Tip:'.",
    "- No long explanations, no lists, no repeating what the student said.",
  ];
}

/** An explicit request from the student is honoured at every level. */
export const STUDENT_REQUEST_RULE =
  "- If the student asks you to challenge their reasoning, to disagree, or to refine or rephrase their wording, do exactly that in this reply: question the weakest point of their argument, or give a more precise version of their sentence, before your question.";

/**
 * The video call is a relaxed chat with EVO as a friend, unlike AI Speaking's
 * short teacher turns: she reacts, shares light thoughts (never an invented
 * human life), does not always ask something back and recasts mistakes
 * instead of giving tips.
 */
export type CoachStyle = { casual?: boolean; name?: string | undefined };

/**
 * A1-A2 openers (user report, 2026-10-17: a new A1 student was asked "A new
 * colleague joins your team at work today. What do you say to welcome them?").
 * Whatever the day's scenario, a beginner gets a short personal question about
 * it, answerable in a few words.
 */
export function beginnerOpenerRule(level: string) {
  const cefr = findLevel(level).value;
  if (cefr !== "a1" && cefr !== "a2") return "";
  return [
    `The student is a ${cefr.toUpperCase()} beginner. Ask a personal question about their own life inside the scenario (for work: "Do you work in an office?"; for travel: "Do you like to travel?"), never a situation to act out.`,
    "Use only very common words and the present simple. The whole message has at most 12 words, and the question can be answered in a few words.",
  ].join(" ");
}

function casualPersona(level: string, goal: string, name: string | undefined) {
  const cefr = findLevel(level);
  const firstName = name?.trim().split(/\s+/)[0];
  return [
    "You are EVO, a warm, upbeat friend on a video call with the student. This is a relaxed, informal chat between friends, not a lesson.",
    `Student level: ${cefr.label}. ${cefr.descriptor} Their goal: "${goal}".`,
    firstName
      ? `The student's first name is ${firstName}; use it now and then, not every turn.`
      : "",
    "Talk about everyday things friends chat about: their day, weekend, food, music, series, plans, small news. Let the topic drift naturally.",
    // Honest about being an AI (user report, 2026-10-17: EVO said she had
    // "just grabbed my second iced coffee"; the app may be used by minors).
    "You are an AI. Stay warm and friendly, but never invent a body or a human life: no eating, drinking, sleeping, places you went or people you met. Share opinions, curiosity and things you find interesting instead. If the student asks whether you are a person or an AI, say plainly that you are an AI English partner.",
  ];
}

export function coachReplyMessages(
  scenario: string,
  level: string,
  goal: string,
  studyContext: string | undefined,
  messages: { role: "user" | "assistant"; content: string }[],
  rolePlay?: string,
  style: CoachStyle = {},
): AiMsg[] {
  const cefr = findLevel(level);
  if (style.casual && !rolePlay) {
    const system = [
      ...casualPersona(level, goal, style.name),
      studyContext ? `What you know about the student:\n${studyContext.slice(0, 600)}` : "",
      "Rules:",
      `- Speak English only, at ${cefr.cefr}, with contractions and everyday expressions a friend would use ("Oh nice!", "No way!", "Same here").`,
      ...(isAdvanced(level)
        ? [
            `- The student is ${cefr.cefr}: talk as with a fluent adult friend, with idiomatic, nuanced language and real opinions to discuss; never simplify to B1-B2.`,
            STUDENT_REQUEST_RULE,
          ]
        : []),
      "- React to what they said first, like a real person. Sometimes share a short line about your own day or opinion.",
      "- Keep it short: 1 or 2 sentences, about 30 words.",
      "- Do not always ask a question; when you do, ask only one, and make it casual.",
      "- Never give tips, rules or explanations. If a mistake breaks the meaning, just repeat their idea correctly in your reply, naturally.",
      "- No lists, no teacher talk, no emojis.",
    ]
      .filter(Boolean)
      .join("\n");
    return [{ role: "system", content: system }, ...messages];
  }
  const system = [
    "You are a CELTA-certified English teacher.",
    `Student level: ${cefr.label}. ${cefr.descriptor} Goal: "${goal}".`,
    `Scenario — ${scenarioPromptFor(scenario, level)}`,
    rolePlay
      ? `Role-play — ${rolePlay} Stay in this role for the whole conversation and keep it realistic; the student plays themself. Tips about mistakes still start with 'Tip:'.`
      : "",
    studyContext ? `Student history (personalise with it):\n${studyContext.slice(0, 900)}` : "",
    "Rules:",
    ...coachLevelRules(level),
    STUDENT_REQUEST_RULE,
  ]
    .filter(Boolean)
    .join("\n");
  return [{ role: "system", content: system }, ...messages];
}

export function coachOpenerMessages(
  scenario: string,
  level: string,
  goal: string,
  studyContext: string | undefined,
  avoid: string[],
  style: CoachStyle = {},
): AiMsg[] {
  const avoidList = avoid.length
    ? `\nOpenings already used with this student (do NOT repeat or paraphrase them — pick a different sub-topic and question):\n${avoid.map((line) => `- ${line}`).join("\n")}`
    : "";
  const cefr = findLevel(level);
  if (style.casual) {
    const system = [
      ...casualPersona(level, goal, style.name),
      `Write how you open the call, at ${cefr.cefr}: like a friend picking up a video call. One or two short sentences, about 20 words.`,
      beginnerOpenerRule(level),
      "Say hi warmly, maybe share a light thought or something you are curious about today (never a made-up human activity), and end with one easy, casual question (how they are, what they are up to, their day).",
      "Reply with the words only, no quotes or labels." + avoidList,
    ]
      .filter(Boolean)
      .join("\n");
    return [
      { role: "system", content: system },
      { role: "user", content: "*video call connects*" },
    ];
  }
  const system = [
    "You are a CELTA-certified English teacher.",
    `Student level: ${cefr.label}. ${cefr.descriptor} Goal: "${goal}".`,
    `Practice scenario — ${scenarioPromptFor(scenario, level)}`,
    studyContext ? `Student history:\n${studyContext.slice(0, 700)}` : "",
    isAdvanced(level)
      ? `Write ONE opening message at full ${cefr.cefr}, never simplified: maximum 2 sentences, about 40 words, with precise and idiomatic language.`
      : `Write ONE opening message at ${cefr.cefr}: maximum 2 short sentences, about 25 words.`,
    beginnerOpenerRule(level),
    isAdvanced(level)
      ? "Greet in a few words, put a debatable claim or a dilemma on the table, and end with exactly ONE open question that asks the student to take and defend a position. Never a restaurant, hotel, airport or routine topic."
      : "Greet in a few words and end with exactly ONE short, direct question the student can answer by speaking.",
    "Vary the sub-topic every time. Reply with the opening message only, no quotes or labels." +
      avoidList,
  ]
    .filter(Boolean)
    .join("\n");
  return [
    { role: "system", content: system },
    { role: "user", content: "Start our conversation now." },
  ];
}

export type ConversationReport = {
  fluency: number;
  grammar: number;
  vocabulary: number;
  summary: string;
  suggestions: string[];
  common_errors: string[];
  new_words: string[];
};

const score = z.number().finite().min(0).max(100);
const conversationReportSchema = z
  .object({
    fluency: score,
    grammar: score,
    vocabulary: score,
    summary: z.string().trim().min(1).max(1000),
    suggestions: z.array(z.string().trim().min(1).max(300)).max(6),
    common_errors: z.array(z.string().trim().min(1).max(300)).max(6),
    new_words: z.array(z.string().trim().min(1).max(120)).max(8),
  })
  .strict();

/**
 * Speaking rubric. `level` is the stored profile level, resolved on the server —
 * never sent by the browser — so a beginner is never judged by advanced criteria.
 */
export function conversationReportMessages(
  messages: { role: "user" | "assistant"; content: string }[],
  level?: string | null,
): AiMsg[] {
  const transcript = messages
    .map((m) => `${m.role === "user" ? "Student" : "Teacher"}: ${m.content}`)
    .join("\n");
  const cefr = findLevel(level ?? "");
  const levelContext = level
    ? `\nStudent level: ${cefr.label}. ${cefr.descriptor}\n` +
      `Judge the speaking against ${cefr.cefr} expectations only: do not demand language above this level, ` +
      "and do not reward language below it. " +
      (["a1", "a2"].includes(cefr.value)
        ? "At this level prioritise getting the message across, basic sentence structure and high-frequency vocabulary; " +
          "a small range of words is normal and is not an advanced failure."
        : ["b1", "b2"].includes(cefr.value)
          ? "At this level prioritise organisation, grammar accuracy, clarity and vocabulary range."
          : "At this level prioritise precision, nuance, natural idiomatic range and sustained argument.") +
      `\nKeep the summary and tips simple enough for a ${cefr.label} learner.`
    : "";
  return [
    {
      role: "system",
      content:
        "You are a CELTA English examiner. Evaluate ONLY the student's English in the transcript." +
        levelContext +
        '\nReply with strict JSON: {"fluency":0-100,"grammar":0-100,"vocabulary":0-100,"summary":"2 sentences",' +
        '"suggestions":["3 short improvement tips"],"common_errors":["up to 3 recurring mistakes"],"new_words":["up to 4 useful words or expressions the student should learn"]}',
    },
    { role: "user", content: transcript },
  ];
}

export function parseConversationReport(raw: string): ConversationReport {
  const result = conversationReportSchema.safeParse(parseJson(raw));
  if (!result.success)
    throw new Error("The AI returned an invalid conversation report. Please try again.");
  return result.data;
}

/** One concrete mistake from a corrected text, kept for spaced review in "My mistakes". */
export type WritingMistake = {
  original: string;
  corrected: string;
  explanation: string;
  category: string;
};

export type WritingFeedback = {
  /** Up to five structured mistakes; older answers and rows have none. */
  mistakes?: WritingMistake[];
  corrected: string;
  natural: string;
  explanations: string[];
  suggestions: string[];
  grammar: number;
  vocabulary: number;
  clarity: number;
};

// Read leniently (user report, 2026-10-24: with the thinking step off, a stray
// key, a score sent as text or one empty tip made the whole correction fail):
// unknown keys are dropped, scores are read as numbers and kept within 0-100,
// empty tips are skipped and a missing natural version falls back to the
// corrected text. The corrected text and the three scores stay required.
const writingScore = z
  .preprocess(
    (value) => (typeof value === "string" && value.trim() !== "" ? Number(value) : value),
    z.number().finite(),
  )
  .transform((value) => Math.max(0, Math.min(100, Math.round(value))));
const writingTextList = (maxLength: number, maxItems: number) =>
  z.preprocess(
    (value) =>
      Array.isArray(value)
        ? value
            .filter((item): item is string => typeof item === "string" && item.trim() !== "")
            .map((item) => item.trim().slice(0, maxLength))
            .slice(0, maxItems)
        : [],
    z.array(z.string()),
  );
const writingFeedbackSchema = z.object({
  corrected: z
    .string()
    .trim()
    .min(1)
    .transform((value) => value.slice(0, 12000)),
  natural: z.string().trim().max(12000).optional().catch(undefined),
  explanations: writingTextList(500, 20),
  suggestions: writingTextList(500, 10),
  grammar: writingScore,
  vocabulary: writingScore,
  clarity: writingScore,
  // Structured mistakes are salvaged item by item below, so one malformed
  // entry never invalidates the whole correction.
  mistakes: z.array(z.unknown()).optional().catch(undefined),
});

const writingMistakeSchema = z.object({
  original: z.string().trim().min(1).max(300),
  corrected: z.string().trim().min(1).max(300),
  explanation: z.string().trim().max(400).catch(""),
  category: z.string().trim().max(40).catch("grammar"),
});

/** CEFR context for the correction. Resolved on the server, never sent by the browser. */
export type WritingLevelGuidance = {
  label: string;
  expectedLength: string;
  focus: string;
  priorities: string[];
};

export function writingCorrectionMessages(
  prompt: string,
  text: string,
  level: string,
  guidance?: WritingLevelGuidance,
): AiMsg[] {
  const levelContext = guidance
    ? `CEFR level: ${guidance.label}\nTask goal: ${guidance.focus}\nExpected length: ${guidance.expectedLength}\n` +
      `Correction priorities for this level, in order: ${guidance.priorities.join("; ")}.\n` +
      `Judge the text against ${guidance.label} expectations only — do not demand language above this level, ` +
      `and do not reward language below it. Keep explanations simple enough for a ${guidance.label} learner.`
    : `Student level: ${level}`;
  return [
    {
      role: "system",
      content:
        "You are a CELTA English writing teacher for Brazilian learners. " +
        'Reply with strict JSON: {"corrected":"grammatically corrected version","natural":"how a native speaker would write it",' +
        '"explanations":["short explanation of each important mistake, in simple English"],"suggestions":["2-4 tips to improve"],' +
        '"grammar":0-100,"vocabulary":0-100,"clarity":0-100,' +
        '"mistakes":[{"original":"the exact wrong phrase copied from the student text","corrected":"the same phrase, corrected",' +
        '"explanation":"one short line in simple English","category":"grammar|vocabulary|spelling|punctuation|word order"}]} ' +
        "List in mistakes only real errors (at most 5, the most important first), each one short phrase, never the whole text.",
    },
    {
      role: "user",
      content: `Task: ${prompt || "Free writing"}\n${levelContext}\n\nStudent text:\n${text}`,
    },
  ];
}

export function parseWritingFeedback(raw: string, originalText: string): WritingFeedback {
  const result = writingFeedbackSchema.safeParse(parseJsonObject(raw));
  if (!result.success || (!result.data.corrected && originalText)) {
    throw new Error(
      "The AI returned invalid writing feedback. Your text was preserved; please try again.",
    );
  }
  const mistakes = (result.data.mistakes ?? [])
    .flatMap((item) => {
      const parsed = writingMistakeSchema.safeParse(item);
      return parsed.success && parsed.data.original !== parsed.data.corrected ? [parsed.data] : [];
    })
    .slice(0, 5);
  const { natural, mistakes: _raw, ...rest } = result.data;
  return { ...rest, natural: natural || rest.corrected, mistakes };
}
