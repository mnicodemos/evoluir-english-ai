import { describe, expect, it } from "vitest";

import { PREMIUM_VIDEO_LEVELS } from "@/lib/premiumVideos";
import { isTutorialShortId, TUTORIAL_SHORTS, tutorialShortsForLevel } from "@/lib/tutorialShorts";

describe("tutorialShortsForLevel", () => {
  it("registers the series for every level A1-C2, in order, free to watch", () => {
    for (const level of PREMIUM_VIDEO_LEVELS) {
      const shorts = tutorialShortsForLevel(level);
      expect(shorts).toHaveLength(TUTORIAL_SHORTS.length);
      expect(shorts.every((short) => short.level === level && short.kind === "short")).toBe(true);
      expect(shorts.every((short) => short.url?.startsWith("/shorts-tutoriais/"))).toBe(true);
      expect(shorts.map((short) => short.sortOrder)).toEqual(
        TUTORIAL_SHORTS.map((_, index) => index + 1),
      );
      expect(shorts.every((short) => isTutorialShortId(short.id))).toBe(true);
    }
  });

  it("returns nothing for an unknown level", () => {
    expect(tutorialShortsForLevel("x9")).toEqual([]);
  });
});
