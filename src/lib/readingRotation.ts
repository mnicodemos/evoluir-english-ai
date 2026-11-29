/** Monthly Reading rotation helpers. Shared per CEFR level, independent of learner. */
export type ReadingHistoryEntry = {
  title: string;
  normalized_text: string;
  source_key?: string | null;
};

export function normalizeReadingText(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function shingles(value: string, size = 3): Set<string> {
  const words = normalizeReadingText(value).split(" ").filter(Boolean);
  const result = new Set<string>();
  for (let i = 0; i <= words.length - size; i++) {
    result.add(words.slice(i, i + size).join(" "));
  }
  return result;
}

/** Jaccard similarity over word trigrams catches lightly rewritten passages. */
export function readingSimilarity(left: string, right: string): number {
  const a = shingles(left);
  const b = shingles(right);
  if (!a.size || !b.size) return 0;

  let intersection = 0;
  for (const item of a) {
    if (b.has(item)) intersection++;
  }
  return intersection / (a.size + b.size - intersection);
}

export function isMonthlyReadingDuplicate(
  title: string,
  text: string,
  history: readonly ReadingHistoryEntry[],
  threshold = 0.76,
): boolean {
  const normalized = normalizeReadingText(text);
  const normalizedTitle = normalizeReadingText(title);
  return history.some(
    (entry) =>
      entry.normalized_text === normalized ||
      (normalizedTitle.length > 0 && normalizeReadingText(entry.title) === normalizedTitle) ||
      readingSimilarity(text, entry.normalized_text) >= threshold,
  );
}

export function readingMonthStart(day: string): string {
  return day.slice(0, 7) + "-01";
}
