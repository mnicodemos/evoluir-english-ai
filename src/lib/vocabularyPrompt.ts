export function vocabularySourcePrompt(count: number, hasLessons: boolean): string {
  return hasLessons
    ? `Pick exactly ${count} useful English words or short expressions that come from the lessons listed by the user. `
    : `Pick exactly ${count} useful English words or short expressions for everyday communication at the student's CEFR level. No opened lessons are required. Set lesson_title to an empty string. `;
}
/**
 * How demanding the daily words are at each level (test report, 2026-12-11:
 * a C1 student got "to be on the safe side"). One line per CEFR level, added
 * to the vocabulary prompt; an unknown level adds nothing.
 */
const VOCABULARY_LEVEL_RULES: Record<string, string> = {
  A1: "Level rule: only very common everyday words (A1), one or two words each, with a short simple example.",
  A2: "Level rule: common everyday words and simple phrases (A2); nothing abstract or idiomatic.",
  B1: "Level rule: B1 vocabulary: common phrasal verbs, collocations and topic words a pre-intermediate student does not know yet.",
  B2: "Level rule: B2 vocabulary: less frequent phrasal verbs, collocations and idioms, and words for opinions and abstract ideas. Mark as easy nothing a B1 student already knows.",
  C1: "Level rule: C1 vocabulary only: low-frequency and academic words, precise collocations, nuanced idioms and formal or abstract terms (e.g. 'to mitigate', 'a far-reaching implication', 'to be at odds with'). Never a common B1-B2 expression such as 'to be on the safe side', 'to give up' or 'on the other hand'.",
  C2: "Level rule: C2 vocabulary only: rare, literary or highly precise words, subtle near-synonyms and sophisticated idioms a C1 student would still need to learn. Never a B2 or common C1 expression.",
};

export function vocabularyLevelRule(level: string | null | undefined): string {
  const rule = VOCABULARY_LEVEL_RULES[(level ?? "").trim().toUpperCase()];
  return rule ? `${rule} ` : "";
}
