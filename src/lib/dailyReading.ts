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
    .map(({ evidence, ...item }) =>
      evidence && flatten(evidence).length >= 8 && flatText.includes(flatten(evidence))
        ? { ...item, evidence }
        : item,
    );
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

const FALLBACK_OTHER_ACTIONS = [
  "The text says that people ignored the problem",
  "The text recommends avoiding new experiences",
  "The text describes a competition with no shared result",
];

function fallbackChoiceReading(choice: ReadingChoice): DailyReadingContent {
  const item = CHOICE_FALLBACKS[choice.category];
  const dialogue = (sentences: string[], prompts: readonly string[]) =>
    Array.from({ length: Math.ceil(sentences.length / 2) }, (_, index) => {
      const answer = sentences
        .slice(index * 2, index * 2 + 2)
        .join(" ")
        .trim();
      return `Alex: ${prompts[index] ?? prompts[prompts.length - 1]}\nSam: ${answer}`;
    }).join("\n\n");
  const sentences = item.text.match(/[^.!?]+[.!?]+/g) ?? [item.text];
  const translatedSentences = item.textPt.match(/[^.!?]+[.!?]+/g) ?? [item.textPt];
  const text =
    choice.style === "dialogue"
      ? dialogue(sentences, ["What happened?", "What happened next?", "What can we learn from it?"])
      : choice.style === "article"
        ? `This article explores ${item.focus}.\n\n${item.text}`
        : item.text;
  const textPt =
    choice.style === "dialogue"
      ? dialogue(translatedSentences, [
          "O que aconteceu?",
          "O que aconteceu depois?",
          "O que podemos aprender com isso?",
        ])
      : choice.style === "article"
        ? `Este artigo explora esse tema.\n\n${item.textPt}`
        : item.textPt;
  const questions: DailyReadingQuestion[] = [
    {
      question: "What is the main subject of the text?",
      options: [
        item.focus,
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
        item.detail,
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
        item.action,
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
    {
      question: "What is the main message of the text?",
      options: [
        FALLBACK_OTHER_ACTIONS[2]!,
        item.focus,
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
    glossary: [],
    questions,
  };
}

export function fallbackReading(
  level: ReadingLevel,
  choice: ReadingChoice | null = null,
): DailyReadingContent {
  const base = choice
    ? fallbackChoiceReading(choice)
    : level === "a1" || level === "a2"
      ? FALLBACK_EASY
      : FALLBACK_RICH;
  return { ...base, questions: base.questions.slice(0, READING_SPECS[level].questions) };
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
