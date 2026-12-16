import { describe, expect, it } from "vitest";

import {
  CHRISTMAS_SHORTS,
  christmasShortsForLevel,
  isChristmasShortId,
} from "@/lib/christmasShorts";
import { PREMIUM_VIDEO_LEVELS } from "@/lib/premiumVideos";

describe("christmasShortsForLevel", () => {
  it("registers the series for every level A1-C2, free to watch", () => {
    for (const level of PREMIUM_VIDEO_LEVELS) {
      const shorts = christmasShortsForLevel(level);
      expect(shorts).toHaveLength(CHRISTMAS_SHORTS.length);
      expect(
        shorts.every(
          (short) => short.level === level && short.kind === "short",
        ),
      ).toBe(true);
      expect(
        shorts.every((short) => short.url?.startsWith("/shorts-natal/")),
      ).toBe(true);
      expect(shorts.every((short) => isChristmasShortId(short.id))).toBe(true);
    }
  });

  it("returns nothing for an unknown level", () => {
    expect(christmasShortsForLevel("x9")).toEqual([]);
  });
});
