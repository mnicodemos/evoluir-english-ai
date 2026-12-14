import { describe, expect, it } from "vitest";

import { fixGrammarTerms } from "./quizText";

describe("fixGrammarTerms", () => {
  it("fixes the adveb typo, keeping case and plural", () => {
    expect(fixGrammarTerms("The adveb modifies the verb.")).toBe("The adverb modifies the verb.");
    expect(fixGrammarTerms("Advebs of frequency come first.")).toBe(
      "Adverbs of frequency come first.",
    );
  });

  it("leaves correct text and other words untouched", () => {
    expect(fixGrammarTerms("The adverb is correct here.")).toBe("The adverb is correct here.");
    expect(fixGrammarTerms("")).toBe("");
    expect(fixGrammarTerms("An adjective and its pronunciation.")).toBe(
      "An adjective and its pronunciation.",
    );
  });
});
