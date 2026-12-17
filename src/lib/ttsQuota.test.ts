import { describe, expect, it } from "vitest";

import { isTtsDailyQuotaError, ttsQuotaRetryAfterSeconds } from "@/lib/ttsQuota";

describe("isTtsDailyQuotaError", () => {
  it("recognises the provider's daily-quota wording", () => {
    const detail =
      "Rate limit exceeded for model gemini-3.8-flash-lite-tts " +
      "(limit: 100 requests per day on Tier 1)";
    expect(isTtsDailyQuotaError(detail)).toBe(true);
    expect(isTtsDailyQuotaError("Quota exceeded: daily limit")).toBe(true);
  });

  it("does not mistake a per-minute limit for a daily one", () => {
    expect(isTtsDailyQuotaError("Rate limit exceeded (limit: 10 requests per minute)")).toBe(false);
    expect(isTtsDailyQuotaError("")).toBe(false);
  });
});

describe("ttsQuotaRetryAfterSeconds", () => {
  it("rounds up and never goes below one second", () => {
    expect(ttsQuotaRetryAfterSeconds(10_500, 0)).toBe(11);
    expect(ttsQuotaRetryAfterSeconds(0, 5_000)).toBe(1);
  });
});
