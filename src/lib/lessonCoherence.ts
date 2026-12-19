/**
 * Is a generated lesson actually about the lesson it claims to be?
 *
 * Owner test, 2026-12-18 (B2): the lesson titled "Conditionals for Work
 * Decisions" played audio about reading business documents — the AI wrote a
 * strict-valid lesson on the wrong topic and nothing checked the topic.
 * The check is lexical and conservative: the significant words of the title
 * (and, failing that, of the objective) must show up in the summary or the
 * transcript, by stem, so "Conditionals" is satisfied by "conditional" and
 * "Talking About Your Family" by "family". Review lessons cover whole units,
 * so their outline words are the topic and the same rule applies.
 */

const STOPWORDS = new Set([
  "about",
  "above",
  "after",
  "again",
  "also",
  "and",
  "are",
  "because",
  "before",
  "being",
  "between",
  "both",
  "but",
  "can",
  "could",
  "does",
  "doing",
  "done",
  "each",
  "for",
  "from",
  "get",
  "give",
  "has",
  "have",
  "her",
  "here",
  "hers",
  "him",
  "his",
  "how",
  "into",
  "its",
  "just",
  "learn",
  "lesson",
  "like",
  "make",
  "more",
  "most",
  "not",
  "now",
  "one",
  "only",
  "other",
  "our",
  "out",
  "over",
  "own",
  "same",
  "she",
  "should",
  "some",
  "such",
  "take",
  "than",
  "that",
  "the",
  "their",
  "them",
  "then",
  "there",
  "these",
  "they",
  "this",
  "those",
  "through",
  "too",
  "under",
  "use",
  "used",
  "using",
  "very",
  "was",
  "way",
  "were",
  "what",
  "when",
  "where",
  "which",
  "while",
  "who",
  "will",
  "with",
  "would",
  "you",
  "your",
]);

/** Lowercase word stems: letters only, common endings trimmed. */
export function topicStems(text: string): string[] {
  const stems = new Set<string>();
  for (const raw of text.toLowerCase().split(/[^a-z']+/)) {
    const word = raw.replace(/'/g, "");
    if (word.length < 4 || STOPWORDS.has(word)) continue;
    const stem = word.replace(/(ing|edly|ed|es|s)$/, "").replace(/e$/, "");
    if (stem.length >= 3) stems.add(stem);
  }
  return [...stems];
}

function mentions(haystackStems: ReadonlySet<string>, stem: string): boolean {
  for (const candidate of haystackStems) {
    if (candidate.startsWith(stem) || stem.startsWith(candidate)) return true;
  }
  return false;
}

/**
 * True when the content is about the planned lesson: at least half of the
 * title's significant words (at least one) appear in summary + transcript,
 * or — for a title made only of stopwords/short words — at least two of the
 * objective's words do. An empty summary/transcript is never coherent.
 */
export function podcastCoherent(
  plan: { title: string; objective: string },
  podcast: { title: string; lines: readonly { text: string }[] },
): boolean {
  // Owner test, 2026-12-19 (B2): "Travel Vocabulary" played an episode titled
  // "Writing a Persuasive Proposal" and "Conditionals for Work Decisions" one
  // titled "Reading Business Documents". The old rule needed only half the
  // title words mentioned once anywhere in 32 lines, so an incidental mention
  // passed. The episode's own title must now share the lesson's topic, and
  // the topic must recur in the dialogue, not appear once in passing.
  const titleStems = topicStems(plan.title);
  if (titleStems.length === 0) {
    return lessonContentCoherent(plan, {
      summary: podcast.title,
      transcript: podcast.lines.map((l) => l.text).join("\n"),
    });
  }
  const podcastTitleStems = new Set(topicStems(podcast.title));
  const titleHits = titleStems.filter((stem) => mentions(podcastTitleStems, stem)).length;
  if (titleHits === 0) return false;
  const lineStems = podcast.lines.map((line) => new Set(topicStems(line.text)));
  const bodyStems = new Set(lineStems.flatMap((stems) => [...stems]));
  const bodyHits = titleStems.filter((stem) => mentions(bodyStems, stem)).length;
  if (bodyHits < Math.max(1, Math.ceil(titleStems.length / 2))) return false;
  const mentioningLines = lineStems.filter((stems) =>
    titleStems.some((stem) => mentions(stems, stem)),
  ).length;
  return mentioningLines >= Math.min(2, podcast.lines.length);
}

export function lessonContentCoherent(
  plan: { title: string; objective: string },
  content: { summary?: string | null; transcript?: string | null },
): boolean {
  const body = `${content.summary ?? ""}\n${content.transcript ?? ""}`.trim();
  if (!body) return false;
  const bodyStems = new Set(topicStems(body));
  const titleStems = topicStems(plan.title);
  if (titleStems.length > 0) {
    const hits = titleStems.filter((stem) => mentions(bodyStems, stem)).length;
    return hits >= Math.max(1, Math.ceil(titleStems.length / 2));
  }
  const objectiveStems = topicStems(plan.objective);
  if (objectiveStems.length === 0) return true;
  const hits = objectiveStems.filter((stem) => mentions(bodyStems, stem)).length;
  return hits >= Math.min(2, objectiveStems.length);
}
