import { describe, expect, it } from "vitest";

import { isTranslationOf } from "./uiLang";
import { vocabularyLevelRule } from "./vocabularyPrompt";

describe("screen translation keeps what React wrote last", () => {
  it("treats the English text and its Portuguese as the same label", () => {
    expect(isTranslationOf("Free", "Free")).toBe(true);
    expect(isTranslationOf("Free", "Gratuito")).toBe(true);
  });

  it("drops a saved original once the label changed (Free -> Premium)", () => {
    // The Premium badge was put back to "Free" when the language changed.
    expect(isTranslationOf("Free", "Premium")).toBe(false);
  });
});

describe("vocabulary difficulty by level", () => {
  it("has its own rule for each level and none for an unknown one", () => {
    const rules = ["A1", "A2", "B1", "B2", "C1", "C2"].map((level) => vocabularyLevelRule(level));
    expect(new Set(rules).size).toBe(6);
    expect(vocabularyLevelRule("c1")).toContain("C1 vocabulary only");
    expect(vocabularyLevelRule(null)).toBe("");
  });
});
