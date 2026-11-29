import type { ReadingLevel } from "./dailyReading";

/**
 * Curated English-language classics whose authors' Brazilian copyright term
 * has expired under Lei 9.610/1998, art. 41 (70 years after death, counted
 * from the following 1 January). Recheck each edition/translation before use.
 * Source files are fetched from Project Gutenberg at runtime; no modern
 * translation, notes or illustrations are imported.
 */
export type PublicDomainBook = {
  id: string;
  title: string;
  author: string;
  authorDied: number;
  gutenbergId: number;
  subjects: string[];
  sourceUrl: string;
  textUrl: string;
};

export const PUBLIC_DOMAIN_BOOKS: readonly PublicDomainBook[] = [
  {
    id: "alice-in-wonderland",
    title: "Alice's Adventures in Wonderland",
    author: "Lewis Carroll",
    authorDied: 1898,
    gutenbergId: 11,
    subjects: ["fantasy", "imagination", "dialogue"],
    sourceUrl: "https://www.gutenberg.org/ebooks/11",
    textUrl: "https://www.gutenberg.org/cache/epub/11/pg11.txt",
  },
  {
    id: "pride-and-prejudice",
    title: "Pride and Prejudice",
    author: "Jane Austen",
    authorDied: 1817,
    gutenbergId: 1342,
    subjects: ["relationships", "society", "dialogue"],
    sourceUrl: "https://www.gutenberg.org/ebooks/1342",
    textUrl: "https://www.gutenberg.org/cache/epub/1342/pg1342.txt",
  },
  {
    id: "tom-sawyer",
    title: "The Adventures of Tom Sawyer",
    author: "Mark Twain",
    authorDied: 1910,
    gutenbergId: 74,
    subjects: ["adventure", "friendship", "childhood"],
    sourceUrl: "https://www.gutenberg.org/ebooks/74",
    textUrl: "https://www.gutenberg.org/cache/epub/74/pg74.txt",
  },
  {
    id: "sherlock-holmes",
    title: "The Adventures of Sherlock Holmes",
    author: "Arthur Conan Doyle",
    authorDied: 1930,
    gutenbergId: 1661,
    subjects: ["mystery", "investigation", "deduction"],
    sourceUrl: "https://www.gutenberg.org/ebooks/1661",
    textUrl: "https://www.gutenberg.org/cache/epub/1661/pg1661.txt",
  },
];

export type LiterarySource = {
  kind: "public_domain";
  bookId: string;
  title: string;
  author: string;
  authorDied: number;
  sourceUrl: string;
  gutenbergId: number;
};

export function publicDomainBookForDay(day: string): PublicDomainBook | null {
  const dayNumber = Number(day.slice(-2));
  // Three out of every four default readings remain original EVO texts.
  if (!Number.isInteger(dayNumber) || dayNumber % 4 !== 0) return null;
  const month = Number(day.slice(5, 7));
  const index = (month + Math.floor(dayNumber / 4) - 1) % PUBLIC_DOMAIN_BOOKS.length;
  return PUBLIC_DOMAIN_BOOKS[index] ?? null;
}

export async function fetchPublicDomainExcerpt(book: PublicDomainBook, day: string): Promise<string> {
  const response = await fetch(book.textUrl, {
    headers: { "User-Agent": "EvoluirPlusEnglishAI/1.0 (reading-study-app)" },
    signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) throw new Error(`Project Gutenberg returned HTTP ${response.status}`);
  const raw = (await response.text()).replace(/^\\uFEFF/, "");
  const start = raw.search(/\\*\\*\\* START OF THE PROJECT GUTENBERG EBOOK[^\\n]*\\*\\*\\*/i);
  const end = raw.search(/\\*\\*\\* END OF THE PROJECT GUTENBERG EBOOK/i);
  if (start < 0 || end <= start) throw new Error("Project Gutenberg text markers were not found");
  const body = raw.slice(start, end).replace(/^.*?\\*\\*\\*\\s*/s, "");
  const paragraphs = body.split(/\\n\\s*\\n/)
    .map((part) => part.replace(/\\s+/g, " ").trim())
    .filter((part) => part.length >= 75 && !/^\\[Illustration/i.test(part) && !/^chapter\\s+[ivxlcdm0-9]+$/i.test(part));
  if (paragraphs.length < 2) throw new Error("No usable literary passage was found");
  const seed = Number(day.slice(-2)) + Number(day.slice(5, 7)) * 7;
  const first = seed % Math.max(1, paragraphs.length - 2);
  const selected: string[] = [];
  let count = 0;
  for (let i = first; i < paragraphs.length && count < 330; i++) {
    selected.push(paragraphs[i]!);
    count += paragraphs[i]!.split(/\\s+/).length;
  }
  const excerpt = selected.join("\\n\\n");
  if (count < 150) throw new Error("The selected literary passage is too short");
  return excerpt;
}

export function literaryReadingMessages(
  level: ReadingLevel,
  book: PublicDomainBook,
  excerpt: string,
  day: string,
  avoidRecent: readonly string[] = [],
) {
  const { READING_SPECS } = requireReadingSpecs();
  const spec = READING_SPECS[level];
  const system = [
    "You are an expert English-language teacher preparing a faithful CEFR-graded reading adaptation of a public-domain literary excerpt.",
    `Learner level: CEFR ${level.toUpperCase()}. ${spec.language}`,
    `Adapt the supplied excerpt from "${book.title}" by ${book.author} to ${level.toUpperCase()}.`,
    "Preserve the original events, characters, relationships and meaning. Do not invent plot events or modernize the setting. This is an adaptation, not a replacement for the source.",
    `Adapted text length: ${spec.minWords}-${spec.maxWords} words, 2-5 paragraphs. Create ${spec.questions} comprehension questions with 4 options, one correct answer, and exact supporting evidence from the ADAPTED text.`,
    "Provide 6-10 glossary entries and a natural Brazilian Portuguese translation of the adapted text.",
    avoidRecent.length ? `Avoid repeating these recent reading titles/topics: ${avoidRecent.join("; ")}.` : "",
    'Return JSON only: {"title": string, "text": string, "text_pt": string, "glossary": [{"word": string, "pt": string}], "questions": [{"question": string, "options": [string,string,string,string], "answer": number, "explanation_pt": string, "evidence": string}]}',
  ].filter(Boolean).join("\\n");
  return [
    { role: "system" as const, content: system },
    { role: "user" as const, content: `Adapt this excerpt for ${day}. Keep the literary source faithful.\\n\\nSOURCE EXCERPT:\\n${excerpt}` },
  ];
}

// Kept as a local indirection to avoid a runtime cycle in the catalogue module.
function requireReadingSpecs(): typeof import("./dailyReading") {
  // This function is replaced by a static import at build time by TypeScript.
  return readingSpecsModule;
}
import * as readingSpecsModule from "./dailyReading";
