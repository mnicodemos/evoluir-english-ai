/**
 * Grammar terms the generator sometimes misspells in quiz explanations (test
 * report, 2026-12-14: "adveb" for "adverb" in a B2 quiz). A closed list of
 * unambiguous misspellings, fixed wherever an explanation is read or saved,
 * so stored rows and shared templates heal without a migration.
 */
const FIXES: Record<string, string> = {
  adveb: "adverb",
  adjetive: "adjective",
  pronounciation: "pronunciation",
};

export function fixGrammarTerms(text: string): string {
  return text.replace(/\b(adveb|adjetive|pronounciation)s?\b/gi, (match) => {
    const plural = /s$/i.test(match);
    const fixed = FIXES[match.toLowerCase().replace(/s$/, "")]!;
    const cased =
      match[0] === match[0]!.toUpperCase() ? fixed[0]!.toUpperCase() + fixed.slice(1) : fixed;
    return plural ? `${cased}s` : cased;
  });
}
