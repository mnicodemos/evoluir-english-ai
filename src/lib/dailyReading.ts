/**
 * Daily reading (user request, 2026-10-17: Reading had no practice surface, so
 * a Reading priority had nowhere to send the student). One short original text
 * a day per CEFR level, shared by every student of that level (generated once,
 * like the lesson templates), alternating a motivational text one day and an
 * everyday story the next (user decision). The text follows the level: short,
 * easy sentences at A1-A2, growing longer and richer as the level goes up (user
 * decision). Pure rules here; the server is dailyReading.functions.ts.
 */
import { z } from "zod";

export const READING_LEVELS = ["a1", "a2", "b1", "b2", "c1", "c2"] as const;
export type ReadingLevel = (typeof READING_LEVELS)[number];

export type ReadingTheme = "motivational" | "story";

export type ReadingSpec = {
  minWords: number;
  maxWords: number;
  questions: number;
  /** How the text is written at this level (sent to the AI). */
  language: string;
  /** What the comprehension questions check at this level. */
  questionFocus: string;
};

/** Length, language and questions grow with the level (user decision). */
export const READING_SPECS: Record<ReadingLevel, ReadingSpec> = {
  a1: {
    minWords: 60,
    maxWords: 90,
    questions: 3,
    language:
      "Very short sentences (at most 8 words), present simple only, the most common everyday words, no idioms, no phrasal verbs.",
    questionFocus: "facts stated clearly in the text (who, what, where, when).",
  },
  a2: {
    minWords: 100,
    maxWords: 140,
    questions: 3,
    language:
      "Short sentences, present and past simple, 'can' and 'going to', simple connectors (and, but, because, then), common everyday words.",
    questionFocus: "facts stated in the text and the order of events.",
  },
  b1: {
    minWords: 160,
    maxWords: 220,
    questions: 4,
    language:
      "Clear sentences of varied length, present perfect, past continuous, future forms, common phrasal verbs, everyday connectors.",
    questionFocus: "main idea, details and one simple inference.",
  },
  b2: {
    minWords: 230,
    maxWords: 300,
    questions: 4,
    language:
      "Natural, varied sentences, passive voice, conditionals, natural collocations and a few common idioms.",
    questionFocus: "main idea, inference and the meaning of a word or phrase in context.",
  },
  c1: {
    minWords: 300,
    maxWords: 380,
    questions: 5,
    language:
      "Complex sentences, sophisticated linking, nuance, less frequent vocabulary and idiomatic expressions.",
    questionFocus: "implicit meaning, inference, tone and the writer's purpose.",
  },
  c2: {
    minWords: 350,
    maxWords: 450,
    questions: 5,
    language:
      "A refined, stylistic text with precise word choice, subtle nuance, rich idioms and varied rhythm.",
    questionFocus: "implicit meaning, tone, irony or attitude, and the effect of word choices.",
  },
};

/** Any profile level ("C1", "b2", legacy names) as a reading level; B1 when unknown. */
export function readingLevel(level: string | null | undefined): ReadingLevel {
  const value = String(level ?? "").toLowerCase();
  return (READING_LEVELS as readonly string[]).includes(value) ? (value as ReadingLevel) : "b1";
}

/**
 * Today's pick rotates through eight subjects, one a day (owner report,
 * 2026-10-30: alternating motivational and story every other day read as
 * "always motivation"). null is the motivational text, once every eight days;
 * the others are a category and style like the student's own choices. The
 * offset keeps 2026-10-30, whose texts were already written as motivational,
 * on the motivational slot.
 */
const TODAY_ROTATION: readonly (ReadingChoice | null)[] = [
  null,
  { category: "daily_life", style: "story" },
  { category: "travel", style: "dialogue" },
  { category: "technology", style: "article" },
  { category: "work", style: "story" },
  { category: "culture", style: "article" },
  { category: "wellbeing", style: "dialogue" },
  { category: "daily_life", style: "dialogue" },
];
const TODAY_ROTATION_OFFSET = 4;

/** The subject of Today's pick for a São Paulo calendar day. */
export function todaysPickForDay(day: string): ReadingChoice | null {
  const days = Math.floor(Date.parse(`${day}T00:00:00Z`) / 86_400_000);
  if (!Number.isFinite(days)) return null;
  const size = TODAY_ROTATION.length;
  return TODAY_ROTATION[(((days - TODAY_ROTATION_OFFSET) % size) + size) % size] ?? null;
}

/** The stored theme of Today's pick: motivational only on its own day. */
export function readingThemeForDay(day: string): ReadingTheme {
  return todaysPickForDay(day) ? "story" : "motivational";
}

const THEME_BRIEF: Record<ReadingTheme, string> = {
  motivational:
    "A short motivational text about personal growth: habits, small daily steps, patience, courage, learning from mistakes or gratitude. Warm and practical, like a thoughtful reflection. No medical, therapy, religious or political content, and no quotes from real people.",
  story:
    "A short everyday story or chronicle: a slice of ordinary life (work, family, a trip, a neighbour, a small surprise) with a clear beginning, middle and end. Invented characters only.",
};

/**
 * What the student may choose to read (user request, 2026-10-22): six
 * categories and three styles. With no choice the page shows "Today's pick"
 * (the theme of the day). Each level, day, category and style is written once
 * by the AI and shared, like the daily text.
 */
export const READING_CATEGORIES = [
  "daily_life",
  "work",
  "travel",
  "technology",
  "wellbeing",
  "culture",
] as const;
export type ReadingCategory = (typeof READING_CATEGORIES)[number];
export const READING_STYLES = ["story", "article", "dialogue"] as const;
export type ReadingStyle = (typeof READING_STYLES)[number];
export type ReadingChoice = { category: ReadingCategory; style: ReadingStyle };

/** English labels for the screen (translated through uiPt). */
export const READING_CATEGORY_LABELS: Record<ReadingCategory, string> = {
  daily_life: "Daily life",
  work: "Work and career",
  travel: "Travel",
  technology: "Technology",
  wellbeing: "Health and wellbeing",
  culture: "Culture and entertainment",
};
export const READING_STYLE_LABELS: Record<ReadingStyle, string> = {
  story: "Story",
  article: "Article",
  dialogue: "Dialogue",
};

const CATEGORY_BRIEF: Record<ReadingCategory, string> = {
  daily_life: "everyday life: home, family, friends, shopping, neighbours, routines",
  work: "work and career: the office, meetings, a new job, colleagues, small business, productivity",
  travel: "travel: trips, airports, hotels, getting around a city, meeting people abroad",
  technology: "technology: apps, phones, the internet, AI, gadgets and how people use them",
  wellbeing:
    "health and wellbeing: sleep, exercise, food, rest and balance, as everyday habits (no medical advice, diagnoses or therapy claims)",
  culture:
    "culture and entertainment: films, music, books, festivals, sport, food from other countries",
};
const STYLE_BRIEF: Record<ReadingStyle, string> = {
  story: "A short story with invented characters and a clear beginning, middle and end.",
  article:
    "A short magazine-style article that explains or discusses the subject, with a clear opening and closing; no invented statistics, studies or real people's quotes.",
  dialogue:
    "A natural conversation between two or three invented people, one line per turn written as 'Name: line', with short narration only where needed.",
};

export function readingChoiceKey(choice: ReadingChoice | null): string {
  return choice ? `${choice.category}:${choice.style}` : "today";
}

export function dailyReadingMessages(
  level: ReadingLevel,
  theme: ReadingTheme,
  day: string,
  choice: ReadingChoice | null = null,
  avoidRecent: readonly string[] = [],
) {
  const spec = READING_SPECS[level];
  const system = [
    "You write original reading texts for Brazilian students learning English.",
    `Level: CEFR ${level.toUpperCase()}. ${spec.language}`,
    choice
      ? `Subject: ${CATEGORY_BRIEF[choice.category]}. Style: ${STYLE_BRIEF[choice.style]} Invented people only; no medical, religious or political content.`
      : `Theme: ${THEME_BRIEF[theme]}`,
    `Length: between ${spec.minWords} and ${spec.maxWords} words, in 2 to 5 short paragraphs separated by a blank line.`,
    "Write a completely original text. Never copy or adapt a published book, article or song.",
    avoidRecent.length
      ? `Do not reuse or closely paraphrase these titles and recent topics: ${avoidRecent.join("; ")}. Choose a genuinely different situation, characters and central idea.`
      : "",
    `Then write ${spec.questions} multiple-choice comprehension questions in English about ${spec.questionFocus} Each has 4 options and exactly one correct answer; the explanation is one short sentence in Brazilian Portuguese.`,
    "Also give 6 to 10 key words or short expressions from the text with their Brazilian Portuguese meaning in this context, and a natural Brazilian Portuguese translation of the whole text, with the same paragraphs.",
    'Reply with JSON only: {"title": string, "text": string, "text_pt": string, "glossary": [{"word": string, "pt": string}], "questions": [{"question": string, "options": [string, string, string, string], "answer": number (0-3), "explanation_pt": string, "evidence": string (the exact sentence of the text that answers it, copied word for word)}]}',
  ].join("\n");
  return [
    { role: "system" as const, content: system },
    {
      role: "user" as const,
      content: choice
        ? `Write the ${choice.style} about ${choice.category.replace("_", " ")} for ${day}. Pick a fresh subject within it.`
        : `Write the daily reading for ${day}. Pick a fresh subject.`,
    },
  ];
}

const questionSchema = z
  .object({
    question: z.string().trim().min(3).max(300),
    options: z.array(z.string().trim().min(1).max(200)).length(4),
    answer: z.number().int().min(0).max(3),
    explanation_pt: z.string().trim().max(400).default(""),
    // The sentence of the text that answers it ("See in the text"); dropped
    // when it is not really in the text.
    evidence: z.string().trim().max(400).optional().catch(undefined),
  })
  .strict();

const readingSchema = z.object({
  title: z.string().trim().min(1).max(120),
  text: z.string().trim().min(40).max(4000),
  text_pt: z.string().trim().max(5000).default(""),
  glossary: z
    .array(
      z.object({ word: z.string().trim().min(1).max(60), pt: z.string().trim().min(1).max(120) }),
    )
    .max(14)
    .default([]),
  questions: z.array(questionSchema).min(1).max(6),
});

export type DailyReadingQuestion = z.infer<typeof questionSchema>;

export type DailyReadingSource = {
  kind: "public_domain";
  bookId: string;
  title: string;
  author: string;
  authorDied: number;
  sourceUrl: string;
  gutenbergId: number;
};
export type DailyReadingContent = {
  title: string;
  text: string;
  textPt: string;
  glossary: { word: string; pt: string }[];
  questions: DailyReadingQuestion[];
  originalText?: string;
  source?: DailyReadingSource;
};

export function wordCount(text: string) {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

/**
 * An answer option as shown to the student: sentence case, so a fragment
 * written in lower case for use inside a sentence ("how films can connect
 * people…") never sits beside capitalised options (owner report,
 * 2026-12-14). Leading quotes or brackets are kept.
 */
export function readingOptionLabel(option: string): string {
  return option.replace(
    /^([\s"'“”‘’([\]]*)(\p{L})/u,
    (_match, prefix: string, letter: string) => prefix + letter.toLocaleUpperCase("en"),
  );
}

/**
 * The AI's JSON as a reading, or null when it does not fit the level: too short
 * or too long (with a 25% margin), or fewer questions than the level needs.
 * Distinct options and an answer inside them are required too.
 */
export function parseDailyReading(raw: string, level: ReadingLevel): DailyReadingContent | null {
  let json: unknown;
  try {
    json = JSON.parse(
      raw
        .trim()
        .replace(/^```(?:json)?/i, "")
        .replace(/```$/, "")
        .trim(),
    );
  } catch {
    return null;
  }
  const parsed = readingSchema.safeParse(json);
  if (!parsed.success) return null;
  const spec = READING_SPECS[level];
  const words = wordCount(parsed.data.text);
  if (words < spec.minWords * 0.75 || words > spec.maxWords * 1.25) return null;
  const flatText = flatten(parsed.data.text);
  const questions = parsed.data.questions
    .filter((item) => new Set(item.options.map((option) => option.toLowerCase())).size === 4)
    .map(({ evidence, ...item }) => {
      const labelled = { ...item, options: item.options.map(readingOptionLabel) };
      return evidence && flatten(evidence).length >= 8 && flatText.includes(flatten(evidence))
        ? { ...labelled, evidence }
        : labelled;
    });
  if (questions.length < spec.questions) return null;
  return {
    title: parsed.data.title,
    text: parsed.data.text,
    textPt: parsed.data.text_pt,
    glossary: parsed.data.glossary,
    questions: questions.slice(0, spec.questions),
  };
}

/**
 * Display option order for one reading attempt. Correct-answer positions are
 * balanced across the four slots; distractors are shuffled independently.
 * Each entry maps a displayed slot to the original option index, so grading
 * and evidence continue to use the canonical answer index.
 */
export function readingOptionOrders(
  questions: readonly Pick<DailyReadingQuestion, "options" | "answer">[],
  random: () => number = Math.random,
): number[][] {
  const positions = Array.from({ length: questions.length }, (_, index) => index % 4);
  for (let index = positions.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    [positions[index], positions[swap]] = [positions[swap]!, positions[index]!];
  }
  return questions.map((question, questionIndex) => {
    const correctPosition = positions[questionIndex]!;
    const distractors = question.options
      .map((_, index) => index)
      .filter((index) => index !== question.answer);
    for (let index = distractors.length - 1; index > 0; index -= 1) {
      const swap = Math.floor(random() * (index + 1));
      [distractors[index], distractors[swap]] = [distractors[swap]!, distractors[index]!];
    }
    const order: number[] = [];
    let distractorIndex = 0;
    for (let slot = 0; slot < question.options.length; slot += 1) {
      order.push(slot === correctPosition ? question.answer : distractors[distractorIndex++]!);
    }
    return order;
  });
}

/** Right answers out of the questions; unanswered ones count as wrong. */
export function gradeReading(
  questions: readonly Pick<DailyReadingQuestion, "answer">[],
  chosen: readonly (number | null | undefined)[],
) {
  const right = questions.filter((question, index) => chosen[index] === question.answer).length;
  return {
    right,
    total: questions.length,
    score: questions.length ? Math.round((right / questions.length) * 100) : 0,
  };
}

/** The text's paragraphs, for the screen and the voice. */
export function readingParagraphs(text: string) {
  return text
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

/** Lower case with single spaces, to compare a quote with the text. */
function flatten(value: string) {
  return value.toLowerCase().replace(/\s+/g, " ").trim();
}

const COMMON_WORDS = new Set(
  "about after again also because been before being could does doing every from have here into just like made make many more most much never only other over same should some such than that their them then there these they this those very what when where which while with would your".split(
    " ",
  ),
);

/** The meaningful words of a sentence, cut to a four-letter stem so "walks" meets "walk". */
function keyWords(value: string): Set<string> {
  const words = value.toLowerCase().match(/\p{L}+/gu) ?? [];
  return new Set(
    words
      .filter((word) => word.length > 3 && !COMMON_WORDS.has(word))
      .map((word) => word.slice(0, 4)),
  );
}

/**
 * The paragraph that answers a question, for "See in the text" (owner
 * request, 2026-10-30: a wrong answer taught nothing): the AI's quoted
 * sentence when it has one, else the paragraph sharing the most meaningful
 * words with the question and its right answer (texts written before the
 * quote existed). null when no paragraph clearly matches.
 */
export function answerParagraph(
  text: string,
  question: Pick<DailyReadingQuestion, "question" | "options" | "answer" | "evidence">,
): number | null {
  const paragraphs = readingParagraphs(text);
  if (question.evidence) {
    const quote = flatten(question.evidence);
    const found = paragraphs.findIndex((paragraph) => flatten(paragraph).includes(quote));
    if (found >= 0) return found;
  }
  const target = keyWords(`${question.question} ${question.options[question.answer] ?? ""}`);
  let best = -1;
  let bestScore = 0;
  paragraphs.forEach((paragraph, index) => {
    const words = keyWords(paragraph);
    let score = 0;
    for (const word of target) if (words.has(word)) score += 1;
    if (score > bestScore) {
      best = index;
      bestScore = score;
    }
  });
  return bestScore >= 2 ? best : null;
}

/** The sentence of the text where a marked word appears, as its example in Vocabulary. */
export function sentenceWith(text: string, term: string): string {
  const needle = term.toLowerCase();
  const sentences = readingParagraphs(text).flatMap(
    (paragraph) => paragraph.match(/[^.!?]+[.!?]*["'”’)]?/g) ?? [paragraph],
  );
  const found = sentences.find((sentence) =>
    new RegExp(
      `(^|[^\\p{L}])${needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^\\p{L}]|$)`,
      "iu",
    ).test(sentence),
  );
  return (found ?? "").trim().slice(0, 400);
}

/** The last seven study days, oldest first, ending today ("YYYY-MM-DD"). */
export function readingWeekDays(today: string): string[] {
  const base = Date.parse(`${today}T12:00:00Z`);
  return Array.from({ length: 7 }, (_, index) =>
    new Date(base - (6 - index) * 86_400_000).toISOString().slice(0, 10),
  );
}

/** The current Monday–Sunday reading strip, restricted to the learner's plan days. */
export function readingPlanDays(today: string, studyDays?: readonly string[] | null): string[] {
  const base = Date.parse(`${today}T12:00:00Z`);
  const weekday = new Date(base).getUTCDay();
  const monday = new Date(base - ((weekday + 6) % 7) * 86_400_000);
  const names = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const selected = studyDays?.length ? studyDays : ["Monday", "Wednesday", "Friday"];
  return names.flatMap((name, index) =>
    selected.includes(name)
      ? [new Date(monday.getTime() + index * 86_400_000).toISOString().slice(0, 10)]
      : [],
  );
}

/** Words a learner reads per minute, by level (slower than a native reader). */
const READING_WORDS_PER_MINUTE: Record<ReadingLevel, number> = {
  a1: 70,
  a2: 85,
  b1: 100,
  b2: 115,
  c1: 130,
  c2: 140,
};

/**
 * The size of the task before the student starts (owner request, 2026-10-30):
 * the words of the text and about how many minutes reading it and answering
 * the questions takes (half a minute a question), never under one.
 */
export function readingEstimate(text: string, level: ReadingLevel, questions: number) {
  const words = text.split(/\s+/).filter(Boolean).length;
  const minutes = Math.max(
    1,
    Math.round(words / READING_WORDS_PER_MINUTE[level] + questions * 0.5),
  );
  return { words, minutes };
}

/**
 * The text as voice chunks of whole sentences, at most `maxChars` each (the
 * speech API takes 500 characters per request), read one after the other.
 */
export function readingSpeechChunks(text: string, maxChars = 400): string[] {
  return readingSpeechParts(text, maxChars).map((part) => part.text);
}

/**
 * The same chunks with the paragraph each one belongs to (a chunk never spans
 * two paragraphs), so the page can highlight the paragraph EVO is reading.
 */
export function readingSpeechParts(
  text: string,
  maxChars = 400,
): { text: string; paragraph: number }[] {
  const parts: { text: string; paragraph: number }[] = [];
  readingParagraphs(text).forEach((paragraph, paragraphIndex) => {
    const chunks: string[] = [];
    const sentences = paragraph.match(/[^.!?]+[.!?]+["')\]]*\s*|[^.!?]+$/g) ?? [paragraph];
    let current = "";
    for (const raw of sentences) {
      const sentence = raw.trim();
      if (!sentence) continue;
      if (current && `${current} ${sentence}`.length > maxChars) {
        chunks.push(current);
        current = "";
      }
      // A single sentence longer than the limit is cut at the last space.
      let rest = sentence;
      while (rest.length > maxChars) {
        const cut = rest.lastIndexOf(" ", maxChars);
        const at = cut > 0 ? cut : maxChars;
        chunks.push(rest.slice(0, at).trim());
        rest = rest.slice(at).trim();
      }
      current = current ? `${current} ${rest}` : rest;
    }
    if (current) chunks.push(current);
    for (const chunk of chunks) if (chunk) parts.push({ text: chunk, paragraph: paragraphIndex });
  });
  return parts;
}

/**
 * Fixed readings used only when the AI cannot write today's text, so the page
 * is never empty. One simple text per level band.
 */
const FALLBACK_EASY: DailyReadingContent = {
  title: "A Small Step",
  text: "Ana gets up at seven. She drinks coffee and reads one page of a book.\n\nShe works in a small shop. She likes her job. After work, she walks in the park with her dog.\n\nEvery night, Ana writes one new English word in her notebook. It is a small step. But every day, she learns a little more.",
  textPt:
    "Ana acorda às sete. Ela toma café e lê uma página de um livro.\n\nEla trabalha em uma pequena loja. Ela gosta do seu trabalho. Depois do trabalho, ela caminha no parque com o seu cachorro.\n\nToda noite, Ana escreve uma palavra nova em inglês no seu caderno. É um pequeno passo. Mas todo dia ela aprende um pouco mais.",
  glossary: [
    { word: "gets up", pt: "acorda, levanta" },
    { word: "shop", pt: "loja" },
    { word: "walks", pt: "caminha" },
    { word: "notebook", pt: "caderno" },
    { word: "step", pt: "passo" },
    { word: "a little more", pt: "um pouco mais" },
  ],
  questions: [
    {
      question: "What does Ana read in the morning?",
      options: ["A newspaper", "One page of a book", "An email", "A magazine"],
      answer: 1,
      explanation_pt: "O texto diz que ela lê uma página de um livro.",
    },
    {
      question: "Where does Ana work?",
      options: ["In a school", "In a hospital", "In a small shop", "In a park"],
      answer: 2,
      explanation_pt: "Ela trabalha em uma pequena loja.",
    },
    {
      question: "What does Ana do every night?",
      options: [
        "She watches TV",
        "She writes a new English word",
        "She calls her mother",
        "She cooks dinner",
      ],
      answer: 1,
      explanation_pt: "Toda noite ela escreve uma palavra nova em inglês.",
    },
  ],
};

const FALLBACK_RICH: DailyReadingContent = {
  title: "The Quiet Power of Small Habits",
  text: "Most people imagine that real change arrives in one dramatic moment: a new job, a big decision, a fresh start on the first day of the year. In practice, it rarely works that way. Lasting change tends to grow quietly, through habits so small that they seem almost unimportant.\n\nThink of someone learning a language. Studying for three hours once a month feels productive, but it rarely sticks. Ten minutes every day, on the other hand, keeps the new words alive and turns practice into part of who that person is. The secret is not intensity but consistency.\n\nSmall habits also protect us on difficult days. When motivation disappears, a tiny routine is still easy to keep, and keeping it reminds us that we are still moving forward. Progress, after all, is rarely a straight line; it is a collection of small promises we choose to keep.",
  textPt:
    "A maioria das pessoas imagina que a mudança real chega em um momento dramático: um novo emprego, uma grande decisão, um recomeço no primeiro dia do ano. Na prática, raramente funciona assim. A mudança duradoura costuma crescer em silêncio, por meio de hábitos tão pequenos que parecem quase sem importância.\n\nPense em alguém aprendendo um idioma. Estudar três horas uma vez por mês parece produtivo, mas raramente fica. Dez minutos todos os dias, por outro lado, mantêm as palavras novas vivas e transformam a prática em parte de quem a pessoa é. O segredo não é a intensidade, e sim a constância.\n\nPequenos hábitos também nos protegem nos dias difíceis. Quando a motivação desaparece, uma rotina pequena ainda é fácil de manter, e mantê-la nos lembra de que continuamos avançando. Afinal, o progresso raramente é uma linha reta; é um conjunto de pequenas promessas que escolhemos cumprir.",
  glossary: [
    { word: "lasting", pt: "duradouro" },
    { word: "tends to", pt: "costuma" },
    { word: "it rarely sticks", pt: "raramente fica, não se fixa" },
    { word: "on the other hand", pt: "por outro lado" },
    { word: "consistency", pt: "constância" },
    { word: "moving forward", pt: "avançando" },
    { word: "a straight line", pt: "uma linha reta" },
  ],
  questions: [
    {
      question: "According to the text, how does lasting change usually happen?",
      options: [
        "In one dramatic moment",
        "Quietly, through small habits",
        "Only at the start of the year",
        "After a big decision",
      ],
      answer: 1,
      explanation_pt:
        "O texto diz que a mudança duradoura cresce em silêncio, por pequenos hábitos.",
    },
    {
      question: "Why does the writer prefer ten minutes a day to three hours a month?",
      options: [
        "Because it is faster",
        "Because it is more intense",
        "Because consistency keeps the learning alive",
        "Because three hours is boring",
      ],
      answer: 2,
      explanation_pt: "O segredo, segundo o texto, é a constância, não a intensidade.",
    },
    {
      question: "How do small habits help on difficult days?",
      options: [
        "They remove all problems",
        "They are still easy to keep when motivation is low",
        "They replace motivation completely",
        "They make the day shorter",
      ],
      answer: 1,
      explanation_pt: "Uma rotina pequena continua fácil de manter quando falta motivação.",
    },
    {
      question: "What does the writer mean by 'progress is rarely a straight line'?",
      options: [
        "Progress is always fast",
        "Progress has ups and downs",
        "Progress is impossible",
        "Progress only happens once",
      ],
      answer: 1,
      explanation_pt:
        "Dizer que o progresso não é uma linha reta significa que ele tem altos e baixos.",
    },
    {
      question: "What is the general tone of the text?",
      options: ["Angry", "Encouraging", "Sarcastic", "Indifferent"],
      answer: 1,
      explanation_pt: "O texto é encorajador: mostra que pequenos passos levam à mudança.",
    },
  ],
};

type ChoiceFallback = {
  title: string;
  text: string;
  textPt: string;
  focus: string;
  detail: string;
  action: string;
};

const CHOICE_FALLBACKS: Record<ReadingCategory, ChoiceFallback> = {
  daily_life: {
    title: "A Neighbourhood That Shares",
    text: "On Saturday morning, Clara noticed that her neighbour was carrying several heavy bags. She offered to help and learned that he was preparing a meal for a family celebration. Later, Clara brought a homemade dessert to the gathering. Other neighbours arrived with bread, fruit and music. Nobody had planned a large event, but a simple offer of help brought everyone together. The afternoon reminded Clara that small acts of kindness can make an ordinary neighbourhood feel like a community.",
    textPt:
      "Na manhã de sábado, Clara percebeu que seu vizinho carregava várias sacolas pesadas. Ela se ofereceu para ajudar e descobriu que ele estava preparando uma refeição para uma comemoração em família. Mais tarde, Clara levou uma sobremesa caseira para o encontro. Outros vizinhos chegaram com pão, frutas e música. Ninguém havia planejado um grande evento, mas uma simples oferta de ajuda reuniu todos. A tarde lembrou Clara de que pequenos gestos de gentileza podem transformar um bairro comum em uma comunidade.",
    focus: "neighbours helping one another and building a community",
    detail: "the neighbours shared food and music",
    action: "Clara offered to help her neighbour and brought a dessert",
  },
  work: {
    title: "A Better Way to Run a Meeting",
    text: "When Daniel became the coordinator of a small design team, he noticed that weekly meetings often lasted too long. People repeated updates and important decisions were forgotten. He introduced a simple routine: everyone sent a short progress note before the meeting, and the team used the meeting only to solve problems and agree on next steps. After a month, discussions became shorter and clearer. The team had more time to focus on its projects, and everyone knew who was responsible for each task.",
    textPt:
      "Quando Daniel se tornou coordenador de uma pequena equipe de design, percebeu que as reuniões semanais duravam muito. As pessoas repetiam atualizações e decisões importantes eram esquecidas. Ele introduziu uma rotina simples: todos enviavam uma breve atualização antes da reunião, e a equipe usava o encontro apenas para resolver problemas e combinar os próximos passos. Depois de um mês, as conversas ficaram mais curtas e claras. A equipe teve mais tempo para se concentrar nos projetos, e todos sabiam quem era responsável por cada tarefa.",
    focus: "making workplace meetings shorter and more useful",
    detail: "team members sent progress notes before the meeting",
    action: "Daniel changed the meeting routine so the team could focus on decisions",
  },
  travel: {
    title: "Finding the Local Way",
    text: "During her first visit to Lisbon, Maya planned to see every famous attraction in one day. The schedule quickly became tiring, so she stopped at a small café and asked the owner for advice. He suggested taking a tram to a quiet neighbourhood and walking through its streets. Maya followed his suggestion and found a market, a beautiful viewpoint and a family restaurant. She did not visit every place on her list, but she discovered more about daily life in the city than she had expected.",
    textPt:
      "Durante sua primeira visita a Lisboa, Maya planejou conhecer todas as atrações famosas em um dia. A programação logo ficou cansativa, então ela parou em um pequeno café e pediu conselhos ao proprietário. Ele sugeriu pegar um bonde até um bairro tranquilo e caminhar por suas ruas. Maya seguiu a sugestão e encontrou um mercado, um belo mirante e um restaurante familiar. Ela não visitou todos os lugares de sua lista, mas descobriu mais sobre a vida cotidiana da cidade do que esperava.",
    focus: "discovering a city through local recommendations",
    detail: "the café owner recommended a quiet neighbourhood",
    action: "Maya changed her plan and explored a local neighbourhood",
  },
  technology: {
    title: "Choosing Technology with Care",
    text: "A community library introduced a digital booking system for its study rooms. At first, some visitors found the new process confusing, so the staff created a short guide and offered help at the front desk. They also kept a paper option for people who preferred it. After a few weeks, more visitors were booking rooms online, while anyone could still ask for assistance. The library learned that useful technology should solve a real problem and remain accessible to the people who need it.",
    textPt:
      "Uma biblioteca comunitária introduziu um sistema digital de reservas para suas salas de estudo. No início, alguns visitantes acharam o novo processo confuso, então a equipe criou um guia curto e ofereceu ajuda na recepção. Também manteve uma opção em papel para quem preferisse. Depois de algumas semanas, mais visitantes estavam reservando salas on-line, enquanto todos ainda podiam pedir ajuda. A biblioteca aprendeu que a tecnologia útil deve resolver um problema real e continuar acessível às pessoas que precisam dela.",
    focus: "using technology while keeping services accessible",
    detail: "the library kept a paper booking option",
    action: "the staff introduced a guide and continued offering personal help",
  },
  wellbeing: {
    title: "Making Room for Rest",
    text: "After several busy weeks, Rafael noticed that he was finishing each day feeling tired and distracted. He decided to make a few changes to his routine. He began taking a short walk after lunch, leaving his phone outside the bedroom and preparing the next day's priorities before dinner. These small choices did not make his schedule empty, but they helped him create clearer breaks between activities. Rafael found that a balanced routine was easier to maintain when it included realistic moments of rest.",
    textPt:
      "Depois de várias semanas movimentadas, Rafael percebeu que terminava cada dia cansado e distraído. Decidiu fazer algumas mudanças em sua rotina. Começou a fazer uma caminhada curta depois do almoço, deixar o celular fora do quarto e preparar as prioridades do dia seguinte antes do jantar. Essas pequenas escolhas não deixaram sua agenda vazia, mas o ajudaram a criar pausas mais claras entre as atividades. Rafael descobriu que era mais fácil manter uma rotina equilibrada quando ela incluía momentos realistas de descanso.",
    focus: "building a balanced routine with realistic breaks",
    detail: "Rafael took a short walk after lunch",
    action: "Rafael changed a few daily habits to make room for rest",
  },
  culture: {
    title: "A Film Night Across Generations",
    text: "A local cultural centre organised a film night where residents could suggest movies from different countries. At the event, a teenager chose an animated film, while an older visitor recommended a classic comedy. After the screenings, people stayed to talk about the stories, music and memories the films had brought back. Some visitors discovered a new favourite, and others learned why an older film mattered to their neighbours. The evening showed how entertainment can create conversations between people with different experiences.",
    textPt:
      "Um centro cultural local organizou uma noite de cinema em que os moradores podiam sugerir filmes de diferentes países. No evento, um adolescente escolheu uma animação, enquanto um visitante mais velho recomendou uma comédia clássica. Depois das exibições, as pessoas ficaram para conversar sobre as histórias, músicas e lembranças que os filmes despertaram. Alguns visitantes descobriram um novo favorito, e outros entenderam por que um filme antigo era importante para seus vizinhos. A noite mostrou como o entretenimento pode criar conversas entre pessoas com experiências diferentes.",
    focus: "how films can connect people from different generations",
    detail: "visitors discussed the films after the screenings",
    action: "residents shared movie suggestions and talked together",
  },
};

type ChoiceFallbackExtension = {
  sentences: string[];
  sentencesPt: string[];
  glossary: { word: string; pt: string }[];
};

/**
 * Provisional texts must still respect the student's level (owner report,
 * 2026-12-14: a C2 student was shown a 92-word fixed text while today's text
 * was being written, far below the C2 range of 350-450 words). Each fixed
 * text therefore carries progressively richer sentences that are appended
 * until the level's target length is reached.
 */
const CHOICE_FALLBACK_EXTENSIONS: Record<ReadingCategory, ChoiceFallbackExtension> = {
  daily_life: {
    sentences: [
      "In the days that followed, neighbours who had barely exchanged more than a greeting began to recognise one another as people with histories, obligations and quiet acts of generosity.",
      "What had begun as practical assistance gradually became a form of social knowledge, because each shared meal revealed preferences, constraints and capacities that formal introductions rarely disclose.",
      "Yet the significance of the afternoon lay less in the food itself than in the permission it gave people to ask for help without embarrassment or elaborate justification.",
      "Communities are often imagined as structures created by policy, but they are sustained just as much by repeated encounters in which trust is tested, confirmed and quietly renewed.",
      "Had Clara walked past with her eyes lowered, nothing dramatic would have been lost, although a possible relationship would have remained trapped inside the anonymity of proximity.",
      "The episode therefore turns on a distinction that is easy to miss: living beside people is not the same as having any meaningful place in their lives.",
      "None of this implies that every neighbour must become a confidant, or that privacy is an obstacle to be dismantled in the name of compulsory warmth.",
      "Rather, it suggests that a healthy neighbourhood preserves both boundaries and bridges, allowing people to withdraw when necessary while still knowing where support might be found.",
      "There is a gentle irony in the fact that the most memorable part of the celebration was not planned, purchased or announced, but improvised from an ordinary inconvenience.",
      "By the end of the day, the street had not been transformed beyond recognition, yet it felt subtly different, as places do when strangers acquire names and stories.",
      "Clara's small decision thus became an invitation to inhabit the neighbourhood more attentively, not merely to pass through it on the way to somewhere supposedly more important.",
    ],
    sentencesPt: [
      "Nos dias seguintes, vizinhos que mal trocavam mais do que um cumprimento começaram a se reconhecer como pessoas com histórias, obrigações e gestos discretos de generosidade.",
      "O que começara como ajuda prática gradualmente se tornou uma forma de conhecimento social, porque cada refeição compartilhada revelava preferências, limitações e capacidades que apresentações formais raramente mostram.",
      "Contudo, a importância da tarde estava menos na comida em si do que na permissão que ela deu às pessoas para pedir ajuda sem constrangimento ou justificativas elaboradas.",
      "Comunidades costumam ser imaginadas como estruturas criadas por políticas públicas, mas também são sustentadas por encontros repetidos nos quais a confiança é testada, confirmada e discretamente renovada.",
      "Se Clara tivesse passado de olhos baixos, nada dramático teria sido perdido, embora uma relação possível tivesse permanecido presa no anonimato da proximidade.",
      "O episódio gira, portanto, em torno de uma distinção fácil de não perceber: morar ao lado de pessoas não é o mesmo que ter um lugar significativo na vida delas.",
      "Nada disso implica que todo vizinho deva se tornar um confidente, ou que a privacidade seja um obstáculo a ser desmontado em nome de uma cordialidade obrigatória.",
      "Pelo contrário, sugere que um bairro saudável preserva limites e pontes, permitindo que as pessoas se recolham quando necessário, mas saibam onde encontrar apoio.",
      "Há uma ironia suave no fato de que a parte mais memorável da comemoração não foi planejada, comprada nem anunciada, mas improvisada a partir de um inconveniente comum.",
      "Ao fim do dia, a rua não havia se transformado a ponto de ficar irreconhecível, mas parecia sutilmente diferente, como acontece quando estranhos ganham nomes e histórias.",
      "A pequena decisão de Clara tornou-se, assim, um convite para habitar o bairro com mais atenção, e não apenas atravessá-lo a caminho de algum lugar supostamente mais importante.",
    ],
    glossary: [
      { word: "barely", pt: "mal, quase não" },
      { word: "obligations", pt: "obrigações" },
      { word: "anonymity", pt: "anonimato" },
      { word: "boundaries", pt: "limites" },
    ],
  },
  work: {
    sentences: [
      "The change worked because the agenda no longer treated every update as equally deserving of the group's attention, however routine or inconsequential it might have been.",
      "By reading the progress notes beforehand, participants arrived with a shared picture of the project and could reserve their discussion for ambiguity, disagreement and decisions that genuinely required judgement.",
      "Accountability also became easier to sustain, since each commitment was attached to a named owner, a visible deadline and a reason that colleagues could understand and challenge.",
      "What Daniel had altered was not merely the length of the meeting but its social function: it ceased to be a ceremony of reporting and became a place for thinking.",
      "That distinction matters because organisations often confuse communication with the accumulation of messages, even when nobody leaves the room knowing what has actually been decided.",
      "A shorter meeting can, of course, become a false economy if speed is purchased at the cost of dissent, nuance or the slow recognition that a problem has been framed incorrectly.",
      "The routine therefore depended on a delicate balance, protecting focused deliberation without turning efficiency into a polite method for silencing inconvenient questions or minority concerns.",
      "Over time, the team also learned to distinguish urgency from importance, a distinction that is easily blurred when every request arrives dressed in the language of emergency.",
      "There was an understated irony in the result: by speaking less in the meeting, people communicated more effectively outside it, because expectations had finally been made explicit.",
      "The bottleneck had never been a shortage of effort or intelligence, but a format that rewarded repetition while leaving responsibility conveniently vague at precisely the moment it mattered.",
      "Daniel's modest reform thus illustrates a larger principle of management: good processes do not replace judgement, they create the conditions under which judgement can be exercised well.",
    ],
    sentencesPt: [
      "A mudança funcionou porque a pauta já não tratava cada atualização como igualmente merecedora da atenção do grupo, por mais rotineira ou irrelevante que fosse.",
      "Ao ler as atualizações antes, os participantes chegavam com uma visão compartilhada do projeto e podiam reservar a discussão para ambiguidades, divergências e decisões que realmente exigiam julgamento.",
      "A responsabilização também ficou mais fácil de manter, pois cada compromisso passou a ter um responsável nomeado, um prazo visível e uma razão que os colegas podiam entender e questionar.",
      "O que Daniel havia alterado não era apenas a duração da reunião, mas sua função social: ela deixou de ser uma cerimônia de relatórios e se tornou um espaço para pensar.",
      "Essa distinção importa porque organizações frequentemente confundem comunicação com acúmulo de mensagens, mesmo quando ninguém sai da sala sabendo o que foi realmente decidido.",
      "Uma reunião mais curta pode, naturalmente, tornar-se uma falsa economia se a rapidez for comprada ao custo da divergência, das nuances ou do reconhecimento lento de que um problema foi formulado incorretamente.",
      "A rotina dependia, portanto, de um equilíbrio delicado, protegendo a deliberação focada sem transformar a eficiência em um método educado para silenciar perguntas inconvenientes ou preocupações minoritárias.",
      "Com o tempo, a equipe também aprendeu a distinguir urgência de importância, uma distinção facilmente borrada quando cada pedido chega vestido com a linguagem da emergência.",
      "Havia uma ironia discreta no resultado: ao falar menos na reunião, as pessoas se comunicaram melhor fora dela, porque as expectativas finalmente haviam sido explicitadas.",
      "O gargalo nunca fora falta de esforço ou inteligência, mas um formato que recompensava a repetição e deixava a responsabilidade convenientemente vaga justamente no momento em que ela importava.",
      "A modesta reforma de Daniel ilustra, assim, um princípio maior da gestão: bons processos não substituem o julgamento; criam as condições para que ele seja exercido bem.",
    ],
    glossary: [
      { word: "agenda", pt: "pauta" },
      { word: "accountability", pt: "responsabilização" },
      { word: "deliberation", pt: "deliberação" },
      { word: "bottleneck", pt: "gargalo" },
    ],
  },
  travel: {
    sentences: [
      "What Maya abandoned was not curiosity but the assumption that a city reveals itself most honestly through the landmarks already selected for her by somebody else's itinerary.",
      "The quieter neighbourhood offered a different kind of evidence: laundry above narrow streets, neighbours arguing affectionately, and shopkeepers who recognised customers before they reached the counter.",
      "Such details rarely compete with monuments for attention, yet they disclose the rhythms by which a place actually lives, rather than the image it prepares for visitors.",
      "Her slower pace also changed the quality of her attention, because she was no longer measuring each street against the next obligation on an overcrowded schedule.",
      "Had she continued racing from attraction to attraction, she might have collected more photographs while understanding considerably less about the city she had travelled so far to meet.",
      "There is a familiar paradox in travel: the desire to miss nothing can become the surest way to experience everything at a distance, through anxiety rather than presence.",
      "None of this makes famous places unworthy of a visit, or suggests that spontaneity is morally superior to preparation when time, money and energy are genuinely limited.",
      "The more useful distinction is between an itinerary that supports discovery and one that becomes a contract, turning every deviation into a small failure of discipline.",
      "Maya's unhurried afternoon therefore felt less like time taken from sightseeing than like a correction to her idea of what seeing a place might reasonably involve.",
      "Serendipity played its part, but it was not pure accident; she had made herself available to chance by asking a question and accepting an answer she had not scripted.",
      "She left Lisbon with fewer items crossed off her list and a richer sense of its texture, which is often the exchange that memorable travel quietly proposes.",
    ],
    sentencesPt: [
      "O que Maya abandonou não foi a curiosidade, mas a suposição de que uma cidade se revela com mais honestidade pelos pontos turísticos já selecionados para ela pelo roteiro de outra pessoa.",
      "O bairro mais tranquilo oferecia outro tipo de evidência: roupas estendidas sobre ruas estreitas, vizinhos discutindo afetuosamente e lojistas que reconheciam os clientes antes de chegarem ao balcão.",
      "Esses detalhes raramente competem com monumentos por atenção, mas revelam os ritmos pelos quais um lugar realmente vive, e não a imagem que prepara para os visitantes.",
      "Seu ritmo mais lento também mudou a qualidade de sua atenção, porque ela já não media cada rua pela próxima obrigação de uma agenda lotada.",
      "Se tivesse continuado correndo de atração em atração, talvez tivesse reunido mais fotografias, mas entendido bem menos sobre a cidade que viajara tão longe para conhecer.",
      "Há um paradoxo familiar nas viagens: o desejo de não perder nada pode se tornar a maneira mais segura de experimentar tudo à distância, pela ansiedade e não pela presença.",
      "Nada disso torna os lugares famosos indignos de visita, nem sugere que a espontaneidade seja moralmente superior à preparação quando tempo, dinheiro e energia são realmente limitados.",
      "A distinção mais útil é entre um roteiro que apoia a descoberta e um que se torna um contrato, transformando cada desvio em uma pequena falha de disciplina.",
      "A tarde sem pressa de Maya pareceu, portanto, menos tempo retirado dos passeios e mais uma correção em sua ideia do que conhecer um lugar pode razoavelmente envolver.",
      "A serendipidade teve seu papel, mas não foi puro acidente; ela se colocou disponível para o acaso ao fazer uma pergunta e aceitar uma resposta que não havia roteirizado.",
      "Ela deixou Lisboa com menos itens riscados da lista e uma percepção mais rica de sua textura, que muitas vezes é a troca que uma viagem memorável propõe discretamente.",
    ],
    glossary: [
      { word: "itinerary", pt: "roteiro" },
      { word: "landmarks", pt: "pontos de referência" },
      { word: "unhurried", pt: "sem pressa" },
      { word: "serendipity", pt: "serendipidade, acaso feliz" },
    ],
  },
  technology: {
    sentences: [
      "The library's decision was instructive because it treated accessibility not as a charitable extra, but as a condition that any public system must satisfy from the beginning.",
      "A digital interface can reduce queues and paperwork, yet it can also quietly transfer the cost of complexity onto the people least equipped to absorb it.",
      "By keeping the paper option, the staff refused the false choice between innovation and inclusion, recognising that different users may need different routes to the same service.",
      "That refusal mattered because exclusion in technological systems rarely announces itself as exclusion; it appears as a forgotten password, an unreadable screen or a form that times out.",
      "Had the library measured success only by online bookings, it might have celebrated efficiency while overlooking the visitors who had simply stopped trying to reserve a room.",
      "Useful evaluation therefore asks not only whether a system works, but for whom it works, under what conditions, and at what hidden cost in confidence or autonomy.",
      "None of this is an argument against digital tools, whose convenience can be liberating when they remove genuine friction rather than merely digitising an already cumbersome process.",
      "The more demanding standard is whether technology enlarges people's agency, giving them clearer choices and recoverable mistakes, instead of making them dependent on opaque procedures.",
      "There is an irony in the outcome: preserving an analogue alternative made the digital system more trustworthy, because nobody was forced to use it before they were ready.",
      "Trust, in this setting, was not produced by a polished interface alone, but by the visible presence of staff who could explain, intervene and admit when something had failed.",
      "The library thus offers a modest model for technological change: introduce the new route, keep the old one honest, and judge both by the dignity of the people using them.",
    ],
    sentencesPt: [
      "A decisão da biblioteca foi instrutiva porque tratou a acessibilidade não como um extra caritativo, mas como uma condição que qualquer sistema público deve satisfazer desde o início.",
      "Uma interface digital pode reduzir filas e papelada, mas também pode transferir discretamente o custo da complexidade para as pessoas menos equipadas para absorvê-lo.",
      "Ao manter a opção em papel, a equipe recusou a falsa escolha entre inovação e inclusão, reconhecendo que usuários diferentes podem precisar de caminhos diferentes para o mesmo serviço.",
      "Essa recusa importava porque a exclusão em sistemas tecnológicos raramente se anuncia como exclusão; aparece como uma senha esquecida, uma tela ilegível ou um formulário que expira.",
      "Se a biblioteca medisse o sucesso apenas pelas reservas on-line, poderia celebrar a eficiência enquanto ignorava os visitantes que simplesmente haviam parado de tentar reservar uma sala.",
      "Uma avaliação útil pergunta, portanto, não apenas se um sistema funciona, mas para quem funciona, em que condições e a que custo oculto de confiança ou autonomia.",
      "Nada disso é um argumento contra ferramentas digitais, cuja conveniência pode ser libertadora quando removem atritos reais, em vez de apenas digitalizar um processo já complicado.",
      "O critério mais exigente é saber se a tecnologia amplia a autonomia das pessoas, oferecendo escolhas mais claras e erros recuperáveis, em vez de torná-las dependentes de procedimentos opacos.",
      "Há uma ironia no resultado: preservar uma alternativa analógica tornou o sistema digital mais confiável, porque ninguém foi forçado a usá-lo antes de estar pronto.",
      "A confiança, nesse contexto, não foi produzida apenas por uma interface polida, mas pela presença visível de funcionários que podiam explicar, intervir e admitir quando algo falhava.",
      "A biblioteca oferece, assim, um modelo modesto de mudança tecnológica: introduzir o novo caminho, manter o antigo honesto e julgar ambos pela dignidade das pessoas que os utilizam.",
    ],
    glossary: [
      { word: "accessibility", pt: "acessibilidade" },
      { word: "interface", pt: "interface" },
      { word: "exclusion", pt: "exclusão" },
      { word: "autonomy", pt: "autonomia" },
    ],
  },
  wellbeing: {
    sentences: [
      "Rafael's exhaustion had not come from a single dramatic demand, but from the accumulation of days in which every pause had been treated as negotiable.",
      "By protecting a short walk after lunch, he created a boundary that was modest enough to survive busy days and clear enough not to require daily negotiation.",
      "The phone outside the bedroom served a similar purpose, reducing the number of decisions his tired mind had to make at precisely the moment it was least reliable.",
      "What changed was therefore not the total quantity of work, but the texture of the day, which acquired transitions instead of one continuous state of low-level alertness.",
      "Had he waited for a holiday to repair the damage, he might have recovered briefly while leaving untouched the routine that had produced the depletion in the first place.",
      "Rest is often misdescribed as the reward for productivity, when in practice it is one of the conditions that makes sustained attention, patience and judgement possible.",
      "That does not mean every restorative habit must be optimised, measured or turned into another performance at which a person can succeed or fail.",
      "A sustainable routine leaves room for imperfection, because a system that collapses after one missed walk is less a support than another source of self-reproach.",
      "There is a quiet irony in Rafael's discovery: doing slightly less, more deliberately, allowed him to bring more of himself to the things that remained.",
      "His priorities list before dinner also reduced the mental residue of unfinished tasks, giving tomorrow a shape without allowing it to colonise the whole evening.",
      "The lesson is not that balance is a fixed state to be achieved once, but a practice of noticing drift early enough to make small, humane corrections.",
    ],
    sentencesPt: [
      "O esgotamento de Rafael não viera de uma única exigência dramática, mas do acúmulo de dias em que cada pausa havia sido tratada como negociável.",
      "Ao proteger uma caminhada curta depois do almoço, ele criou um limite modesto o bastante para sobreviver aos dias corridos e claro o bastante para não exigir negociação diária.",
      "O celular fora do quarto cumpria um propósito semelhante, reduzindo o número de decisões que sua mente cansada precisava tomar justamente quando estava menos confiável.",
      "O que mudou, portanto, não foi a quantidade total de trabalho, mas a textura do dia, que ganhou transições em vez de um estado contínuo de alerta em baixo nível.",
      "Se tivesse esperado pelas férias para reparar o dano, talvez se recuperasse brevemente, mas deixaria intacta a rotina que havia produzido o esgotamento desde o início.",
      "O descanso costuma ser descrito erroneamente como recompensa pela produtividade, quando na prática é uma das condições que tornam possíveis atenção, paciência e julgamento sustentados.",
      "Isso não significa que todo hábito restaurador precise ser otimizado, medido ou transformado em outra performance na qual a pessoa pode ter sucesso ou fracassar.",
      "Uma rotina sustentável deixa espaço para a imperfeição, porque um sistema que desmorona após uma caminhada perdida é menos um apoio do que outra fonte de autocensura.",
      "Há uma ironia discreta na descoberta de Rafael: fazer um pouco menos, de forma mais deliberada, permitiu que ele trouxesse mais de si para as coisas que restaram.",
      "Sua lista de prioridades antes do jantar também reduziu o resíduo mental das tarefas inacabadas, dando forma ao amanhã sem permitir que ele colonizasse toda a noite.",
      "A lição não é que o equilíbrio seja um estado fixo a ser alcançado uma vez, mas uma prática de perceber desvios cedo o bastante para fazer correções pequenas e humanas.",
    ],
    glossary: [
      { word: "exhaustion", pt: "esgotamento" },
      { word: "boundary", pt: "limite" },
      { word: "restorative", pt: "restaurador" },
      { word: "sustainable", pt: "sustentável" },
    ],
  },
  culture: {
    sentences: [
      "The evening worked because nobody was asked to defend a single canon of taste, and each recommendation arrived carrying a personal history that others could question, enjoy or dispute.",
      "A teenager's animated film and an older visitor's classic comedy might have seemed to belong to separate worlds, yet both raised questions about courage, family and the uses of humour.",
      "That overlap mattered, since cultural conversation often fails when generations meet only as stereotypes, each assuming the other's pleasures are either trivial or hopelessly dated.",
      "By watching together, the audience acquired a shared repertoire of scenes and phrases, the small common references from which later conversations can grow without elaborate explanation.",
      "Had the centre simply screened the most popular title, attendance might have been higher while the encounter between different experiences, which gave the night its value, quietly disappeared.",
      "There is a distinction here between entertainment as consumption and culture as a social practice, in which meaning is completed by the responses people offer one another.",
      "None of this requires agreement about which film was better, or the sentimental pretence that every preference is equally illuminating simply because it is sincerely held.",
      "Disagreement, handled with curiosity, can be more generative than consensus, because it reveals the assumptions through which people recognise beauty, relevance or emotional truth.",
      "The resonance of the evening therefore came not from nostalgia alone, but from the discovery that memories attached to art can become intelligible, even moving, to strangers.",
      "In that sense, the cultural centre was not merely showing films; it was creating a temporary public in which private attachments could be translated across age and experience.",
      "Such occasions are easy to underestimate because they leave no grand monument behind, only a slightly enlarged sense of who belongs in the same conversation.",
    ],
    sentencesPt: [
      "A noite funcionou porque ninguém foi obrigado a defender um único cânone de gosto, e cada recomendação chegava carregando uma história pessoal que outros podiam questionar, apreciar ou contestar.",
      "A animação de um adolescente e a comédia clássica de um visitante mais velho poderiam parecer pertencer a mundos separados, mas ambas levantavam questões sobre coragem, família e os usos do humor.",
      "Essa sobreposição importava, pois a conversa cultural frequentemente fracassa quando gerações se encontram apenas como estereótipos, cada uma supondo que os prazeres da outra são triviais ou irremediavelmente ultrapassados.",
      "Ao assistir juntos, o público adquiriu um repertório compartilhado de cenas e frases, as pequenas referências comuns a partir das quais conversas posteriores podem crescer sem explicações elaboradas.",
      "Se o centro tivesse exibido apenas o título mais popular, a presença poderia ter sido maior, enquanto o encontro entre experiências diferentes, que deu valor à noite, desapareceria discretamente.",
      "Há aqui uma distinção entre entretenimento como consumo e cultura como prática social, na qual o significado é completado pelas respostas que as pessoas oferecem umas às outras.",
      "Nada disso exige acordo sobre qual filme era melhor, nem a pretensão sentimental de que toda preferência seja igualmente esclarecedora apenas porque é sinceramente sustentada.",
      "A discordância, tratada com curiosidade, pode ser mais geradora do que o consenso, porque revela as suposições pelas quais as pessoas reconhecem beleza, relevância ou verdade emocional.",
      "A ressonância da noite veio, portanto, não apenas da nostalgia, mas da descoberta de que memórias ligadas à arte podem se tornar inteligíveis, até comoventes, para estranhos.",
      "Nesse sentido, o centro cultural não estava apenas exibindo filmes; estava criando um público temporário no qual vínculos privados podiam ser traduzidos entre idades e experiências.",
      "Essas ocasiões são fáceis de subestimar porque não deixam nenhum grande monumento, apenas uma sensação um pouco ampliada de quem pertence à mesma conversa.",
    ],
    glossary: [
      { word: "canon", pt: "cânone" },
      { word: "repertoire", pt: "repertório" },
      { word: "resonance", pt: "ressonância" },
      { word: "nostalgia", pt: "nostalgia" },
    ],
  },
};

const FALLBACK_EASY_EXTENSION = [
  "She also reads a short story on Sunday morning.",
  "Her friend sometimes reads with her in the park.",
  "They talk about the story and learn new words together.",
  "Ana feels happy because she can understand more each week.",
  "She knows that learning a language takes time and patience.",
  "For Ana, one small page every day is enough to keep going.",
];

const FALLBACK_EASY_EXTENSION_PT = [
  "Ela também lê uma história curta no domingo de manhã.",
  "Sua amiga às vezes lê com ela no parque.",
  "Elas conversam sobre a história e aprendem palavras novas juntas.",
  "Ana fica feliz porque consegue entender mais a cada semana.",
  "Ela sabe que aprender um idioma leva tempo e paciência.",
  "Para Ana, uma página pequena todos os dias é suficiente para continuar.",
];

const FALLBACK_RICH_EXTENSION = [
  "This is why the smallest routines often survive when grand resolutions collapse: they ask so little of a tired day that beginning again rarely feels like starting from nothing.",
  "They also change the evidence a person collects about themselves, replacing the familiar story of inconsistency with repeated proof that a promise, however modest, can still be kept.",
  "Over months, that proof compounds in ways that are difficult to notice from inside a single week, much as interest accumulates quietly before its effects become visible.",
  "The danger is to romanticise smallness, as if any tiny action were automatically meaningful, when in fact a habit matters only if it is connected to a direction worth sustaining.",
  "A daily page read without attention, for example, may preserve the appearance of discipline while contributing very little to understanding, judgement or genuine pleasure in the language.",
  "What gives a habit its power is therefore not repetition alone, but the feedback it creates: a slightly clearer sentence, a remembered word, a moment of recognition that rewards return.",
  "Seen in that light, consistency is less a moral virtue than a design problem, concerned with reducing friction, protecting cues and making the next step obvious before motivation is required.",
  "It also requires a humane response to interruption, because a routine that treats one missed day as a verdict will eventually teach avoidance rather than perseverance.",
  "There is an irony here that ambitious people often resist: lowering the threshold for beginning can raise the standard of what is eventually achieved, by keeping the practice alive long enough to mature.",
  "The mature habit is thus neither heroic nor mechanical, but attentive, adjusted to energy and circumstance while refusing to let either become a permanent excuse for disappearance.",
  "Small promises, kept with that kind of intelligence, do not merely fill time; they gradually alter what a person believes is possible, and belief, once altered, changes what effort feels worth making.",
];

const FALLBACK_RICH_EXTENSION_PT = [
  "É por isso que as rotinas menores frequentemente sobrevivem quando grandes resoluções desmoronam: elas exigem tão pouco de um dia cansado que recomeçar raramente parece começar do nada.",
  "Elas também mudam as evidências que uma pessoa reúne sobre si mesma, substituindo a história familiar da inconsistência por provas repetidas de que uma promessa, por modesta que seja, ainda pode ser cumprida.",
  "Ao longo dos meses, essa prova se acumula de maneiras difíceis de perceber dentro de uma única semana, assim como os juros se acumulam discretamente antes que seus efeitos fiquem visíveis.",
  "O perigo é romantizar a pequenez, como se qualquer ação mínima fosse automaticamente significativa, quando na verdade um hábito só importa se estiver ligado a uma direção que vale a pena sustentar.",
  "Uma página diária lida sem atenção, por exemplo, pode preservar a aparência de disciplina enquanto contribui muito pouco para a compreensão, o julgamento ou o prazer genuíno no idioma.",
  "O que dá poder a um hábito, portanto, não é apenas a repetição, mas o retorno que ele cria: uma frase um pouco mais clara, uma palavra lembrada, um momento de reconhecimento que recompensa o retorno.",
  "Vista dessa forma, a constância é menos uma virtude moral do que um problema de desenho, ligado a reduzir atritos, proteger sinais e tornar o próximo passo óbvio antes que a motivação seja necessária.",
  "Ela também exige uma resposta humana à interrupção, porque uma rotina que trata um dia perdido como veredito acabará ensinando evitação, e não perseverança.",
  "Há aqui uma ironia à qual pessoas ambiciosas frequentemente resistem: baixar o limiar para começar pode elevar o padrão do que é alcançado, ao manter a prática viva por tempo suficiente para amadurecer.",
  "O hábito maduro não é, assim, nem heroico nem mecânico, mas atento, ajustado à energia e às circunstâncias, sem permitir que nenhuma delas se torne uma desculpa permanente para desaparecer.",
  "Pequenas promessas, cumpridas com esse tipo de inteligência, não apenas ocupam o tempo; alteram gradualmente o que uma pessoa acredita ser possível, e a crença, uma vez alterada, muda o esforço que parece valer a pena fazer.",
];

/** Target length for a fixed text, inside each level's range. */
const FALLBACK_TARGET_WORDS: Record<ReadingLevel, number> = {
  a1: 72,
  a2: 118,
  b1: 188,
  b2: 262,
  c1: 338,
  c2: 398,
};

function chunkSentences(sentences: string[], size = 3): string[] {
  const chunks: string[] = [];
  for (let index = 0; index < sentences.length; index += size) {
    chunks.push(sentences.slice(index, index + size).join(" "));
  }
  return chunks;
}

const FALLBACK_OTHER_ACTIONS = [
  "The text says that people ignored the problem",
  "The text recommends avoiding new experiences",
  "The text describes a competition with no shared result",
];

function fallbackChoiceReading(level: ReadingLevel, choice: ReadingChoice): DailyReadingContent {
  const item = CHOICE_FALLBACKS[choice.category];
  const extension = CHOICE_FALLBACK_EXTENSIONS[choice.category];
  const dialogue = (sentences: string[], prompts: readonly string[]) =>
    Array.from({ length: Math.ceil(sentences.length / 2) }, (_, index) => {
      const answer = sentences
        .slice(index * 2, index * 2 + 2)
        .join(" ")
        .trim();
      return `Alex: ${prompts[index] ?? prompts[prompts.length - 1]}\nSam: ${answer}`;
    }).join("\n\n");
  const sentences = (item.text.match(/[^.!?]+[.!?]+/g) ?? [item.text]).map((sentence) =>
    sentence.trim(),
  );
  const translatedSentences = (item.textPt.match(/[^.!?]+[.!?]+/g) ?? [item.textPt]).map(
    (sentence) => sentence.trim(),
  );
  const format = (allSentences: string[], base: string, added: string[], pt = false) => {
    if (choice.style === "dialogue") {
      return dialogue(
        allSentences,
        pt
          ? [
              "O que aconteceu?",
              "O que aconteceu depois?",
              "O que podemos aprender com isso?",
              "Por que isso importa?",
              "E qual é a lição mais profunda?",
            ]
          : [
              "What happened?",
              "What happened next?",
              "What can we learn from it?",
              "Why does it matter?",
              "What is the deeper lesson?",
            ],
      );
    }
    const paragraphs = [
      ...(choice.style === "article"
        ? [pt ? "Este artigo explora esse tema." : `This article explores ${item.focus}.`]
        : []),
      base,
      ...chunkSentences(added),
    ];
    return paragraphs.join("\n\n");
  };
  // Append richer sentences until the fixed text reaches the level's range,
  // so a provisional C2 text is never a short lower-level text.
  let added = 0;
  let text = format(sentences, item.text, []);
  while (wordCount(text) < FALLBACK_TARGET_WORDS[level] && added < extension.sentences.length) {
    added += 1;
    text = format(
      [...sentences, ...extension.sentences.slice(0, added)],
      item.text,
      extension.sentences.slice(0, added),
    );
  }
  const textPt = format(
    [...translatedSentences, ...extension.sentencesPt.slice(0, added)],
    item.textPt,
    extension.sentencesPt.slice(0, added),
    true,
  );
  const questions: DailyReadingQuestion[] = [
    {
      question: "What is the main subject of the text?",
      options: [
        readingOptionLabel(item.focus),
        "A famous historical event",
        "A scientific experiment",
        "A sports competition",
      ],
      answer: 0,
      explanation_pt: "A resposta resume o assunto principal do texto.",
    },
    {
      question: "Which detail is mentioned in the text?",
      options: [
        FALLBACK_OTHER_ACTIONS[0]!,
        readingOptionLabel(item.detail),
        FALLBACK_OTHER_ACTIONS[1]!,
        FALLBACK_OTHER_ACTIONS[2]!,
      ],
      answer: 1,
      explanation_pt: "Esse detalhe aparece diretamente no texto.",
    },
    {
      question: "What does the main person or group do?",
      options: [
        FALLBACK_OTHER_ACTIONS[1]!,
        FALLBACK_OTHER_ACTIONS[2]!,
        readingOptionLabel(item.action),
        FALLBACK_OTHER_ACTIONS[0]!,
      ],
      answer: 2,
      explanation_pt: "A ação é descrita no texto.",
    },
    {
      question: "Which title best matches the text?",
      options: [
        "An Unexpected Competition",
        item.title,
        "A Difficult Journey into Space",
        "The History of a Famous City",
      ],
      answer: 1,
      explanation_pt: "O título resume a situação apresentada.",
    },
    level === "c1" || level === "c2"
      ? {
          question: "Which statement best captures the writer's attitude?",
          options: [
            "The episode is useful only because it was dramatic",
            `The value of ${item.focus} lies in its quieter, longer-term effects`,
            "People should avoid changing established routines",
            "The outcome was entirely a matter of luck",
          ],
          answer: 1,
          explanation_pt:
            "O texto valoriza os efeitos discretos e duradouros da experiência, não apenas o episódio inicial.",
        }
      : {
          question: "What is the main message of the text?",
          options: [
            FALLBACK_OTHER_ACTIONS[2]!,
            readingOptionLabel(item.focus),
            FALLBACK_OTHER_ACTIONS[0]!,
            FALLBACK_OTHER_ACTIONS[1]!,
          ],
          answer: 1,
          explanation_pt: "A ideia principal corresponde ao tema desenvolvido no texto.",
        },
  ];
  return {
    title: item.title,
    text,
    textPt,
    glossary: added > 0 ? extension.glossary : [],
    questions,
  };
}

export function fallbackReading(
  level: ReadingLevel,
  choice: ReadingChoice | null = null,
): DailyReadingContent {
  if (choice) {
    const reading = fallbackChoiceReading(level, choice);
    return { ...reading, questions: reading.questions.slice(0, READING_SPECS[level].questions) };
  }
  const easy = level === "a1" || level === "a2";
  const base = easy ? FALLBACK_EASY : FALLBACK_RICH;
  const extension = easy ? FALLBACK_EASY_EXTENSION : FALLBACK_RICH_EXTENSION;
  const extensionPt = easy ? FALLBACK_EASY_EXTENSION_PT : FALLBACK_RICH_EXTENSION_PT;
  let added = 0;
  let text = base.text;
  while (wordCount(text) < FALLBACK_TARGET_WORDS[level] && added < extension.length) {
    added += 1;
    text = [base.text, ...chunkSentences(extension.slice(0, added))].join("\n\n");
  }
  const textPt = [base.textPt, ...chunkSentences(extensionPt.slice(0, added))].join("\n\n");
  return {
    ...base,
    text,
    textPt,
    questions: base.questions.slice(0, READING_SPECS[level].questions),
  };
}

export type ReadingToken = { text: string; word: boolean };

/**
 * The paragraph as words and the text between them (spaces, punctuation), so
 * every word can be tapped. Contractions and hyphenated words stay whole.
 */
export function readingTokens(paragraph: string): ReadingToken[] {
  const tokens: ReadingToken[] = [];
  let last = 0;
  for (const match of paragraph.matchAll(/\p{L}+(?:['’-]\p{L}+)*/gu)) {
    const at = match.index ?? 0;
    if (at > last) tokens.push({ text: paragraph.slice(last, at), word: false });
    tokens.push({ text: match[0], word: true });
    last = at + match[0].length;
  }
  if (last < paragraph.length) tokens.push({ text: paragraph.slice(last), word: false });
  return tokens;
}

/** The dictionary term for a tapped word: lower case, without a possessive 's. */
export function lookupTerm(word: string): string {
  return word.toLowerCase().replace(/’/g, "'").replace(/'s$/, "");
}

/**
 * What the text is about: the student's choice, or Today's pick of the day
 * (Motivation, or the category and style of the rotation).
 */
export function readingKindLabel(
  reading: {
    theme: ReadingTheme;
    day: string;
    choice?: ReadingChoice | null;
    fallback?: boolean;
    source?: DailyReadingSource;
  },
  t: (label: string) => string = (label) => label,
): string {
  if (reading.source) return t("Classic literature");
  // A selected topic remains the visible subject even when its deterministic
  // fallback is shown after an AI generation failure.
  const subject =
    reading.choice ?? (reading.theme === "motivational" ? null : todaysPickForDay(reading.day));
  if (reading.fallback && !subject)
    return t(reading.theme === "motivational" ? "Motivation" : "Everyday story");
  if (subject) {
    return `${t(READING_CATEGORY_LABELS[subject.category])} · ${t(READING_STYLE_LABELS[subject.style])}`;
  }
  return t(reading.theme === "motivational" ? "Motivation" : "Everyday story");
}

/**
 * Where the text comes from (user request: the reference of an article, book
 * or magazine). Every daily reading is an original text written by EVO for the
 * student's level, never copied from a publication, so the reference says so
 * plainly instead of inventing an author or source.
 */
export function readingReference(
  reading: {
    level: string;
    theme: ReadingTheme;
    day: string;
    choice?: ReadingChoice | null;
    fallback?: boolean;
    source?: DailyReadingSource;
  },
  t: (label: string) => string = (label) => label,
): string {
  if (reading.source) {
    return `${reading.source.title} · ${reading.source.author} · Project Gutenberg #${reading.source.gutenbergId} · ${reading.level.toUpperCase()} · ${reading.day}`;
  }
  const kind = readingKindLabel(reading, t);
  return `${t("Original text by EVO")} · Evoluir+ English AI · ${reading.level.toUpperCase()} · ${kind} · ${reading.day}`;
}

/** The reading as plain text to copy or share: title, paragraphs and reference. */
export function readingShareText(
  reading: {
    title: string;
    text: string;
    level: string;
    theme: ReadingTheme;
    day: string;
    choice?: ReadingChoice | null;
    source?: DailyReadingSource;
  },
  t: (label: string) => string = (label) => label,
): string {
  return [
    reading.title,
    "",
    readingParagraphs(reading.text).join("\n\n"),
    "",
    `— ${readingReference(reading, t)}`,
  ].join("\n");
}
